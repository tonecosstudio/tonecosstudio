-- Devoluções e contestações (dono, 01/01/2027: a loja registra tudo).
--
-- 1. A Stripe avisa, a função `tonart-payments` pergunta à Stripe e chama
--    `register_stripe_refund`. Devolução fora da Stripe (Pix direto) a equipe
--    registra no painel, em `admin_register_refund`. Nada aqui move dinheiro.
-- 2. Devolveu uma parte: o valor fica registrado e o pedido segue.
-- 3. Devolveu tudo: o pagamento vira `refunded` e o pedido é encerrado, o que
--    também devolve os Coins usados. Peça já enviada ou entregue não encerra.
-- 4. Contestação é o cliente pedindo o dinheiro ao banco. Só conta como
--    devolvida se a loja perder.
begin;

create table private_api.order_refunds (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  -- Nulo quando a equipe devolveu por fora da Stripe.
  online_payment_id uuid references private_api.online_payments(id) on delete cascade,
  stripe_id text unique,
  kind text not null check (kind in ('refund', 'dispute')),
  method text not null check (method in ('card', 'pix', 'manual')),
  amount numeric(10,2) not null check (amount > 0),
  status text not null check (status in ('pending', 'succeeded', 'failed')),
  note text check (note is null or char_length(note) <= 300),
  recorded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  check ((stripe_id is null) = (online_payment_id is null))
);
create index order_refunds_quote_idx on private_api.order_refunds (quote_id, created_at desc);
create index order_refunds_online_payment_idx on private_api.order_refunds (online_payment_id);
create index order_refunds_recorded_by_idx on private_api.order_refunds (recorded_by);
create index online_payments_intent_idx on private_api.online_payments (payment_intent);
alter table private_api.order_refunds enable row level security;
revoke all on private_api.order_refunds from public, anon, authenticated;

-- Quanto do que abateu o pedido já voltou. A taxa do cartão fica de fora.
alter table public.quotes
  add column refunded_amount numeric(10,2) not null default 0 check (refunded_amount >= 0);
alter table public.quotes
  drop constraint tonecos_preorder_payment_status_valid,
  add constraint tonecos_preorder_payment_status_valid check (
    payment_status is null or payment_status in
      ('pending', 'under_review', 'deposit_paid', 'fully_paid', 'failed', 'refunded')
  ) not valid;

-- Dinheiro que entrou no pedido, sem Coins, tenha voltado ou não.
create function private_api.quote_money_in(p_quote_id uuid)
returns numeric language sql stable security definer set search_path = ''
as $fn$
  select coalesce(sum(amount), 0)::numeric(10,2) from public.quote_payments
   where quote_id = p_quote_id and payment_type <> 'coins' and status in ('completed', 'refunded');
$fn$;

-- Refaz a conta do pedido. Devolve true quando este foi o passo que fechou tudo.
create function private_api.apply_order_refunds(p_quote_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $fn$
declare
  v_quote public.quotes%rowtype;
  v_in numeric := private_api.quote_money_in(p_quote_id);
  v_back numeric;
  v_close boolean;
begin
  select * into v_quote from public.quotes where id = p_quote_id for update;
  -- Pagamento que nunca entrou no pedido (`attention`) também não sai dele.
  select least(v_in, round(coalesce(sum(case
           when r.online_payment_id is null then r.amount
           when o.quote_payment_id is null then 0
           else r.amount * o.amount / o.charged end), 0), 2))
    into v_back
    from private_api.order_refunds r
    left join private_api.online_payments o on o.id = r.online_payment_id
   where r.quote_id = p_quote_id and r.status = 'succeeded';

  if v_in <= 0 or v_back < v_in or v_quote.payment_status = 'refunded' then
    update public.quotes set refunded_amount = v_back, updated_at = now()
     where id = p_quote_id and refunded_amount is distinct from v_back;
    return false;
  end if;

  v_close := v_quote.status = 'answered' and not exists (
    select 1 from public.order_progress p
     where p.quote_id = p_quote_id and p.stage in ('shipped', 'delivered'));
  update public.quote_payments set status = 'refunded', updated_at = now()
   where quote_id = p_quote_id and payment_type <> 'coins' and status = 'completed';
  update public.quotes
     set refunded_amount = v_back, payment_status = 'refunded', ready_for_final_payment = false,
         status = case when v_close then 'archived' else status end, updated_at = now()
   where id = p_quote_id;
  if v_close then
    insert into public.quote_events (quote_id, actor_user_id, event_type, from_status, to_status)
    values (p_quote_id, (select auth.uid()), 'status_changed', 'answered', 'archived');
  end if;
  return true;
end;
$fn$;

create function private_api.notify_refund_to_customer(p_quote_id uuid, p_amount numeric, p_method text, p_all boolean)
returns void language sql security definer set search_path = ''
as $fn$
  insert into public.user_notifications (user_id, type, title, message, action_url, related_id, related_type)
  select q.user_id, 'order_payment', 'Devolvemos seu pagamento',
         left('Devolvemos ' || private_api.money_br(p_amount) || ' de ' || private_api.quote_title(q.requested_catalog_models) || '. '
           || case p_method
                when 'card' then 'O valor volta para o mesmo cartão. O dia em que aparece na fatura depende do banco.'
                when 'pix' then 'O valor volta para a conta que fez o Pix, quase sempre em poucos minutos.'
                else 'Confira na sua conta.' end
           || case when p_all and q.status = 'archived' then ' O pedido foi encerrado.' else '' end, 1000),
         '/minha-conta/pedidos/' || q.id, q.id, 'quote'
    from public.quotes q where q.id = p_quote_id;
$fn$;

-- Repetir não registra de novo. O que já deu certo só muda se a Stripe disser
-- que falhou; aviso atrasado de "em andamento" não desfaz nada.
create function public.register_stripe_refund(
  p_stripe_id text, p_kind text, p_payment_intent text, p_amount_cents bigint, p_currency text, p_status text
) returns text language plpgsql security definer set search_path = ''
as $fn$
declare
  v_payment private_api.online_payments%rowtype;
  v_quote public.quotes%rowtype;
  v_before text;
  v_amount numeric(10,2) := round(p_amount_cents / 100.0, 2);
  v_all boolean := false;
  v_money text;
  v_title text;
  v_text text;
  v_coins numeric;
begin
  select q.* into v_quote from public.quotes q
    join private_api.online_payments o on o.quote_id = q.id
   where o.payment_intent = p_payment_intent for update of q;
  select * into v_payment from private_api.online_payments where payment_intent = p_payment_intent for update;
  if not found or p_payment_intent is null then
    return 'unknown';
  end if;
  if lower(p_currency) is distinct from 'brl' then
    raise exception 'REFUND_CURRENCY' using errcode = '22023';
  end if;
  select status into v_before from private_api.order_refunds where stripe_id = p_stripe_id;
  if v_before = p_status or (v_before in ('succeeded', 'failed') and p_status = 'pending') then
    return v_before;
  end if;

  insert into private_api.order_refunds
    (quote_id, online_payment_id, stripe_id, kind, method, amount, status, settled_at)
  values (v_payment.quote_id, v_payment.id, p_stripe_id, p_kind, v_payment.method, v_amount, p_status,
          case when p_status <> 'pending' then now() end)
  on conflict (stripe_id) do update
    set status = excluded.status, amount = excluded.amount, settled_at = excluded.settled_at;

  if p_status = 'succeeded' or v_before = 'succeeded' then
    v_all := private_api.apply_order_refunds(v_payment.quote_id);
  end if;
  if p_status = 'succeeded' and p_kind = 'refund' then
    perform private_api.notify_refund_to_customer(v_payment.quote_id, v_amount, v_payment.method, v_all);
  end if;

  v_money := private_api.money_br(v_amount) || case v_payment.method when 'pix' then ' no Pix. ' else ' no cartão. ' end;
  select * into v_quote from public.quotes where id = v_payment.quote_id;
  if p_kind = 'dispute' then
    v_title := case p_status when 'pending' then 'Pagamento contestado: '
                             when 'succeeded' then 'Contestação perdida: ' else 'Contestação encerrada: ' end;
    v_text := case p_status
      when 'pending' then 'O cliente pediu o dinheiro de volta ao banco. Pare a produção e veja o prazo de resposta na Stripe.'
      when 'succeeded' then 'O banco devolveu o valor ao cliente.'
      else 'O valor ficou com a loja.' end;
  else
    v_title := case p_status when 'pending' then 'Devolução em andamento: '
                             when 'succeeded' then 'Devolvido: ' else 'Devolução não deu certo: ' end;
    v_text := case p_status
      when 'pending' then 'A Stripe ainda está devolvendo. O pedido muda quando ela confirmar.'
      when 'succeeded' then 'O cliente já foi avisado.'
      else 'O dinheiro não chegou ao cliente. Veja o motivo na Stripe e fale com ele.'
           || case when v_before = 'succeeded' then ' O pedido já tinha mudado por causa dela: confira.' else '' end end;
  end if;
  if p_status = 'succeeded' then
    v_text := v_text || case
      when v_all and v_quote.status = 'archived' then ' Todo o pagamento voltou e o pedido foi encerrado.'
      when v_all then ' Todo o pagamento voltou, mas a peça já foi enviada: combine o retorno dela.'
      when v_payment.quote_payment_id is null then ' Este valor nunca entrou no pedido, então ele não mudou.'
      else ' Foi uma parte do que entrou, então o pedido segue.' end;
    select delta into v_coins from public.tonecos_coin_entries
     where user_id = v_payment.user_id and entry_type = 'admin_credit'
       and reference_key = md5('cashback:' || v_payment.quote_id)::uuid;
    if v_coins > 0 then
      v_text := v_text || ' Este pedido rendeu ' || v_coins::integer || ' Coins de cashback: veja se é para estornar.';
    end if;
  end if;
  perform private_api.queue_order_email(a.user_id, a.email, 'team_order',
      left(case when v_payment.livemode then '' else '[Teste] ' end || v_title
           || private_api.quote_title(v_quote.requested_catalog_models), 160),
      v_money || v_text, '/painel/pedidos/' || v_payment.quote_id, 'Abrir no painel')
     from private_api.tonart_admin_alert_recipients() a;
  return p_status;
end;
$fn$;

create function public.online_payment_intent_known(p_payment_intent text)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists (select 1 from private_api.online_payments where payment_intent = p_payment_intent);
$fn$;

-- Devolução feita fora da Stripe. Só registra: o dinheiro a equipe já devolveu.
create function public.admin_register_refund(p_quote_id uuid, p_amount numeric, p_note text default null)
returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_free numeric;
  v_all boolean;
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  select private_api.quote_money_in(q.id) - q.refunded_amount into v_free
    from public.quotes q where q.id = p_quote_id for update;
  if not found then
    raise exception 'REFUND_ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_amount is null or p_amount <> round(p_amount, 2) or p_amount <= 0 or p_amount > v_free then
    raise exception 'REFUND_AMOUNT_INVALID' using errcode = '22023';
  end if;
  insert into private_api.order_refunds (quote_id, kind, method, amount, status, note, recorded_by, settled_at)
  values (p_quote_id, 'refund', 'manual', p_amount, 'succeeded', nullif(btrim(p_note), ''), (select auth.uid()), now());
  v_all := private_api.apply_order_refunds(p_quote_id);
  perform private_api.notify_refund_to_customer(p_quote_id, p_amount, 'manual', v_all);
end;
$fn$;

-- O dono do pedido vê o que voltou; a equipe vê tudo, com a anotação.
create function public.order_refunds(p_quote_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'kind', r.kind, 'method', r.method, 'amount', r.amount, 'status', r.status,
           'note', case when (select private_api.is_current_admin()) then r.note end,
           'createdAt', coalesce(r.settled_at, r.created_at)) order by r.created_at desc), '[]'::jsonb)
    from private_api.order_refunds r join public.quotes q on q.id = r.quote_id
   where r.quote_id = p_quote_id
     and ((select private_api.is_current_admin())
          or (q.user_id = (select auth.uid()) and r.kind = 'refund' and r.status <> 'failed'));
$fn$;

-- Mesma lista, agora com o quanto voltou de cada pagamento.
create or replace function public.admin_online_payments()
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
                 (select coalesce(sum(f.amount), 0) from private_api.order_refunds f
                   where f.online_payment_id = o.id and f.status = 'succeeded') as "refunded",
                 private_api.quote_title(q.requested_catalog_models) as "title"
            from private_api.online_payments o join public.quotes q on q.id = o.quote_id
           where o.status in ('paid', 'attention')
           order by coalesce(o.settled_at, o.created_at) desc limit 20) r))
    from private_api.online_payment_settings s);
end;
$fn$;

-- A cópia diária leva as devoluções.
do $do$
declare
  v_def text := pg_get_functiondef('private_api.backup_content()'::regprocedure);
  v_new text := replace(v_def, '''private_api.online_payments'',', '''private_api.online_payments'', ''private_api.order_refunds'',');
begin
  if v_new = v_def then
    raise exception 'backup_content mudou: inclua order_refunds à mão';
  end if;
  execute v_new;

  -- Cashback só sobre o dinheiro que ficou.
  v_def := pg_get_functiondef('public.admin_grant_order_cashback(uuid,numeric)'::regprocedure);
  v_new := replace(v_def, '- private_api.quote_coins_paid(p_quote_id))', '- private_api.quote_coins_paid(p_quote_id) - v_quote.refunded_amount)');
  if v_new = v_def then
    raise exception 'admin_grant_order_cashback mudou: desconte refunded_amount à mão';
  end if;
  execute v_new;
end;
$do$;

revoke all on function private_api.quote_money_in(uuid), private_api.apply_order_refunds(uuid),
  private_api.notify_refund_to_customer(uuid, numeric, text, boolean)
  from public, anon, authenticated, service_role;
revoke all on function public.register_stripe_refund(text, text, text, bigint, text, text),
  public.online_payment_intent_known(text) from public, anon, authenticated;
grant execute on function public.register_stripe_refund(text, text, text, bigint, text, text),
  public.online_payment_intent_known(text) to service_role;
revoke all on function public.admin_register_refund(uuid, numeric, text), public.order_refunds(uuid) from public, anon;
grant execute on function public.admin_register_refund(uuid, numeric, text), public.order_refunds(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
