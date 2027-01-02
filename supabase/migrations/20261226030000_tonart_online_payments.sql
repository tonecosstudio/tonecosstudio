-- Pagamento pelo site (Stripe).
--
-- Aplicar depois de 20261226014500. O valor sai sempre do pedido, nunca do
-- navegador. Quem confirma é a função `tonart-payments`, que pergunta à Stripe
-- antes de registrar. O pagamento entra pela mesma regra do registro manual.
-- Nasce desligado. Em teste, só a equipe consegue pagar: cartão de teste não
-- pode quitar pedido de cliente.
begin;

create table private_api.online_payment_settings (
  id boolean primary key default true check (id),
  mode text not null default 'off' check (mode in ('off', 'test', 'live')),
  card boolean not null default false,
  pix boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
insert into private_api.online_payment_settings default values;

create table private_api.online_payments (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  payment_type text not null check (payment_type in ('deposit', 'final', 'full')),
  method text not null check (method in ('card', 'pix')),
  -- `amount` abate do pedido; `charged` é o que o cliente paga (cartão inclui a taxa).
  amount numeric(10,2) not null check (amount > 0),
  charged numeric(10,2) not null check (charged >= amount),
  livemode boolean not null,
  status text not null default 'creating'
    check (status in ('creating', 'open', 'paid', 'attention', 'expired', 'failed')),
  session_id text unique,
  checkout_url text,
  expires_at timestamptz,
  payment_intent text,
  quote_payment_id uuid references public.quote_payments(id) on delete set null,
  problem text,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index online_payments_quote_idx on private_api.online_payments (quote_id, created_at desc);
create index online_payments_user_idx on private_api.online_payments (user_id);
create index online_payments_quote_payment_idx on private_api.online_payments (quote_payment_id);
create index online_payments_attention_idx on private_api.online_payments (created_at desc) where status = 'attention';

alter table private_api.online_payment_settings enable row level security;
alter table private_api.online_payments enable row level security;
revoke all on private_api.online_payment_settings, private_api.online_payments from public, anon, authenticated;

-- ------------------------------------------------- registro de pagamento
-- Corpo que antes vivia dentro do registro manual.
create function private_api.record_quote_payment(
  p_quote_id uuid, p_payment_type text, p_amount numeric, p_method text, p_recorded_by uuid
) returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  v_quote public.quotes%rowtype;
  v_payment_type text := nullif(btrim(coalesce(p_payment_type, '')), '');
  v_amount numeric(10,2) := round(coalesce(p_amount, 0), 2);
  v_expected numeric(10,2);
  v_paid numeric(10,2);
  v_payment_id uuid;
  v_is_voucher_review boolean;
begin
  if v_payment_type is null or v_payment_type not in ('deposit', 'final', 'full') then
    raise exception 'Invalid quote payment type' using errcode = '22023';
  end if;
  if p_quote_id is null or p_amount is null or p_amount <> v_amount
     or v_amount <= 0 or v_amount > 99999999.99 then
    raise exception 'Invalid payment amount' using errcode = '22023';
  end if;

  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found or v_quote.status <> 'answered' then
    raise exception 'Answered quote not found' using errcode = 'P0002';
  end if;
  v_is_voucher_review := coalesce(v_quote.payment_status, '') = 'under_review';

  if v_payment_type = 'full' then
    if coalesce(v_quote.is_preorder, false)
       or coalesce(v_quote.payment_status, 'pending') not in ('pending', 'under_review')
       or coalesce(v_quote.total_amount, 0) <= 0 then
      raise exception 'Full quote payment is not available' using errcode = '22023';
    end if;
    select coalesce(sum(amount), 0)::numeric(10,2) into v_paid
      from public.quote_payments where quote_id = p_quote_id and status = 'completed';
    v_expected := round(v_quote.total_amount - v_paid, 2);
    if v_quote.remaining_amount is not null and v_quote.remaining_amount <> v_expected then
      raise exception 'Quote balance is inconsistent' using errcode = '22023';
    end if;
  elsif v_payment_type = 'deposit' then
    if not coalesce(v_quote.is_preorder, false)
       or coalesce(v_quote.payment_status, '') not in ('pending', 'under_review')
       or not private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
       or coalesce(v_quote.total_amount, 0) <= v_quote.deposit_amount then
      raise exception 'Deposit can only be registered for pending preorders' using errcode = '22023';
    end if;
    v_expected := v_quote.deposit_amount;
  else
    if not coalesce(v_quote.is_preorder, false)
       or coalesce(v_quote.payment_status, '') not in ('deposit_paid', 'under_review')
       or not coalesce(v_quote.ready_for_final_payment, false)
       or not private_api.tonecos_preorder_deposit_is_consistent(v_quote.deposit_amount, v_quote.total_amount)
       or coalesce(v_quote.total_amount, 0) <= v_quote.deposit_amount
       or coalesce(v_quote.remaining_amount, 0)
          <> v_quote.total_amount - v_quote.deposit_amount - private_api.quote_coins_paid(v_quote.id) then
      raise exception 'Final payment can only be registered after release' using errcode = '22023';
    end if;
    v_expected := v_quote.remaining_amount;
  end if;

  if v_is_voucher_review and (
       v_quote.payment_voucher_path is null
       or v_quote.payment_voucher_type is distinct from v_payment_type) then
    raise exception 'Voucher does not match the pending payment' using errcode = '22023';
  end if;
  if v_amount is distinct from v_expected then
    raise exception 'Payment amount must match the configured quote amount' using errcode = '22023';
  end if;

  insert into public.quote_payments (
    quote_id, user_id, payment_type, amount, status, payment_method,
    paid_at, recorded_by, payment_voucher_path, updated_at
  ) values (
    p_quote_id, v_quote.user_id, v_payment_type, v_expected, 'completed',
    case when p_method = 'manual' and v_is_voucher_review then 'voucher' else p_method end,
    now(), p_recorded_by,
    case when p_method = 'manual' and v_is_voucher_review then v_quote.payment_voucher_path end, now()
  ) returning id into v_payment_id;

  update public.payment_links
     set status = 'cancelled', updated_at = clock_timestamp()
   where quote_id = p_quote_id and payment_type = v_payment_type and status = 'sent';
  update public.quotes
     set payment_status = case when v_payment_type = 'deposit' then 'deposit_paid' else 'fully_paid' end,
         remaining_amount = case when v_payment_type = 'full' then null else remaining_amount end,
         ready_for_final_payment = case when v_payment_type in ('final', 'full') then false else ready_for_final_payment end,
         payment_voucher_rejection_reason = null,
         payment_voucher_reviewed_at = now(),
         payment_voucher_reviewed_by = p_recorded_by,
         updated_at = now()
   where id = p_quote_id;
  return v_payment_id;
end;
$fn$;

create or replace function private_api.admin_register_preorder_manual_payment(
  p_quote_id uuid, p_payment_type text, p_amount numeric
) returns uuid language plpgsql security definer set search_path = ''
as $function$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return private_api.record_quote_payment(p_quote_id, p_payment_type, p_amount, 'manual', (select auth.uid()));
end;
$function$;

-- ------------------------------------------------------ o que dá para pagar
create function private_api.quote_amount_due(p_quote_id uuid)
returns table (payment_type text, amount numeric)
language sql stable security definer set search_path = ''
as $fn$
  select d.payment_type, d.amount from (
    select case when not coalesce(q.is_preorder, false) then 'full'
                when coalesce(q.payment_status, '') = 'pending' then 'deposit' else 'final' end as payment_type,
           case
             when not coalesce(q.is_preorder, false) and coalesce(q.payment_status, 'pending') = 'pending'
               then round(q.total_amount - coalesce((select sum(p.amount) from public.quote_payments p
                                                      where p.quote_id = q.id and p.status = 'completed'), 0), 2)
             when q.is_preorder and q.payment_status = 'pending' then q.deposit_amount
             when q.is_preorder and q.payment_status = 'deposit_paid' and q.ready_for_final_payment
               then q.remaining_amount
           end as amount
      from public.quotes q
     where q.id = p_quote_id and q.status = 'answered' and q.total_amount > 0
  ) d where d.amount > 0;
$fn$;

-- Quem pode pagar agora: em teste, só a equipe.
create function private_api.online_payment_open_for(p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists (
    select 1 from private_api.online_payment_settings s
     where (s.card or s.pix)
       and (s.mode = 'live' or (s.mode = 'test'
            and exists (select 1 from private_api.admin_users a where a.user_id = p_user_id))));
$fn$;

-- Total no cartão à vista: mesma conta de `cardOptions` em src/services/pricing/card-price.ts.
create function private_api.card_total(p_price numeric)
returns numeric language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_rules jsonb;
  v_rate numeric;
begin
  select value::jsonb into v_rules from public.system_settings where key = 'card_installment_rates';
  v_rate := (v_rules #>> '{rates,1}')::numeric;
  if v_rate is null or v_rate < 0 or v_rate >= 60 then
    return null;
  end if;
  return round(ceil((p_price + coalesce((v_rules ->> 'fixed')::numeric, 0)) / (1 - v_rate / 100) * 100 - 0.000001) / 100, 2);
exception when invalid_text_representation then
  return null;
end;
$fn$;

create function public.online_payment_options(p_quote_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_owner uuid;
  v_settings private_api.online_payment_settings%rowtype;
  v_type text;
  v_amount numeric;
begin
  select user_id into v_owner from public.quotes
   where id = p_quote_id
     and (user_id = (select auth.uid()) or (select private_api.is_current_admin()));
  if v_owner is null or not private_api.online_payment_open_for(v_owner) then
    return null;
  end if;
  select d.payment_type, d.amount into v_type, v_amount from private_api.quote_amount_due(p_quote_id) d;
  if v_amount is null then
    return null;
  end if;
  select * into v_settings from private_api.online_payment_settings;
  return jsonb_build_object(
    'test', v_settings.mode = 'test', 'type', v_type, 'amount', v_amount,
    'card', case when v_settings.card then private_api.card_total(v_amount) end,
    'pix', case when v_settings.pix then v_amount end);
end;
$fn$;

-- ------------------------------------------- usados só por `tonart-payments`
create function public.start_online_payment(p_user_id uuid, p_quote_id uuid, p_method text, p_livemode boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $fn$
declare
  v_quote public.quotes%rowtype;
  v_settings private_api.online_payment_settings%rowtype;
  v_type text;
  v_amount numeric;
  v_charged numeric;
  v_url text;
  v_id uuid;
begin
  select * into v_quote from public.quotes where id = p_quote_id and user_id = p_user_id for update;
  if not found then
    raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0002';
  end if;
  select * into v_settings from private_api.online_payment_settings;
  if not private_api.online_payment_open_for(p_user_id)
     or (v_settings.mode = 'live') is distinct from p_livemode
     or not coalesce(case p_method when 'card' then v_settings.card when 'pix' then v_settings.pix end, false) then
    raise exception 'PAYMENT_METHOD_OFF' using errcode = '22023';
  end if;
  select d.payment_type, d.amount into v_type, v_amount from private_api.quote_amount_due(p_quote_id) d;
  v_charged := case p_method when 'card' then private_api.card_total(v_amount) else v_amount end;
  if v_amount is null or v_charged is null then
    raise exception 'PAYMENT_NOT_DUE' using errcode = '22023';
  end if;

  select o.checkout_url into v_url from private_api.online_payments o
   where o.quote_id = p_quote_id and o.status = 'open' and o.livemode = p_livemode
     and o.method = p_method and o.payment_type = v_type and o.amount = v_amount and o.charged = v_charged
     and o.expires_at > now() + interval '5 minutes'
   order by o.created_at desc limit 1;
  insert into private_api.online_payments (quote_id, user_id, payment_type, method, amount, charged, livemode)
  select p_quote_id, p_user_id, v_type, p_method, v_amount, v_charged, p_livemode
   where v_url is null
  returning id into v_id;
  return jsonb_build_object(
    'id', v_id, 'url', v_url, 'type', v_type, 'charged', v_charged,
    'title', private_api.quote_title(v_quote.requested_catalog_models),
    'email', (select p.email from public.profiles p where p.id = p_user_id),
    'previous', (select coalesce(jsonb_agg(o.session_id), '[]'::jsonb) from private_api.online_payments o
                  where o.quote_id = p_quote_id and o.status = 'open' and o.livemode = p_livemode
                    and v_url is null and o.session_id is not null));
end;
$fn$;

create function public.open_online_payment(p_id uuid, p_session_id text, p_url text, p_expires_at timestamptz)
returns void language sql security definer set search_path = ''
as $fn$
  update private_api.online_payments
     set session_id = p_session_id, checkout_url = p_url, expires_at = p_expires_at, status = 'open'
   where id = p_id and status = 'creating';
$fn$;

create function public.close_online_payment(p_session_id text, p_status text)
returns void language sql security definer set search_path = ''
as $fn$
  update private_api.online_payments set status = p_status
   where session_id = p_session_id and status = 'open' and p_status in ('expired', 'failed');
$fn$;

create function public.online_payment_known(p_session_id text)
returns text language sql stable security definer set search_path = ''
as $fn$
  select status from private_api.online_payments where session_id = p_session_id;
$fn$;

-- Dinheiro confirmado pela Stripe. Repetir não registra de novo. Se o pedido
-- mudou no meio do caminho, fica em "attention" e a equipe é avisada: o
-- pagamento nunca some.
create function public.settle_online_payment(
  p_session_id text, p_payment_intent text, p_amount_cents bigint, p_currency text, p_livemode boolean
) returns text language plpgsql security definer set search_path = ''
as $fn$
declare
  v_quote public.quotes%rowtype;
  v_payment private_api.online_payments%rowtype;
  v_problem text;
  v_recorded uuid;
  v_title text;
begin
  select q.* into v_quote from public.quotes q
    join private_api.online_payments o on o.quote_id = q.id
   where o.session_id = p_session_id for update of q;
  select * into v_payment from private_api.online_payments where session_id = p_session_id for update;
  if not found then
    return 'unknown';
  end if;
  if v_payment.status in ('paid', 'attention') then
    return v_payment.status;
  end if;

  if p_livemode is distinct from v_payment.livemode or lower(p_currency) is distinct from 'brl'
     or p_amount_cents is distinct from (v_payment.charged * 100)::bigint then
    v_problem := 'O valor pago é diferente do cobrado.';
  elsif not p_livemode and not exists (select 1 from private_api.admin_users a where a.user_id = v_payment.user_id) then
    v_problem := 'Pagamento de teste em pedido de cliente.';
  else
    begin
      v_recorded := private_api.record_quote_payment(
        v_payment.quote_id, v_payment.payment_type, v_payment.amount, 'stripe_' || v_payment.method, null);
    exception when others then
      raise warning 'settle_online_payment %: %', p_session_id, sqlerrm;
      v_problem := 'O pedido mudou ou já estava pago quando este valor chegou.';
    end;
  end if;

  update private_api.online_payments
     set status = case when v_problem is null then 'paid' else 'attention' end,
         payment_intent = p_payment_intent, quote_payment_id = v_recorded,
         problem = v_problem, settled_at = now()
   where id = v_payment.id;

  v_title := case when p_livemode then '' else '[Teste] ' end
          || case when v_problem is null then 'Pago pelo site: ' else 'Pagamento para conferir: ' end
          || private_api.quote_title(v_quote.requested_catalog_models);
  perform private_api.queue_order_email(a.user_id, a.email, 'team_order', left(v_title, 160),
      private_api.money_br(p_amount_cents / 100.0)
        || case v_payment.method when 'pix' then ' no Pix. ' else ' no cartão. ' end
        || coalesce(v_problem || ' Fale com o cliente e devolva o valor pela Stripe se for o caso.',
                    'O pedido já avançou sozinho.'),
      '/painel/pedidos/' || v_payment.quote_id, 'Abrir no painel')
     from private_api.tonart_admin_alert_recipients() a;
  return case when v_problem is null then 'paid' else 'attention' end;
end;
$fn$;

create function public.set_online_payment_mode(p_mode text, p_card boolean, p_pix boolean, p_user_id uuid)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if p_mode <> 'off' and p_card and private_api.card_total(100) is null then
    raise exception 'CARD_RATE_MISSING' using errcode = '22023';
  end if;
  update private_api.online_payment_settings
     set mode = p_mode, card = p_card, pix = p_pix, updated_at = now(), updated_by = p_user_id where id;
end;
$fn$;

-- ------------------------------------------------------------------- painel
create function public.admin_online_payments()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (select jsonb_build_object('mode', s.mode, 'card', s.card, 'pix', s.pix,
      'cardRate', private_api.card_total(100) is not null,
      'payments', (select coalesce(jsonb_agg(to_jsonb(r) order by r."createdAt" desc), '[]'::jsonb) from (
          select o.id, o.quote_id as "quoteId", o.payment_type as "type", o.method, o.charged, o.status,
                 not o.livemode as "test", o.problem, coalesce(o.settled_at, o.created_at) as "createdAt",
                 private_api.quote_title(q.requested_catalog_models) as "title"
            from private_api.online_payments o join public.quotes q on q.id = o.quote_id
           where o.status in ('paid', 'attention')
           order by coalesce(o.settled_at, o.created_at) desc limit 20) r))
    from private_api.online_payment_settings s);
end;
$fn$;

-- ------------------------------------------------------------------- avisos
-- Mesma função de 20261225120000 com dois acréscimos: a peça pronta avisa que
-- já dá para pagar pelo site, e o orçamento diz que o pagamento está liberado.
create or replace function private_api.notify_quote_change()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
declare
  v_by_customer boolean := coalesce((select auth.uid()) = new.user_id, false);
  v_piece text := private_api.quote_title(new.requested_catalog_models);
  v_type text;
  v_title text;
  v_message text;
begin
  -- O que o cliente fez interessa à equipe.
  if tg_op = 'INSERT' then
    v_title := 'Pedido novo: ' || v_piece;
    v_message := 'Responda com valor e prazo pelo painel.';
  elsif new.payment_status = 'under_review'
        and new.payment_voucher_path is distinct from old.payment_voucher_path then
    v_title := 'Comprovante para conferir: ' || v_piece;
    v_message := 'O cliente enviou o comprovante. Confira o valor na conta antes de confirmar.';
  end if;
  if v_title is not null then
    perform private_api.queue_order_email(a.user_id, a.email, 'team_order', left(v_title, 160), v_message,
                                          '/painel/pedidos/' || new.id, 'Abrir no painel')
       from private_api.tonart_admin_alert_recipients() a;
    return null;
  end if;

  -- O que a loja fez interessa ao cliente.
  if v_by_customer then
    return null;
  end if;
  if new.payment_status in ('deposit_paid', 'fully_paid')
     and new.payment_status is distinct from old.payment_status
     and new.payment_voucher_rejection_reason is null then
    v_type := 'order_payment';
    v_title := case when new.payment_status = 'deposit_paid' then 'Recebemos sua entrada' else 'Pagamento confirmado' end;
    v_message := v_piece || ' já pode ' || case when new.payment_status = 'deposit_paid'
      then 'entrar em produção. O restante só é cobrado quando ela ficar pronta.'
      else 'seguir. Acompanhe cada etapa na sua conta.' end;
  elsif new.payment_voucher_rejection_reason is not null
        and new.payment_voucher_rejection_reason is distinct from old.payment_voucher_rejection_reason then
    v_type := 'order_voucher';
    v_title := 'Envie o comprovante de novo';
    v_message := 'Não conseguimos confirmar o pagamento de ' || v_piece || '. Motivo: ' || new.payment_voucher_rejection_reason;
  elsif new.payment_link_sent_at is distinct from old.payment_link_sent_at
        and new.payment_link_sent_at is not null then
    v_type := 'order_charge';
    v_title := 'Já dá para pagar: ' || v_piece;
    v_message := 'Os dados para pagar estão no seu pedido. Depois, envie o comprovante por lá mesmo.';
  elsif new.ready_for_final_payment and not old.ready_for_final_payment
        and private_api.online_payment_open_for(new.user_id) then
    v_type := 'order_charge';
    v_title := 'Sua peça ficou pronta: ' || v_piece;
    v_message := 'Falta pagar ' || private_api.money_br(new.remaining_amount) || '. Dá para pagar direto no pedido.';
  elsif new.status = 'answered' and new.total_amount is not null
        and (old.status is distinct from 'answered' or old.total_amount is distinct from new.total_amount) then
    v_type := 'order_quote';
    v_title := case when old.status = 'answered' then 'O valor do seu pedido mudou' else 'Seu orçamento chegou' end;
    v_message := v_piece || ' fica por ' || private_api.money_br(new.total_amount) || '. Veja o prazo e a resposta completa no pedido.'
      || case when private_api.online_payment_open_for(new.user_id) then ' O pagamento já está liberado lá.' else '' end;
  end if;
  if v_type is not null then
    insert into public.user_notifications (user_id, type, title, message, action_url, related_id, related_type)
    values (new.user_id, v_type, left(v_title, 160), left(v_message, 1000),
            '/minha-conta/pedidos/' || new.id, new.id, 'quote');
  end if;
  return null;
exception when others then
  raise warning 'notify_quote_change: %', sqlerrm;
  return null;
end;
$fn$;

drop trigger notify_quote_change on public.quotes;
create trigger notify_quote_change
  after insert or update of status, total_amount, payment_status, payment_link_sent_at,
    payment_voucher_path, payment_voucher_rejection_reason, ready_for_final_payment on public.quotes
  for each row execute function private_api.notify_quote_change();

-- --------------------------------------------------------------- permissões
revoke all on function
  private_api.record_quote_payment(uuid, text, numeric, text, uuid),
  private_api.quote_amount_due(uuid), private_api.online_payment_open_for(uuid), private_api.card_total(numeric)
  from public, anon, authenticated, service_role;
revoke all on function
  public.start_online_payment(uuid, uuid, text, boolean),
  public.open_online_payment(uuid, text, text, timestamptz), public.close_online_payment(text, text),
  public.online_payment_known(text), public.settle_online_payment(text, text, bigint, text, boolean),
  public.set_online_payment_mode(text, boolean, boolean, uuid)
  from public, anon, authenticated;
grant execute on function
  public.start_online_payment(uuid, uuid, text, boolean),
  public.open_online_payment(uuid, text, text, timestamptz), public.close_online_payment(text, text),
  public.online_payment_known(text), public.settle_online_payment(text, text, bigint, text, boolean),
  public.set_online_payment_mode(text, boolean, boolean, uuid)
  to service_role;
revoke all on function public.online_payment_options(uuid), public.admin_online_payments() from public, anon;
grant execute on function public.online_payment_options(uuid), public.admin_online_payments() to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
