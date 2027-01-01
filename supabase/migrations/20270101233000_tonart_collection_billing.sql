-- Cobrança das coleções pela Stripe (dono, 01/01/2027: uma coleção ativa no lançamento).
--
-- 1. O cliente pede, a equipe confere o frete e confirma, o cliente paga na
--    conta dele. Mensal: cartão ou Pix Automático, uma parcela por peça.
-- 2. Quem conta as parcelas é a loja. Quando só falta o que já está em
--    cobrança, a função manda a Stripe parar no fim do mês pago. Não usar
--    `cancel_at` com data: a Stripe cobraria a última parcela pela metade.
-- 3. Cada parcela paga libera a próxima peça. Sem pagamento, a peça não sai.
-- 4. Cancelar para as próximas cobranças e tira as peças ainda não pagas. O que
--    já foi pago continua.
begin;

alter table public.subscriptions
  -- Frete já incluído em `collection_total`.
  add column collection_shipping numeric(10,2) not null default 0 check (collection_shipping >= 0);

create table private_api.collection_plans (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  recurring boolean not null,
  method text not null check (method in ('card', 'pix')),
  installments smallint not null check (installments between 1 and 12),
  -- `amount` é a parcela; `charged` é o que o cliente paga (cartão inclui a taxa).
  amount numeric(10,2) not null check (amount > 0),
  charged numeric(10,2) not null check (charged >= amount),
  livemode boolean not null,
  status text not null default 'creating'
    check (status in ('creating', 'open', 'active', 'late', 'ended', 'canceled', 'expired', 'failed')),
  session_id text unique,
  checkout_url text,
  expires_at timestamptz,
  stripe_subscription text unique,
  stripe_customer text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index collection_plans_subscription_idx on private_api.collection_plans (subscription_id, created_at desc);
create index collection_plans_user_idx on private_api.collection_plans (user_id);
-- Nunca duas cobranças mensais vivas para a mesma assinatura.
create unique index collection_plans_one_live on private_api.collection_plans (subscription_id)
  where status in ('active', 'late');

create table private_api.collection_charges (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references private_api.collection_plans(id) on delete cascade,
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  -- Fatura da Stripe no mensal; sessão no pagamento único.
  stripe_ref text not null unique,
  payment_intent text unique,
  delivery_ids uuid[] not null default '{}',
  charged numeric(10,2) not null,
  status text not null check (status in ('paid', 'attention')),
  problem text,
  paid_at timestamptz not null default now()
);
create index collection_charges_plan_idx on private_api.collection_charges (plan_id);
create index collection_charges_subscription_idx on private_api.collection_charges (subscription_id);

alter table private_api.collection_plans enable row level security;
alter table private_api.collection_charges enable row level security;
revoke all on private_api.collection_plans, private_api.collection_charges from public, anon, authenticated;

alter table private_api.order_refunds
  alter column quote_id drop not null,
  add column collection_charge_id uuid references private_api.collection_charges(id) on delete cascade,
  drop constraint order_refunds_check,
  add constraint order_refunds_target check (
    (quote_id is not null and collection_charge_id is null and (stripe_id is null) = (online_payment_id is null))
    or (quote_id is null and online_payment_id is null and collection_charge_id is not null and stripe_id is not null));
create index order_refunds_collection_charge_idx on private_api.order_refunds (collection_charge_id);

-- ------------------------------------------------------------------ contas
create function private_api.collection_open_pieces(p_subscription uuid)
returns integer language sql stable security definer set search_path = ''
as $fn$
  select count(*)::integer from public.subscription_deliveries
   where subscription_id = p_subscription and paid_at is null and status::text <> 'cancelled';
$fn$;

-- O que dá para pagar agora. Uma parcela só vira pagamento único.
create function private_api.collection_due(p_subscription uuid)
returns table (recurring boolean, installments integer, amount numeric)
language sql stable security definer set search_path = ''
as $fn$
  select s.collection_payment_mode = 'monthly' and o.n > 1,
         case when s.collection_payment_mode = 'monthly' then o.n else 1 end,
         case when s.collection_payment_mode = 'monthly'
              then round(s.collection_total / s.deliveries_total, 2) else s.collection_total end
    from public.subscriptions s, lateral (select private_api.collection_open_pieces(s.id) n) o
   where s.id = p_subscription and s.status::text = 'active' and s.collection_total > 0 and o.n > 0
     and (s.collection_payment_mode = 'monthly' or (s.collection_payment_mode = 'full' and o.n = s.deliveries_total))
     and not exists (select 1 from private_api.collection_plans p
                      where p.subscription_id = s.id and p.status in ('active', 'late'));
$fn$;

create function private_api.refresh_collection_totals(p_subscription uuid)
returns void language sql security definer set search_path = ''
as $fn$
  update public.subscriptions s set
    payment_status = (case when o.n = 0 then 'paid' else 'pending' end)::public.payment_status,
    total_paid = round(s.collection_total * o.paid / s.deliveries_total, 2), updated_at = now()
    from (select count(*) filter (where paid_at is null) n, count(paid_at) paid
            from public.subscription_deliveries
           where subscription_id = p_subscription and status::text <> 'cancelled') o
   where s.id = p_subscription;
$fn$;

-- Tira peças da assinatura e encolhe o total na mesma proporção.
create function private_api.drop_collection_pieces(p_subscription uuid, p_deliveries uuid[])
returns integer language plpgsql security definer set search_path = ''
as $fn$
declare
  v_gone integer;
begin
  update public.subscription_deliveries set status = 'cancelled', paid_at = null, updated_at = now()
   where subscription_id = p_subscription and id = any (p_deliveries) and status::text = 'scheduled';
  get diagnostics v_gone = row_count;
  if v_gone = 0 then return 0; end if;
  update public.subscriptions s set
    status = (case when s.deliveries_total <= v_gone then 'cancelled' else s.status::text end)::public.subscription_status,
    cancelled_at = case when s.deliveries_total <= v_gone then now() else s.cancelled_at end,
    collection_total = case when s.deliveries_total <= v_gone then s.collection_total
                            else round(s.collection_total * (s.deliveries_total - v_gone) / s.deliveries_total, 2) end,
    collection_shipping = case when s.deliveries_total <= v_gone then s.collection_shipping
                               else round(s.collection_shipping * (s.deliveries_total - v_gone) / s.deliveries_total, 2) end,
    deliveries_total = greatest(1, s.deliveries_total - v_gone), updated_at = now()
   where s.id = p_subscription;
  perform private_api.refresh_collection_totals(p_subscription);
  return v_gone;
end;
$fn$;

-- O que a conta do cliente mostra. Nulo: pagamento combinado fora do site.
create function private_api.collection_plan_view(p_subscription uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_plan private_api.collection_plans%rowtype;
  v_due record;
  v_user uuid;
  v_settings private_api.online_payment_settings%rowtype;
begin
  select * into v_plan from private_api.collection_plans
   where subscription_id = p_subscription and status in ('active', 'late') limit 1;
  if found then
    return jsonb_build_object('state', v_plan.status, 'recurring', true, 'method', v_plan.method,
      'installments', v_plan.installments, 'charged', v_plan.charged,
      'left', private_api.collection_open_pieces(p_subscription));
  end if;
  select user_id into v_user from public.subscriptions where id = p_subscription;
  select * into v_due from private_api.collection_due(p_subscription);
  if not found or not private_api.online_payment_open_for(v_user) then
    return null;
  end if;
  select * into v_settings from private_api.online_payment_settings;
  return jsonb_build_object('state', 'due', 'recurring', v_due.recurring, 'installments', v_due.installments,
    'test', v_settings.mode = 'test', 'left', v_due.installments,
    'card', case when v_settings.card then private_api.card_total(v_due.amount) end,
    'pix', case when v_settings.pix then v_due.amount end);
end;
$fn$;

-- ------------------------------------------- usados só por `tonart-payments`
create function public.start_collection_payment(p_user_id uuid, p_subscription_id uuid, p_method text, p_livemode boolean)
returns jsonb language plpgsql security definer set search_path = ''
as $fn$
declare
  v_row public.subscriptions%rowtype;
  v_settings private_api.online_payment_settings%rowtype;
  v_due record;
  v_charged numeric;
  v_url text;
  v_id uuid;
begin
  select * into v_row from public.subscriptions where id = p_subscription_id and user_id = p_user_id for update;
  if not found then
    raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0002';
  end if;
  select * into v_settings from private_api.online_payment_settings;
  if not private_api.online_payment_open_for(p_user_id)
     or (v_settings.mode = 'live') is distinct from p_livemode
     or not coalesce(case p_method when 'card' then v_settings.card when 'pix' then v_settings.pix end, false) then
    raise exception 'PAYMENT_METHOD_OFF' using errcode = '22023';
  end if;
  select * into v_due from private_api.collection_due(p_subscription_id);
  v_charged := case p_method when 'card' then private_api.card_total(v_due.amount) else v_due.amount end;
  if v_charged is null then
    raise exception 'PAYMENT_NOT_DUE' using errcode = '22023';
  end if;
  select checkout_url into v_url from private_api.collection_plans
   where subscription_id = p_subscription_id and status = 'open' and livemode = p_livemode and method = p_method
     and recurring = v_due.recurring and installments = v_due.installments and charged = v_charged
     and expires_at > now() + interval '5 minutes'
   order by created_at desc limit 1;
  insert into private_api.collection_plans
    (subscription_id, user_id, recurring, method, installments, amount, charged, livemode)
  select p_subscription_id, p_user_id, v_due.recurring, p_method, v_due.installments, v_due.amount, v_charged, p_livemode
   where v_url is null
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'url', v_url, 'recurring', v_due.recurring,
    'installments', v_due.installments, 'charged', v_charged,
    'title', (select name from public.collections where id = v_row.collection_id),
    'email', (select email from public.profiles where id = p_user_id),
    'previous', (select coalesce(jsonb_agg(session_id), '[]'::jsonb) from private_api.collection_plans
                  where subscription_id = p_subscription_id and status = 'open' and livemode = p_livemode
                    and v_url is null and session_id is not null));
end;
$fn$;

create function public.open_collection_payment(p_id uuid, p_session_id text, p_url text, p_expires_at timestamptz)
returns void language sql security definer set search_path = ''
as $fn$
  update private_api.collection_plans
     set session_id = p_session_id, checkout_url = p_url, expires_at = p_expires_at, status = 'open', updated_at = now()
   where id = p_id and status = 'creating';
$fn$;

create function public.close_collection_payment(p_session_id text, p_status text)
returns void language sql security definer set search_path = ''
as $fn$
  update private_api.collection_plans set status = p_status, updated_at = now()
   where session_id = p_session_id and status = 'open' and p_status in ('expired', 'failed');
$fn$;

-- Aceita a sessão ou a assinatura da Stripe.
create function public.collection_plan_known(p_ref text)
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select jsonb_build_object('id', id, 'status', status, 'recurring', recurring, 'stripeSubscription', stripe_subscription,
                            'left', private_api.collection_open_pieces(subscription_id))
    from private_api.collection_plans where session_id = p_ref or stripe_subscription = p_ref;
$fn$;

create function public.bind_collection_plan(p_session_id text, p_stripe_subscription text, p_stripe_customer text)
returns void language sql security definer set search_path = ''
as $fn$
  update private_api.collection_plans
     set stripe_subscription = p_stripe_subscription, stripe_customer = p_stripe_customer, status = 'active', updated_at = now()
   where session_id = p_session_id and recurring and status in ('open', 'expired', 'failed');
$fn$;

-- Devolve quantas peças ainda faltam pagar. Repetir não registra de novo.
create function public.settle_collection_charge(
  p_plan_id uuid, p_ref text, p_payment_intent text, p_amount_cents bigint, p_currency text, p_livemode boolean
) returns integer language plpgsql security definer set search_path = ''
as $fn$
declare
  v_row public.subscriptions%rowtype;
  v_plan private_api.collection_plans%rowtype;
  v_ids uuid[] := '{}';
  v_problem text;
  v_name text;
  v_paid integer;
  v_left integer;
begin
  select s.* into v_row from public.subscriptions s join private_api.collection_plans p on p.subscription_id = s.id
   where p.id = p_plan_id for update of s;
  select * into v_plan from private_api.collection_plans where id = p_plan_id for update;
  if not found then
    raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if exists (select 1 from private_api.collection_charges where stripe_ref = p_ref) then
    return private_api.collection_open_pieces(v_row.id);
  end if;
  if p_livemode is distinct from v_plan.livemode or lower(p_currency) is distinct from 'brl'
     or p_amount_cents is distinct from (v_plan.charged * 100)::bigint then
    v_problem := 'O valor pago é diferente do cobrado.';
  elsif not p_livemode and not exists (select 1 from private_api.admin_users where user_id = v_plan.user_id) then
    v_problem := 'Pagamento de teste em assinatura de cliente.';
  else
    select coalesce(array_agg(id order by delivery_number), '{}') into v_ids from (
      select id, delivery_number from public.subscription_deliveries
       where subscription_id = v_row.id and paid_at is null and status::text <> 'cancelled'
       order by delivery_number
       limit case when v_plan.recurring or v_row.collection_payment_mode = 'monthly' then 1 end) d;
    if cardinality(v_ids) = 0 then
      v_problem := 'Não havia peça esperando pagamento.';
    end if;
  end if;
  insert into private_api.collection_charges
    (plan_id, subscription_id, stripe_ref, payment_intent, delivery_ids, charged, status, problem)
  values (v_plan.id, v_row.id, p_ref, p_payment_intent, v_ids, p_amount_cents / 100.0,
          case when v_problem is null then 'paid' else 'attention' end, v_problem);
  update public.subscription_deliveries set paid_at = now(), updated_at = now() where id = any (v_ids);
  if not v_plan.recurring then
    update private_api.collection_plans set status = 'ended', updated_at = now() where id = v_plan.id;
  end if;
  perform private_api.refresh_collection_totals(v_row.id);

  v_left := private_api.collection_open_pieces(v_row.id);
  select count(*) into v_paid from public.subscription_deliveries
   where subscription_id = v_row.id and paid_at is not null and status::text <> 'cancelled';
  select name into v_name from public.collections where id = v_row.collection_id;
  if v_problem is null then
    insert into public.user_notifications (user_id, type, title, message, action_url)
    values (v_row.user_id, 'collection_payment', left('Pagamento confirmado: ' || v_name, 160),
      case when v_row.collection_payment_mode = 'full' then 'Está tudo pago. '
           else 'Parcela ' || v_paid || ' de ' || v_row.deliveries_total || ', ' || private_api.money_br(p_amount_cents / 100.0) || '. ' end
      || case when v_left = 0 and v_row.collection_payment_mode = 'monthly' then 'Foi a última. '
              when v_left > 0 then 'Faltam ' || v_left || '. ' else '' end
      || 'O mês de cada peça está na sua conta.', '/minha-conta/colecoes');
  end if;
  perform private_api.queue_order_email(a.user_id, a.email, 'team_collection',
      left(case when p_livemode then '' else '[Teste] ' end
           || case when v_problem is null then 'Coleção paga: ' else 'Pagamento de coleção para conferir: ' end || v_name, 160),
      private_api.money_br(p_amount_cents / 100.0) || case v_plan.method when 'pix' then ' no Pix. ' else ' no cartão. ' end
        || coalesce(v_problem || ' Fale com o cliente e devolva o valor pela Stripe se for o caso.',
                    v_paid || ' de ' || v_row.deliveries_total || ' peças pagas.'),
      '/painel/colecoes', 'Abrir no painel')
     from private_api.tonart_admin_alert_recipients() a;
  return v_left;
end;
$fn$;

create function public.set_collection_plan_state(p_plan_id uuid, p_status text)
returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_plan private_api.collection_plans%rowtype;
  v_name text;
  v_who text;
  v_status text := p_status;
begin
  if p_status not in ('active', 'late', 'canceled') then
    raise exception 'PLAN_STATE_INVALID' using errcode = '22023';
  end if;
  select * into v_plan from private_api.collection_plans where id = p_plan_id for update;
  if v_status = 'canceled' and private_api.collection_open_pieces(v_plan.subscription_id) = 0 then
    v_status := 'ended';
  end if;
  if not found or v_plan.status = v_status or v_plan.status not in ('active', 'late') then
    return;
  end if;
  update private_api.collection_plans set status = v_status, updated_at = now() where id = p_plan_id;
  if v_status not in ('late', 'canceled') then
    return;
  end if;
  select c.name, coalesce(nullif(btrim(p.full_name), ''), p.email) into v_name, v_who
    from public.subscriptions s join public.collections c on c.id = s.collection_id
    join public.profiles p on p.id = s.user_id where s.id = v_plan.subscription_id;
  insert into public.user_notifications (user_id, type, title, message, action_url)
  values (v_plan.user_id, 'collection_payment',
    left(case v_status when 'late' then 'Não conseguimos cobrar a parcela: ' else 'A cobrança automática parou: ' end || v_name, 160),
    case v_status
      when 'late' then 'Confira o cartão ou o saldo. Dá para resolver na sua conta, e a próxima peça espera por isso.'
      else 'As peças já pagas continuam garantidas. Para receber as outras, volte a pagar pela sua conta.' end,
    '/minha-conta/colecoes');
  perform private_api.queue_order_email(a.user_id, a.email, 'team_collection',
      left(case v_status when 'late' then 'Parcela não entrou: ' else 'Cobrança parou: ' end || v_name, 160),
      v_who || case v_status
        when 'late' then ': a cobrança falhou e a Stripe vai tentar de novo. Não envie a próxima peça até o pagamento entrar.'
        else ': a Stripe parou de cobrar. O que não foi pago não sai. O cliente já foi avisado.' end,
      '/painel/colecoes', 'Abrir no painel')
     from private_api.tonart_admin_alert_recipients() a;
end;
$fn$;

-- Quem pode mexer na cobrança: o dono da assinatura ou a equipe.
create function public.collection_plan_for(p_actor uuid, p_subscription_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select jsonb_build_object('left', private_api.collection_open_pieces(s.id),
      'stripeSubscription', l.stripe_subscription, 'stripeCustomer', l.stripe_customer,
      'sessions', (select coalesce(jsonb_agg(session_id), '[]'::jsonb) from private_api.collection_plans
                    where subscription_id = s.id and status = 'open' and session_id is not null))
    from public.subscriptions s
    left join private_api.collection_plans l on l.subscription_id = s.id and l.status in ('active', 'late')
   where s.id = p_subscription_id and s.collection_payment_mode is not null
     and (s.user_id = p_actor or exists (select 1 from private_api.admin_users where user_id = p_actor));
$fn$;

-- Chamada depois que a Stripe já parou de cobrar.
create function public.cancel_collection_plan(p_actor uuid, p_subscription_id uuid)
returns integer language plpgsql security definer set search_path = ''
as $fn$
declare
  v_row public.subscriptions%rowtype;
  v_name text;
  v_gone integer;
  v_left integer;
begin
  if public.collection_plan_for(p_actor, p_subscription_id) is null then
    raise exception 'PAYMENT_NOT_FOUND' using errcode = 'P0002';
  end if;
  select * into v_row from public.subscriptions where id = p_subscription_id for update;
  update private_api.collection_plans set status = 'canceled', updated_at = now()
   where subscription_id = p_subscription_id and status in ('active', 'late');
  v_gone := private_api.drop_collection_pieces(p_subscription_id, array(
    select id from public.subscription_deliveries
     where subscription_id = p_subscription_id and paid_at is null and status::text = 'scheduled'));
  if v_gone = 0 then return 0; end if;
  select name into v_name from public.collections where id = v_row.collection_id;
  select count(*) into v_left from public.subscription_deliveries
   where subscription_id = p_subscription_id and status::text not in ('cancelled', 'delivered');
  insert into public.user_notifications (user_id, type, title, message, action_url)
  values (v_row.user_id, 'collection_payment', left('Assinatura cancelada: ' || v_name, 160),
    'Nada mais será cobrado.' || case when v_left > 0
      then ' Você ainda recebe ' || case when v_left = 1 then 'a peça que já pagou.' else 'as ' || v_left || ' peças que já pagou.' end
      else '' end, '/minha-conta/colecoes');
  perform private_api.queue_order_email(a.user_id, a.email, 'team_collection',
      left('Assinatura cancelada: ' || v_name, 160),
      (select coalesce(nullif(btrim(full_name), ''), email) from public.profiles where id = v_row.user_id)
        || case when p_actor = v_row.user_id then ' cancelou pela conta.' else ': cancelada pela equipe.' end
        || case when v_left > 0 then ' Peças pagas que ainda precisam sair: ' || v_left || '.' else ' Nenhuma peça a enviar.' end,
      '/painel/colecoes', 'Abrir no painel')
     from private_api.tonart_admin_alert_recipients() a;
  return v_gone;
end;
$fn$;

-- ------------------------------------------------------- devolução de parcela
create function private_api.register_collection_refund(
  p_charge_id uuid, p_stripe_id text, p_kind text, p_amount numeric, p_status text
) returns text language plpgsql security definer set search_path = ''
as $fn$
declare
  v_charge private_api.collection_charges%rowtype;
  v_row public.subscriptions%rowtype;
  v_method text;
  v_name text;
  v_before text;
  v_back numeric;
  v_all boolean := false;
  v_text text;
begin
  select s.* into v_row from public.subscriptions s join private_api.collection_charges c on c.subscription_id = s.id
   where c.id = p_charge_id for update of s;
  select * into v_charge from private_api.collection_charges where id = p_charge_id for update;
  select method into v_method from private_api.collection_plans where id = v_charge.plan_id;
  select name into v_name from public.collections where id = v_row.collection_id;
  select status into v_before from private_api.order_refunds where stripe_id = p_stripe_id;
  if v_before = p_status or (v_before in ('succeeded', 'failed') and p_status = 'pending') then
    return v_before;
  end if;
  insert into private_api.order_refunds (collection_charge_id, stripe_id, kind, method, amount, status, settled_at)
  values (v_charge.id, p_stripe_id, p_kind, v_method, p_amount, p_status, case when p_status <> 'pending' then now() end)
  on conflict (stripe_id) do update
    set status = excluded.status, amount = excluded.amount, settled_at = excluded.settled_at;
  if p_status = 'succeeded' then
    select sum(amount) into v_back from private_api.order_refunds
     where collection_charge_id = v_charge.id and status = 'succeeded';
    v_all := v_charge.status = 'paid' and v_back >= v_charge.charged;
    if v_all then
      -- Em produção: fica sem pagamento, então não sai até a equipe decidir.
      update public.subscription_deliveries set paid_at = null, updated_at = now()
       where id = any (v_charge.delivery_ids) and status::text = 'in_production';
      perform private_api.drop_collection_pieces(v_row.id, v_charge.delivery_ids);
      perform private_api.refresh_collection_totals(v_row.id);
    end if;
    if p_kind = 'refund' then
      insert into public.user_notifications (user_id, type, title, message, action_url)
      values (v_row.user_id, 'collection_refund', left('Devolvemos seu pagamento: ' || v_name, 160),
        'Devolvemos ' || private_api.money_br(p_amount) || '. ' || case v_method
          when 'card' then 'O valor volta para o mesmo cartão. O dia em que aparece na fatura depende do banco.'
          else 'O valor volta para a conta que fez o Pix, quase sempre em poucos minutos.' end, '/minha-conta/colecoes');
    end if;
  end if;
  v_text := case
    when p_kind = 'dispute' and p_status = 'pending' then 'O cliente pediu o dinheiro de volta ao banco. Veja o prazo de resposta na Stripe.'
    when p_kind = 'dispute' and p_status = 'succeeded' then 'O banco devolveu o valor ao cliente.'
    when p_kind = 'dispute' then 'A contestação terminou e o valor ficou com a loja.'
    when p_status = 'pending' then 'A Stripe ainda está devolvendo.'
    when p_status = 'failed' then 'A devolução não deu certo. Veja o motivo na Stripe e fale com o cliente.'
    else 'Devolvido, e o cliente já foi avisado.' end
    || case when v_all then ' A peça dessa parcela saiu da assinatura, se ainda não estava em produção.'
                         || case when exists (select 1 from private_api.collection_plans
                                               where subscription_id = v_row.id and status in ('active', 'late'))
                                 then ' As próximas parcelas continuam: cancele a assinatura no painel se for o caso.' else '' end
            else '' end;
  perform private_api.queue_order_email(a.user_id, a.email, 'team_collection',
      left('Devolução de coleção: ' || v_name, 160), private_api.money_br(p_amount) || '. ' || v_text,
      '/painel/colecoes', 'Abrir no painel')
     from private_api.tonart_admin_alert_recipients() a;
  return p_status;
end;
$fn$;

alter function public.register_stripe_refund(text, text, text, bigint, text, text) set schema private_api;
alter function private_api.register_stripe_refund(text, text, text, bigint, text, text) rename to register_order_refund;
create function public.register_stripe_refund(
  p_stripe_id text, p_kind text, p_payment_intent text, p_amount_cents bigint, p_currency text, p_status text
) returns text language plpgsql security definer set search_path = ''
as $fn$
declare
  v_charge uuid;
begin
  select id into v_charge from private_api.collection_charges where payment_intent = p_payment_intent;
  if v_charge is null then
    return private_api.register_order_refund(p_stripe_id, p_kind, p_payment_intent, p_amount_cents, p_currency, p_status);
  end if;
  if lower(p_currency) is distinct from 'brl' then
    raise exception 'REFUND_CURRENCY' using errcode = '22023';
  end if;
  return private_api.register_collection_refund(v_charge, p_stripe_id, p_kind, round(p_amount_cents / 100.0, 2), p_status);
end;
$fn$;

create or replace function public.online_payment_intent_known(p_payment_intent text)
returns boolean language sql stable security definer set search_path = ''
as $fn$
  select exists (select 1 from private_api.online_payments where payment_intent = p_payment_intent)
      or exists (select 1 from private_api.collection_charges where payment_intent = p_payment_intent);
$fn$;

-- --------------------------------------------- funções que já existiam
-- Igual à anterior, com o frete por peça e o aviso de que já dá para pagar.
drop function public.admin_start_collection(uuid, jsonb);
create function public.admin_start_collection(p_request_id uuid, p_schedule jsonb, p_shipping_per_piece numeric default 0)
returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  v_request public.collection_requests%rowtype;
  v_collection public.collections%rowtype;
  v_plan uuid;
  v_type text;
  v_expected integer;
  v_id uuid;
  v_shipping numeric(10,2);
  v_online boolean;
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_shipping_per_piece is null or p_shipping_per_piece < 0 or p_shipping_per_piece > 999
     or p_shipping_per_piece <> round(p_shipping_per_piece, 2) then
    raise exception 'COLLECTION_SHIPPING_INVALID' using errcode = '22023';
  end if;
  select * into v_request from public.collection_requests where id = p_request_id and status = 'new' for update;
  if not found then
    raise exception 'COLLECTION_REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;
  select * into v_collection from public.collections where id = v_request.collection_id for update;
  if not found then
    raise exception 'COLLECTION_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_collection.subscriber_limit <= private_api.collection_subscribers(v_collection.id) then
    raise exception 'COLLECTION_FULL' using errcode = '22023';
  end if;
  if jsonb_typeof(p_schedule) is distinct from 'array'
     or jsonb_array_length(p_schedule) <> v_request.pieces
     or (select count(distinct m.id) from jsonb_array_elements(p_schedule) e(item)
           join public.collection_models m on m.id = (e.item->>'itemId')::uuid
            and m.collection_id = v_collection.id) <> v_request.pieces
     or (select count(distinct e.item->>'month') from jsonb_array_elements(p_schedule) e(item)
          where e.item->>'month' ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$') <> v_request.pieces then
    raise exception 'COLLECTION_SCHEDULE_INVALID' using errcode = '22023';
  end if;
  v_type := case when v_request.pieces = 1 then 'avulso' when v_request.pieces <= 3 then 'trimestral'
                 when v_request.pieces <= 6 then 'semestral' else 'anual' end;
  v_expected := case v_type when 'avulso' then 1 when 'trimestral' then 3 when 'semestral' then 6 else 12 end;
  select id into v_plan from public.subscription_plans where plan_type = v_type order by is_active desc, created_at limit 1;
  if v_plan is null then
    -- Só para cumprir o vínculo obrigatório; inativo, nunca aparece à venda.
    insert into public.subscription_plans (name, plan_type, price, price_full, price_pix,
      deliveries_total, model_selection_limit, deliveries_per_cycle, is_active)
    values ('Plano ' || v_type, v_type, v_request.shown_total, v_request.shown_total, v_request.shown_total,
      v_expected, v_expected, v_expected, false) returning id into v_plan;
  end if;
  v_shipping := p_shipping_per_piece * v_request.pieces;
  insert into public.subscriptions (user_id, plan_id, plan_type, collection_id, status, payment_status,
    payment_method, deliveries_total, started_at, collection_payment_mode, collection_total, collection_shipping)
  values (v_request.user_id, v_plan, v_type, v_collection.id, 'active', 'pending', 'pix',
    v_request.pieces, now(), v_request.payment_mode, v_request.shown_total + v_shipping, v_shipping)
    returning id into v_id;
  insert into public.subscription_deliveries (subscription_id, cycle_id, collection_id, collection_model_id,
    status, delivery_date, delivery_number, delivery_order)
  select v_id, private_api.month_cycle(s.month), v_collection.id, s.item_id, 'scheduled', s.month, s.n, s.n
    from (select (e.item->>'itemId')::uuid as item_id,
                 to_date(e.item->>'month' || '-01', 'YYYY-MM-DD') as month,
                 row_number() over (order by e.item->>'month')::integer as n
            from jsonb_array_elements(p_schedule) e(item)) s;
  update public.collection_requests set status = 'answered', answered_at = now() where id = p_request_id;
  v_online := private_api.online_payment_open_for(v_request.user_id);
  insert into public.user_notifications (user_id, type, title, message, action_url)
  values (v_request.user_id, 'collection_started',
          case when v_online then 'Sua assinatura está pronta: ' else 'Sua coleção começou: ' end || v_collection.name,
          case when v_online then 'Falta só pagar para garantir as peças. ' else '' end
            || 'O mês de cada peça já está na sua conta.', '/minha-conta/colecoes');
  return v_id;
end;
$fn$;

-- Igual à anterior, com a cobrança.
create or replace function public.get_my_collections()
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select jsonb_build_object(
    'interests', coalesce((select jsonb_agg(collection_id) from public.collection_interest
                            where user_id = (select auth.uid())), '[]'::jsonb),
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'collectionId', c.id, 'slug', c.slug, 'name', c.name, 'accent', c.accent,
        'mode', s.collection_payment_mode, 'total', s.collection_total,
        'shipping', s.collection_shipping, 'plan', private_api.collection_plan_view(s.id),
        'deliveries', (select jsonb_agg(jsonb_build_object(
              'id', d.id, 'number', d.delivery_number, 'month', to_char(d.delivery_date, 'YYYY-MM'),
              'status', d.status, 'trackingCode', d.tracking_code, 'paid', d.paid_at is not null,
              'item', private_api.collection_item_json(i, d.status::text = 'delivered'))
              order by d.delivery_number)
            from public.subscription_deliveries d
            join public.collection_models i on i.id = d.collection_model_id
           where d.subscription_id = s.id and d.status::text <> 'cancelled')) order by s.created_at desc)
        from public.subscriptions s join public.collections c on c.id = s.collection_id
       where s.user_id = (select auth.uid()) and s.collection_payment_mode is not null
         and exists (select 1 from public.subscription_deliveries x
                      where x.subscription_id = s.id and x.status::text <> 'cancelled')), '[]'::jsonb));
$fn$;

create or replace function public.admin_collection_deliveries(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', d.id, 'subscriptionId', d.subscription_id, 'collectionId', d.collection_id,
      'itemId', d.collection_model_id, 'month', to_char(d.delivery_date, 'YYYY-MM'),
      'number', d.delivery_number, 'pieces', s.deliveries_total, 'status', d.status,
      'paid', d.paid_at is not null, 'trackingCode', d.tracking_code,
      'charge', (select case when l.status in ('active', 'late') then l.status end
                   from private_api.collection_plans l where l.subscription_id = s.id
                  order by l.created_at desc limit 1),
      'mode', s.collection_payment_mode, 'total', s.collection_total, 'userId', s.user_id,
      'customerName', p.full_name, 'customerEmail', p.email, 'whatsapp', to_jsonb(p)->>'whatsapp')
      order by d.delivery_date, p.full_name), '[]'::jsonb)
    from public.subscription_deliveries d
    join public.subscriptions s on s.id = d.subscription_id
    join public.profiles p on p.id = s.user_id
   where d.collection_model_id is not null and d.status::text <> 'cancelled'
     and d.delivery_date between p_from and p_to);
end;
$fn$;

create or replace function private_api.notify_collection_request()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
declare
  v_name text;
begin
  select coalesce(nullif(btrim(full_name), ''), email) into v_name from public.profiles where id = new.user_id;
  perform private_api.queue_order_email(a.user_id, a.email, 'team_collection',
      left('Assinatura nova: ' || new.collection_name, 160),
      coalesce(v_name, 'Um cliente') || ' pediu '
        || case when new.pieces = 1 then '1 peça' else new.pieces || ' peças' end || ', '
        || case when new.payment_mode = 'monthly' and new.pieces > 1
                then new.pieces || 'x de ' || private_api.money_br(round(new.shown_total / new.pieces, 2))
                else private_api.money_br(new.shown_total) || ' de uma vez' end
        || '. Confira o frete e confirme a assinatura no painel. Depois disso o cliente já consegue pagar pela conta dele.',
      '/painel/registros', 'Abrir no painel')
     from private_api.tonart_admin_alert_recipients() a;
  return null;
exception when others then
  raise warning 'notify_collection_request: %', sqlerrm;
  return null;
end;
$fn$;

create or replace function private_api.email_user_notification()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  perform private_api.queue_order_email(p.id, p.email, new.type, new.title, new.message, new.action_url,
      case new.type when 'order_quote' then 'Ver o orçamento'
                    when 'order_charge' then 'Pagar o pedido'
                    when 'order_voucher' then 'Enviar o comprovante'
                    when 'collector_pieces' then 'Ver minhas peças'
                    when 'collection_started' then 'Ver minha coleção'
                    when 'collection_delivery' then 'Ver minha coleção'
                    when 'collection_payment' then 'Ver minha coleção'
                    -- Devolução não tem o que acompanhar: e-mail sem botão (dono, 01/01/2027).
                    when 'order_refund' then '' when 'collection_refund' then ''
                    when 'collection_open' then 'Ver a coleção'
                    else 'Acompanhar o pedido' end)
     from public.profiles p where p.id = new.user_id;
  return null;
exception when others then
  raise warning 'email_user_notification: %', sqlerrm;
  return null;
end;
$fn$;

drop trigger email_user_notification on public.user_notifications;
create trigger email_user_notification
  after insert on public.user_notifications for each row
  when (new.type in ('order_quote', 'order_charge', 'order_voucher', 'order_payment', 'order_progress',
                     'collector_pieces', 'collection_started', 'collection_delivery', 'collection_open', 'collection_payment',
                     'order_refund', 'collection_refund'))
  execute function private_api.email_user_notification();

do $do$
declare
  v_def text;
  v_new text;
begin
  v_def := pg_get_functiondef('private_api.notify_refund_to_customer(uuid,numeric,text,boolean)'::regprocedure);
  v_new := replace(v_def, '''order_payment''', '''order_refund''');
  if v_new = v_def then raise exception 'notify_refund_to_customer mudou'; end if;
  execute v_new;

  v_def := pg_get_functiondef('private_api.backup_content()'::regprocedure);
  v_new := replace(v_def, '''private_api.order_refunds'',',
    '''private_api.order_refunds'', ''private_api.collection_plans'', ''private_api.collection_charges'',');
  if v_new = v_def then raise exception 'backup_content mudou'; end if;
  execute v_new;

  -- Peça cancelada não conta como dívida, e frete não vira valor da peça.
  v_def := pg_get_functiondef('public.admin_set_collection_deliveries(uuid[],text,boolean,text)'::regprocedure);
  v_new := regexp_replace(v_def, 'where id = any \(p_ids\)\)\s+group by subscription_id',
    'where id = any (p_ids)) and status::text <> ''cancelled'' group by subscription_id');
  if v_new = v_def then raise exception 'admin_set_collection_deliveries mudou (1)'; end if;
  v_def := v_new;
  v_new := replace(replace(v_def, 's.user_id, s.collection_total, s.deliveries_total,',
      's.user_id, s.collection_total - s.collection_shipping as collection_total, s.deliveries_total,'),
    '/home-rank/conta/colecoes', '/minha-conta/colecoes');
  if v_new = v_def then raise exception 'admin_set_collection_deliveries mudou (2)'; end if;
  execute v_new;
end;
$do$;

-- --------------------------------------------------------------- permissões
revoke all on function private_api.collection_open_pieces(uuid), private_api.collection_due(uuid),
  private_api.refresh_collection_totals(uuid), private_api.drop_collection_pieces(uuid, uuid[]),
  private_api.collection_plan_view(uuid),
  private_api.register_collection_refund(uuid, text, text, numeric, text),
  private_api.register_order_refund(text, text, text, bigint, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.start_collection_payment(uuid, uuid, text, boolean),
  public.open_collection_payment(uuid, text, text, timestamptz), public.close_collection_payment(text, text),
  public.collection_plan_known(text), public.bind_collection_plan(text, text, text),
  public.settle_collection_charge(uuid, text, text, bigint, text, boolean),
  public.set_collection_plan_state(uuid, text), public.collection_plan_for(uuid, uuid),
  public.cancel_collection_plan(uuid, uuid),
  public.register_stripe_refund(text, text, text, bigint, text, text) from public, anon, authenticated;
grant execute on function public.start_collection_payment(uuid, uuid, text, boolean),
  public.open_collection_payment(uuid, text, text, timestamptz), public.close_collection_payment(text, text),
  public.collection_plan_known(text), public.bind_collection_plan(text, text, text),
  public.settle_collection_charge(uuid, text, text, bigint, text, boolean),
  public.set_collection_plan_state(uuid, text), public.collection_plan_for(uuid, uuid),
  public.cancel_collection_plan(uuid, uuid),
  public.register_stripe_refund(text, text, text, bigint, text, text) to service_role;
revoke all on function public.admin_start_collection(uuid, jsonb, numeric) from public, anon;
grant execute on function public.admin_start_collection(uuid, jsonb, numeric) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
