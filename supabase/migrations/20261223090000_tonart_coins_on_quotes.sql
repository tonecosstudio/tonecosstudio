-- TONART Coins nos orçamentos.
--
-- PREPARADA. Aplicar depois de 20261222230000.
--
-- Regras (recomendação aprovada para preparo em 22/12/2026):
-- * 1 Coin = R$ 1, até `coins_usage_cap_percent` do total do pedido.
-- * Na pré-venda a entrada é em dinheiro: Coins só abatem o restante.
-- * Sempre sobra valor em dinheiro para o pagamento final existir.
-- * Cashback entra com a peça entregue, só sobre o que foi pago em dinheiro,
--   e vence em 12 meses, como os demais bônus.
-- * Pedido arquivado devolve os Coins com a validade que tinham.
-- * `coins_quotes_enabled` começa em 'false': aplicar isto não muda nada para
--   o cliente até o dono ligar em Regras, no painel.
--
-- As funções de pagamento que já existem são ajustadas pelo texto que está no
-- banco (um trecho em cada), sem reescrever o resto. Se o trecho não estiver
-- lá, a migration inteira falha e nada é aplicado.
begin;

alter table public.quote_payments
  add column coin_entry_id uuid references public.tonecos_coin_entries(id) on delete restrict;
create index quote_payments_coin_entry_idx on public.quote_payments (coin_entry_id);
-- Um uso de Coins ativo por pedido.
create unique index quote_payments_coins_once_idx on public.quote_payments (quote_id)
  where payment_type = 'coins' and status = 'completed';

insert into public.system_settings (key, value) values ('coins_quotes_enabled', 'false')
on conflict (key) do nothing;

create function private_api.setting_number(p_key text)
returns numeric language sql stable security definer set search_path = ''
as $fn$
  select value::numeric from public.system_settings
   where key = p_key and value ~ '^[0-9]+([.][0-9]+)?$';
$fn$;

create function private_api.quote_coins_paid(p_quote_id uuid)
returns numeric language sql stable security definer set search_path = ''
as $fn$
  select coalesce(sum(amount), 0)::numeric(10,2) from public.quote_payments
   where quote_id = p_quote_id and payment_type = 'coins' and status = 'completed';
$fn$;

-- Leitura pública da chave que liga o recurso.
create policy tonart_system_settings_public_coins_quotes on public.system_settings
  for select to anon, authenticated using (key = 'coins_quotes_enabled');

-- ------------------------------------------------- devolução com validade
-- Vale para todo estorno de uso, inclusive o cancelamento da compra direta,
-- que até aqui devolvia Coins de bônus sem prazo.
create function private_api.stamp_coin_reversal_expiry()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
declare
  v_source public.tonecos_coin_entries%rowtype;
  v_need numeric(12,2);
  v_take numeric(12,2);
  v_lot record;
begin
  select * into v_source from public.tonecos_coin_entries where id = new.reverses_entry_id;
  if not found then return new; end if;
  v_need := -v_source.delta;
  for v_lot in
    select l.expires_at, l.remaining
      from private_api.tonecos_coin_lot_balances(v_source.user_id, v_source.created_at, v_source.id) l
     where l.expires_at is null or l.expires_at > v_source.created_at
     order by l.credited_at, l.credit_entry_id
  loop
    exit when v_need <= 0;
    v_take := least(v_lot.remaining, v_need);
    if v_take > 0 and v_lot.expires_at is not null then
      new.expires_at := least(coalesce(new.expires_at, v_lot.expires_at), v_lot.expires_at);
    end if;
    v_need := v_need - v_take;
  end loop;
  return new;
end;
$fn$;
create trigger stamp_coin_reversal_expiry before insert on public.tonecos_coin_entries
  for each row when (new.entry_type = 'purchase_reversal' and new.reverses_entry_id is not null and new.expires_at is null)
  execute function private_api.stamp_coin_reversal_expiry();

create function private_api.refund_quote_coins(p_quote_id uuid, p_reason text)
returns numeric language plpgsql security definer set search_path = ''
as $fn$
declare v_payment public.quote_payments%rowtype;
begin
  select * into v_payment from public.quote_payments
   where quote_id = p_quote_id and payment_type = 'coins' and status = 'completed'
     and coin_entry_id is not null for update;
  if not found then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_payment.user_id::text, 773042));
  insert into public.tonecos_coin_entries (user_id, entry_type, delta, reference_key, reverses_entry_id, reason, created_by)
  values (v_payment.user_id, 'purchase_reversal', v_payment.amount, gen_random_uuid(),
          v_payment.coin_entry_id, p_reason, (select auth.uid()));
  update public.quote_payments set status = 'refunded', updated_at = clock_timestamp() where id = v_payment.id;
  return v_payment.amount;
end;
$fn$;

create function private_api.refund_coins_on_archive()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  perform private_api.refund_quote_coins(new.id, 'Pedido ' || left(new.id::text, 8) || ' encerrado');
  return null;
end;
$fn$;
create trigger refund_coins_on_archive after update of status on public.quotes
  for each row when (new.status = 'archived' and old.status is distinct from 'archived'
                     and coalesce(new.payment_status::text, '') <> 'fully_paid')
  execute function private_api.refund_coins_on_archive();

-- ------------------------------------------------------------ usar e tirar
create or replace function private_api.apply_tonecos_coins_to_quote(p_quote_id uuid, p_amount integer)
returns jsonb language plpgsql security definer set search_path = ''
as $fn$
declare
  v_user uuid := (select auth.uid());
  v_quote public.quotes%rowtype;
  v_balance numeric(12,2);
  v_due numeric(10,2);
  v_used numeric(10,2);
  v_entry uuid;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not exists (select 1 from public.system_settings where key = 'coins_quotes_enabled' and value = 'true') then
    raise exception 'QUOTE_COINS_DISABLED' using errcode = '22023';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 100000 then
    raise exception 'QUOTE_COINS_AMOUNT_INVALID' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 773042));
  select * into v_quote from public.quotes where id = p_quote_id and user_id = v_user for update;
  if not found then
    raise exception 'QUOTE_COINS_NOT_ELIGIBLE' using errcode = '22023';
  end if;
  select t.balance into v_balance from private_api.tonecos_coin_wallet_totals(v_user, now()) t;
  v_used := private_api.quote_coins_paid(p_quote_id);
  if v_used > 0 then
    -- Reenvio do mesmo clique depois de uma queda de rede.
    if v_used <> p_amount then
      raise exception 'QUOTE_COINS_ALREADY_USED' using errcode = '23505';
    end if;
    return jsonb_build_object('quote_id', p_quote_id, 'spent', p_amount, 'balance', v_balance,
      'remaining_amount', v_quote.remaining_amount, 'idempotent', true);
  end if;
  if v_quote.status <> 'answered' or v_quote.commercial_offer_snapshot is not null
     or coalesce(v_quote.total_amount, 0) <= 0
     or coalesce(v_quote.payment_status::text, 'pending')
        <> (case when coalesce(v_quote.is_preorder, false) then 'deposit_paid' else 'pending' end) then
    raise exception 'QUOTE_COINS_NOT_ELIGIBLE' using errcode = '22023';
  end if;
  v_due := v_quote.total_amount
    - case when coalesce(v_quote.is_preorder, false) then v_quote.deposit_amount else 0 end;
  if p_amount > floor(v_quote.total_amount * private_api.setting_number('coins_usage_cap_percent') / 100)
     or p_amount >= v_due or private_api.setting_number('coins_usage_cap_percent') is null then
    raise exception 'QUOTE_COINS_OVER_LIMIT' using errcode = '22023';
  end if;
  if v_balance < p_amount then
    raise exception 'QUOTE_COINS_INSUFFICIENT' using errcode = '22023';
  end if;
  insert into public.tonecos_coin_entries (user_id, entry_type, delta, reference_key, reason, created_by)
  values (v_user, 'purchase_spend', -p_amount, gen_random_uuid(),
          'Coins usados no pedido ' || left(p_quote_id::text, 8), v_user) returning id into v_entry;
  insert into public.quote_payments (quote_id, user_id, payment_type, amount, status, payment_method,
    paid_at, recorded_by, coin_entry_id)
  values (p_quote_id, v_user, 'coins', p_amount, 'completed', 'tonecos_coins', clock_timestamp(), v_user, v_entry);
  perform private_api.reset_quote_charge(p_quote_id, v_due - p_amount);
  return jsonb_build_object('quote_id', p_quote_id, 'spent', p_amount, 'balance', v_balance - p_amount,
    'remaining_amount', v_due - p_amount, 'idempotent', false);
end;
$fn$;

-- O valor mudou: os dados de pagamento já enviados deixam de valer.
create function private_api.reset_quote_charge(p_quote_id uuid, p_remaining numeric)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  update public.payment_links set status = 'cancelled', updated_at = clock_timestamp()
   where quote_id = p_quote_id and status = 'sent';
  update public.quotes set remaining_amount = p_remaining, payment_link = null, pix_key = null,
    payment_instructions = null, payment_link_sent_at = null, payment_voucher_path = null,
    payment_voucher_type = null, payment_voucher_rejection_reason = null, updated_at = clock_timestamp()
   where id = p_quote_id;
end;
$fn$;

create function public.remove_tonecos_coins_from_quote(p_quote_id uuid)
returns numeric language plpgsql security definer set search_path = ''
as $fn$
declare
  v_quote public.quotes%rowtype;
  v_amount numeric;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended((select auth.uid())::text, 773042));
  select * into v_quote from public.quotes
   where id = p_quote_id and user_id = (select auth.uid()) for update;
  if not found or v_quote.status <> 'answered'
     or coalesce(v_quote.payment_status::text, 'pending') not in ('pending', 'deposit_paid') then
    raise exception 'QUOTE_COINS_NOT_ELIGIBLE' using errcode = '22023';
  end if;
  v_amount := private_api.refund_quote_coins(p_quote_id, 'Coins retirados do pedido ' || left(p_quote_id::text, 8));
  if v_amount > 0 then
    perform private_api.reset_quote_charge(p_quote_id, v_quote.remaining_amount + v_amount);
  end if;
  return v_amount;
end;
$fn$;

-- ---------------------------------------------------------------- cashback
create function public.admin_grant_order_cashback(p_quote_id uuid, p_percent numeric)
returns jsonb language plpgsql security definer set search_path = ''
as $fn$
declare
  v_quote public.quotes%rowtype;
  v_key uuid := md5('cashback:' || p_quote_id)::uuid;
  v_existing numeric;
  v_amount integer;
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found or v_quote.payment_status::text is distinct from 'fully_paid'
     or not exists (select 1 from public.order_progress where quote_id = p_quote_id and stage = 'delivered') then
    raise exception 'CASHBACK_ORDER_NOT_DELIVERED' using errcode = '22023';
  end if;
  if not exists (select 1 from public.system_settings
      where key in ('coins_cashback_base_percent', 'coins_cashback_collector_percent', 'coins_cashback_legend_percent')
        and private_api.setting_number(key) = p_percent) then
    raise exception 'CASHBACK_PERCENT_INVALID' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_quote.user_id::text, 773042));
  -- `reference_key` = pedido era a chave do crédito manual do painel antigo.
  select delta into v_existing from public.tonecos_coin_entries
   where user_id = v_quote.user_id
     and (reference_key = v_key or (reference_key = p_quote_id and entry_type = 'admin_credit')) limit 1;
  if found then
    return jsonb_build_object('credited', v_existing, 'repeated', true);
  end if;
  v_amount := round((v_quote.total_amount - coalesce(v_quote.commercial_shipping_amount_brl, 0)
    - private_api.quote_coins_paid(p_quote_id)) * p_percent / 100);
  if v_amount < 1 then
    raise exception 'CASHBACK_AMOUNT_INVALID' using errcode = '22023';
  end if;
  insert into public.tonecos_coin_entries (user_id, entry_type, delta, reference_key, reason, created_by, expires_at)
  values (v_quote.user_id, 'admin_credit', v_amount, v_key,
          'Cashback do pedido ' || left(p_quote_id::text, 8), (select auth.uid()),
          private_api.tonecos_coin_bonus_expires_at(now()));
  return jsonb_build_object('credited', v_amount, 'repeated', false);
end;
$fn$;

-- ------------------------------ ajuste pontual das funções de pagamento
create function pg_temp.patch(p_function regprocedure, p_from text, p_to text)
returns void language plpgsql as $fn$
declare
  v_old text := pg_get_functiondef(p_function);
  v_new text := regexp_replace(v_old, p_from, p_to);
begin
  if v_new = v_old then
    raise exception 'Trecho esperado não encontrado em %', p_function;
  end if;
  execute v_new;
end;
$fn$;
-- Restante = total - entrada - Coins usados.
select pg_temp.patch(f, 'v_quote\.total_amount\s*-\s*v_quote\.deposit_amount\s+THEN',
  'v_quote.total_amount - v_quote.deposit_amount - private_api.quote_coins_paid(v_quote.id) THEN')
  from unnest(array[
    'private_api.admin_send_payment_link(uuid,numeric,text,text,text,text)',
    'public.admin_release_preorder_final_payment(uuid)',
    'private_api.admin_register_preorder_manual_payment(uuid,text,numeric)']::regprocedure[]) f;
-- Compra direta: mesmo teto dos orçamentos (era 100%) e saldo sem Coins vencidos.
select pg_temp.patch('private_api.submit_tonart_extra_order_for_current_user(uuid,numeric,uuid,text,text)',
  'LEAST\(\s*v_coins_requested\s*,\s*v_balance\s*,\s*v_item_price_brl\s*\)',
  'LEAST(v_coins_requested, v_balance, floor(v_item_price_brl * COALESCE(private_api.setting_number(''coins_usage_cap_percent''), 0) / 100))');
select pg_temp.patch('private_api.submit_tonart_extra_order_for_current_user(uuid,numeric,uuid,text,text)',
  'SELECT\s+COALESCE\(sum\(entry\.delta\),\s*0\)::numeric\(12,2\)\s+INTO\s+v_balance\s+FROM\s+public\.tonecos_coin_entries\s+entry\s+WHERE\s+entry\.user_id\s*=\s*v_user_id;',
  'SELECT t.balance INTO v_balance FROM private_api.tonecos_coin_wallet_totals(v_user_id, now()) t;');

-- -------------------------------------------------------------- permissões
revoke all on function private_api.setting_number(text), private_api.quote_coins_paid(uuid),
  private_api.stamp_coin_reversal_expiry(), private_api.refund_quote_coins(uuid, text),
  private_api.refund_coins_on_archive(), private_api.reset_quote_charge(uuid, numeric)
  from public, anon, authenticated;
revoke all on function public.remove_tonecos_coins_from_quote(uuid),
  public.admin_grant_order_cashback(uuid, numeric) from public, anon;
grant execute on function public.remove_tonecos_coins_from_quote(uuid),
  public.admin_grant_order_cashback(uuid, numeric) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
