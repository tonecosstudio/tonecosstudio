-- Vendas antigas: clientes e pedidos de antes do site, separados dos pedidos
-- da loja. Não entram em pagamento, Coins, rank nem estante.
--
-- Só o admin lê e altera, sempre pelas funções abaixo. Os dados chegam por um
-- arquivo escolhido no painel; nenhum dado de cliente fica no repositório.
begin;

create table public.past_customers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 120),
  instagram text check (length(instagram) between 1 and 60),
  city text check (length(city) between 1 and 80),
  has_problem boolean not null default false,
  note text check (length(note) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
create index past_customers_updated_by_idx on public.past_customers (updated_by);

create table public.past_orders (
  number integer primary key check (number > 0),
  customer_id uuid not null references public.past_customers(id) on delete cascade,
  piece text not null check (length(piece) between 1 and 300),
  scale text check (length(scale) between 1 and 40),
  pieces integer not null default 1 check (pieces between 1 and 500),
  -- Vazio quando o valor não foi encontrado, para não somar como zero.
  amount numeric(10, 2) check (amount > 0),
  ordered_on date,
  status text not null check (status in (
    'awaiting_payment', 'confirmed', 'paid', 'production', 'shipped', 'delivered', 'cancelled')),
  note text check (length(note) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
create index past_orders_customer_id_idx on public.past_orders (customer_id);
create index past_orders_updated_by_idx on public.past_orders (updated_by);

alter table public.past_customers enable row level security;
alter table public.past_orders enable row level security;
revoke all on public.past_customers, public.past_orders from public, anon, authenticated;
grant all on public.past_customers, public.past_orders to service_role;

create function public.admin_past_sales()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'customers', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'instagram', c.instagram, 'city', c.city,
        'problem', c.has_problem, 'note', c.note) order by c.name), '[]'::jsonb)
      from public.past_customers c),
    'orders', (select coalesce(jsonb_agg(jsonb_build_object(
        'number', o.number, 'customerId', o.customer_id, 'piece', o.piece, 'scale', o.scale,
        'pieces', o.pieces, 'amount', o.amount, 'orderedOn', o.ordered_on,
        'status', o.status, 'note', o.note) order by o.number desc), '[]'::jsonb)
      from public.past_orders o));
end;
$fn$;

-- Só acrescenta. Repetir o arquivo não duplica nem desfaz o que a equipe já mudou.
create function public.admin_import_past_sales(p_customers jsonb, p_orders jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
  v_customers integer;
  v_orders integer;
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_customers) is distinct from 'array' or jsonb_typeof(p_orders) is distinct from 'array'
     or jsonb_array_length(p_customers) > 5000 or jsonb_array_length(p_orders) > 5000 then
    raise exception 'PAST_SALES_FILE_INVALID' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_orders) as o(customer text)
     where not exists (select 1 from jsonb_to_recordset(p_customers) as c(name text) where c.name = o.customer)
       and not exists (select 1 from public.past_customers x where x.name = o.customer)) then
    raise exception 'PAST_SALES_CUSTOMER_MISSING' using errcode = '22023';
  end if;

  insert into public.past_customers (name, instagram, city, has_problem, note, updated_by)
  select c.name, c.instagram, c.city, coalesce(c.problem, false), c.note, v_admin
    from jsonb_to_recordset(p_customers) as c(
      name text, instagram text, city text, problem boolean, note text)
  on conflict (name) do nothing;
  get diagnostics v_customers = row_count;

  insert into public.past_orders (
    number, customer_id, piece, scale, pieces, amount, ordered_on, status, note, updated_by)
  select o.number, c.id, o.piece, o.scale, coalesce(o.pieces, 1), o.amount, o."orderedOn", o.status, o.note, v_admin
    from jsonb_to_recordset(p_orders) as o(
      number integer, customer text, piece text, scale text, pieces integer,
      amount numeric, "orderedOn" date, status text, note text)
    join public.past_customers c on c.name = o.customer
  on conflict (number) do nothing;
  get diagnostics v_orders = row_count;

  return jsonb_build_object('customers', v_customers, 'orders', v_orders);
end;
$fn$;

create function public.admin_set_past_order(p_number integer, p_status text, p_note text)
returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  update public.past_orders
     set status = p_status, note = nullif(btrim(p_note), ''), updated_at = now(), updated_by = v_admin
   where number = p_number;
  if not found then
    raise exception 'PAST_ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$fn$;

create function public.admin_set_past_customer(p_id uuid, p_problem boolean, p_note text)
returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  update public.past_customers
     set has_problem = p_problem, note = nullif(btrim(p_note), ''), updated_at = now(), updated_by = v_admin
   where id = p_id;
  if not found then
    raise exception 'PAST_CUSTOMER_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$fn$;

revoke all on function public.admin_past_sales(), public.admin_import_past_sales(jsonb, jsonb),
  public.admin_set_past_order(integer, text, text), public.admin_set_past_customer(uuid, boolean, text)
  from public, anon;
grant execute on function public.admin_past_sales(), public.admin_import_past_sales(jsonb, jsonb),
  public.admin_set_past_order(integer, text, text), public.admin_set_past_customer(uuid, boolean, text)
  to authenticated;

-- A cópia de segurança passa a levar as vendas antigas.
create or replace function public.admin_backup()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  v_table text;
  v_rows jsonb;
  v_tables jsonb := '{}'::jsonb;
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  foreach v_table in array array[
    'public.profiles', 'public.quotes', 'public.quote_events', 'public.order_progress',
    'public.payment_files', 'public.customer_notes', 'public.tonart_quote_requests',
    'public.collector_pieces', 'public.piece_claims', 'public.piece_claim_items',
    'public.tonecos_coin_entries', 'public.collection_interest', 'public.collection_requests',
    'public.collection_models', 'public.public_catalog_overrides', 'public.public_catalog_hidden',
    'public.public_catalog_featured', 'private_api.online_payments', 'private_api.tonart_legal_acceptances', 'public.collections',
    'public.system_settings', 'public.subscription_plans', 'public.subscriptions',
    'public.subscription_deliveries', 'public.tonart_commercial_offers',
    'public.manual_payments', 'public.quote_payments', 'public.bonus_pieces',
    'public.past_customers', 'public.past_orders'
  ] loop
    if to_regclass(v_table) is not null then
      execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from %s t',
                     to_regclass(v_table)) into v_rows;
      v_tables := v_tables || jsonb_build_object(split_part(v_table, '.', 2), v_rows);
    end if;
  end loop;
  return jsonb_build_object('generated_at', now(), 'tables', v_tables);
end;
$fn$;

notify pgrst, 'reload schema';
commit;
