-- Coleções com calendário: a Tonart escolhe os modelos no catálogo e define
-- que personagem sai em cada mês.
--
-- PREPARADA, NÃO APLICADA. Aplicar depois de 20261222210000.
--
-- Não cria um sistema paralelo: usa `collections`, `subscriptions`,
-- `subscription_deliveries` e `cycles`, que já existem.
-- 1. collection_models é o calendário (mês, modelo, segredo). O painel grava
--    por admin_save_collection, que também mantém `catalog_model_slugs`, a
--    lista lida pelo checkout antigo.
-- 2. Modelo em segredo nunca sai do banco para o público antes do mês dele.
-- 3. A entrega aponta para o espaço do calendário, não para o modelo: se a
--    Tonart trocar o personagem antes da produção, todo assinante acompanha.
begin;

alter table public.collections
  add column sales_state text not null default 'draft'
    check (sales_state in ('draft', 'soon', 'open', 'closed')),
  add column launch_month date check (extract(day from launch_month) = 1),
  add column scale text check (length(scale) between 1 and 20),
  add column accent text not null default 'A' check (accent in ('S', 'A', 'B', 'C', 'D', 'E')),
  add column cutoff_day smallint not null default 10 check (cutoff_day between 1 and 28),
  add column subscriber_limit integer check (subscriber_limit > 0),
  -- {"3": 750, "6": 1350}. Vazio usa a tabela geral de planos.
  add column plan_prices jsonb check (plan_prices is null or jsonb_typeof(plan_prices) = 'object');
update public.collections set sales_state = 'open' where is_active and status = 'active';

create table public.collection_models (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  position smallint not null check (position between 1 and 12),
  model_slug text check (model_slug ~ '^[a-z0-9][a-z0-9-]{0,239}$'),
  label text check (length(label) between 1 and 120),
  release_month date check (extract(day from release_month) = 1),
  secret boolean not null default false,
  unique (collection_id, position) deferrable initially deferred,
  unique (collection_id, model_slug) deferrable initially deferred
);
create index collection_models_slug_idx on public.collection_models (model_slug);

create table public.collection_interest (
  user_id uuid not null references public.profiles(id) on delete cascade,
  collection_id uuid not null references public.collections(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, collection_id)
);
create index collection_interest_collection_idx on public.collection_interest (collection_id);

alter table public.collection_models enable row level security;
alter table public.collection_interest enable row level security;
revoke all on public.collection_models, public.collection_interest from public, anon, authenticated;
grant all on public.collection_models, public.collection_interest to service_role;

alter table public.collection_requests
  add column collection_id uuid references public.collections(id) on delete set null,
  drop constraint collection_requests_pieces_check,
  add constraint collection_requests_pieces_check check (pieces between 1 and 12);
create index collection_requests_collection_idx on public.collection_requests (collection_id);
alter table public.subscriptions
  add column collection_payment_mode text check (collection_payment_mode in ('monthly', 'full')),
  add column collection_total numeric(10,2) check (collection_total > 0);
alter table public.subscription_deliveries
  add column collection_model_id uuid references public.collection_models(id) on delete restrict,
  add column paid_at timestamptz;
create index subscription_deliveries_collection_model_idx on public.subscription_deliveries (collection_model_id);
alter table public.collector_pieces
  add column delivery_id uuid unique references public.subscription_deliveries(id) on delete set null;

-- ----------------------------------------------------------------- leitura
create function private_api.current_month()
returns date language sql stable set search_path = ''
as $fn$ select date_trunc('month', now() at time zone 'America/Sao_Paulo')::date; $fn$;

create function private_api.collection_item_json(p_item public.collection_models, p_full boolean)
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select jsonb_build_object('id', p_item.id, 'position', p_item.position,
      'month', to_char(p_item.release_month, 'YYYY-MM'), 'secret', p_item.secret)
    || case
      when p_full or not p_item.secret
           or p_item.release_month <= private_api.current_month() then
        jsonb_build_object('hiddenNow', false, 'modelSlug', p_item.model_slug,
          'label', p_item.label,
          'name', coalesce(p_item.label, m.name, initcap(replace(p_item.model_slug, '-', ' '))),
          'franchise', m.franchise_name, 'coverStorageKey', m.cover_storage_key)
      else jsonb_build_object('hiddenNow', true, 'modelSlug', null, 'label', null,
          'name', null, 'franchise', null, 'coverStorageKey', null)
    end
    from (select 1) one
    left join public.public_catalog_models m
      on m.slug = p_item.model_slug and m.telegram_preview is null;
$fn$;

create function private_api.collection_subscribers(p_collection uuid)
returns integer language sql stable security definer set search_path = ''
as $fn$
  select count(*)::integer from public.subscriptions
   where collection_id = p_collection and status::text in ('active', 'pending_payment');
$fn$;

create function private_api.collection_json(p_row public.collections, p_full boolean)
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select jsonb_build_object(
    'id', p_row.id, 'slug', p_row.slug, 'name', p_row.name, 'description', p_row.description,
    'state', p_row.sales_state, 'launchMonth', to_char(p_row.launch_month, 'YYYY-MM'),
    'scale', p_row.scale, 'accent', p_row.accent, 'cutoffDay', p_row.cutoff_day,
    'prices', p_row.plan_prices,
    'slotsLeft', case when p_row.subscriber_limit is null then null else
      greatest(0, p_row.subscriber_limit - private_api.collection_subscribers(p_row.id)) end,
    'items', coalesce((select jsonb_agg(private_api.collection_item_json(i, p_full) order by i.position)
                         from public.collection_models i where i.collection_id = p_row.id), '[]'::jsonb))
    || case when p_full then jsonb_build_object(
      'subscriberLimit', p_row.subscriber_limit,
      'subscribers', private_api.collection_subscribers(p_row.id),
      'interested', (select count(*) from public.collection_interest n where n.collection_id = p_row.id))
      else '{}'::jsonb end;
$fn$;

create function public.public_collections()
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select coalesce(jsonb_agg(private_api.collection_json(c, false)
           order by array_position(array['open', 'soon', 'closed'], c.sales_state),
                    c.display_order, c.launch_month nulls last, c.created_at), '[]'::jsonb)
    from public.collections c
   where c.sales_state <> 'draft' and c.is_active and c.status = 'active' and c.slug is not null;
$fn$;

create function public.admin_collections()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(private_api.collection_json(c, true)
                    order by c.display_order, c.created_at), '[]'::jsonb)
            from public.collections c where c.slug is not null);
end;
$fn$;

-- ----------------------------------------------------------------- escrita
create function private_api.month_cycle(p_month date)
returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  v_id uuid;
  v_end date := (p_month + interval '1 month - 1 day')::date;
begin
  select id into v_id from public.cycles
   where year = extract(year from p_month) and month = extract(month from p_month) and cycle_number = 1;
  if v_id is not null then return v_id; end if;
  insert into public.cycles (year, month, cycle_number, name, sales_start_date, sales_end_date,
    production_start_date, production_end_date, shipping_start_date, shipping_end_date, shipping_date)
  values (extract(year from p_month), extract(month from p_month), 1, to_char(p_month, 'MM/YYYY'),
    (p_month - interval '1 month')::date, p_month - 1, p_month, p_month + 19, p_month + 20, v_end, v_end)
  on conflict (year, month, cycle_number) do update set updated_at = now()
  returning id into v_id;
  return v_id;
end;
$fn$;

create function public.admin_save_collection(p_id uuid, p_data jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  v_id uuid := p_id;
  v_old_state text;
  v_state text := p_data->>'state';
  v_slug text := p_data->>'slug';
  v_items jsonb := p_data->'items';
  v_name text := btrim(p_data->>'name');
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if coalesce(length(v_name), 0) not between 1 and 80
     or coalesce(v_slug, '') !~ '^[a-z0-9][a-z0-9-]{0,63}$'
     or jsonb_typeof(v_items) is distinct from 'array'
     or jsonb_array_length(v_items) not between 1 and 12 then
    raise exception 'COLLECTION_INVALID' using errcode = '22023';
  end if;
  if exists (select 1 from public.collections where slug = v_slug and id is distinct from v_id) then
    raise exception 'COLLECTION_NAME_TAKEN' using errcode = '23505';
  end if;
  if exists (
    select 1 from jsonb_each(case when jsonb_typeof(p_data->'prices') = 'object' then p_data->'prices' else '{}'::jsonb end) p
     where p.key !~ '^([1-9]|1[0-2])$' or jsonb_typeof(p.value) <> 'number' or (p.value #>> '{}')::numeric <= 0) then
    raise exception 'COLLECTION_PRICE_INVALID' using errcode = '22023';
  end if;
  if v_id is null then
    insert into public.collections (name, slug, is_active, status) values (v_name, v_slug, false, 'draft')
      returning id into v_id;
    v_old_state := 'draft';
  else
    select sales_state into v_old_state from public.collections where id = v_id for update;
    if not found then
      raise exception 'COLLECTION_NOT_FOUND' using errcode = 'P0002';
    end if;
    if v_state = 'draft' and private_api.collection_subscribers(v_id) > 0 then
      raise exception 'COLLECTION_HAS_SUBSCRIBERS' using errcode = '22023';
    end if;
  end if;

  create temp table new_items on commit drop as
    select (e.item->>'id')::uuid as id, e.n::smallint as position,
           nullif(e.item->>'modelSlug', '') as model_slug, nullif(btrim(e.item->>'label'), '') as label,
           to_date(e.item->>'month' || '-01', 'YYYY-MM-DD') as release_month,
           coalesce((e.item->>'secret')::boolean, false) as secret
      from jsonb_array_elements(v_items) with ordinality as e(item, n);
  -- O que já tem assinante esperando não some; o que entrou em produção não troca.
  if exists (
    select 1 from public.collection_models m
      join public.subscription_deliveries d on d.collection_model_id = m.id
      left join pg_temp.new_items n on n.id = m.id
     where m.collection_id = v_id and (n.id is null
        or (d.status::text in ('in_production', 'shipped', 'delivered')
            and n.model_slug is distinct from m.model_slug))) then
    raise exception 'COLLECTION_ITEM_IN_USE' using errcode = '22023';
  end if;
  -- Personagem que mudou de mês leva junto quem ia recebê-lo naquele mês.
  update public.subscription_deliveries d
     set cycle_id = private_api.month_cycle(n.release_month),
         delivery_date = n.release_month, updated_at = now()
    from public.collection_models m
    join pg_temp.new_items n on n.id = m.id
   where d.collection_model_id = m.id and m.collection_id = v_id and d.status::text = 'scheduled'
     and n.release_month is not null and m.release_month is distinct from n.release_month
     and d.delivery_date = m.release_month;
  delete from public.collection_models
   where collection_id = v_id and id not in (select id from pg_temp.new_items where id is not null);
  update public.collection_models m
     set position = n.position, model_slug = n.model_slug, label = n.label,
         release_month = n.release_month, secret = n.secret
    from pg_temp.new_items n where n.id = m.id and m.collection_id = v_id;
  insert into public.collection_models (collection_id, position, model_slug, label, release_month, secret)
    select v_id, position, model_slug, label, release_month, secret
      from pg_temp.new_items n
     where n.id is null or not exists (select 1 from public.collection_models m where m.id = n.id and m.collection_id = v_id);
  drop table pg_temp.new_items;

  update public.collections set
    name = v_name, slug = v_slug, description = nullif(btrim(p_data->>'description'), ''),
    sales_state = v_state, is_active = v_state <> 'draft',
    status = (case when v_state = 'draft' then 'draft' else 'active' end)::public.collection_status,
    launch_month = to_date(p_data->>'launchMonth' || '-01', 'YYYY-MM-DD'),
    scale = nullif(btrim(p_data->>'scale'), ''), accent = p_data->>'accent',
    cutoff_day = (p_data->>'cutoffDay')::smallint,
    subscriber_limit = (p_data->>'subscriberLimit')::integer,
    plan_prices = case when jsonb_typeof(p_data->'prices') = 'object' and p_data->'prices' <> '{}'::jsonb
                       then p_data->'prices' end,
    total_characters = jsonb_array_length(v_items),
    -- Lista do checkout antigo: sem os segredos, porque a tabela é pública.
    catalog_model_slugs = coalesce((select array_agg(model_slug order by position)
      from public.collection_models where collection_id = v_id and model_slug is not null and not secret), '{}'),
    updated_at = now()
  where id = v_id;

  if v_state = 'open' and v_old_state is distinct from 'open' then
    insert into public.user_notifications (user_id, type, title, message, action_url)
    select user_id, 'collection_open', 'A coleção ' || v_name || ' abriu',
           'Você pediu para ser avisado. Veja o calendário e garanta a sua.', '/home-rank/colecoes/' || v_slug
      from public.collection_interest where collection_id = v_id;
  end if;
  return v_id;
end;
$fn$;

create function public.admin_delete_collection(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if exists (select 1 from public.subscriptions where collection_id = p_id) then
    raise exception 'COLLECTION_HAS_SUBSCRIBERS' using errcode = '22023';
  end if;
  delete from public.collections where id = p_id and sales_state = 'draft';
  if not found then
    raise exception 'COLLECTION_NOT_DRAFT' using errcode = '22023';
  end if;
end;
$fn$;

-- ----------------------------------------------------------------- cliente
create function public.toggle_collection_interest(p_collection_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path = ''
as $fn$
declare v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'tonecos_login_required' using errcode = '42501';
  end if;
  if not p_on then
    delete from public.collection_interest where user_id = v_user and collection_id = p_collection_id;
    return;
  end if;
  insert into public.collection_interest (user_id, collection_id)
  select v_user, id from public.collections
   where id = p_collection_id and sales_state <> 'draft' and is_active
  on conflict do nothing;
end;
$fn$;

create function public.request_collection(
  p_collection_id uuid, p_pieces integer, p_payment_mode text, p_shown_total numeric
) returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  v_user uuid := (select auth.uid());
  v_row public.collections%rowtype;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'tonecos_login_required' using errcode = '42501';
  end if;
  select * into v_row from public.collections where id = p_collection_id for share;
  if not found or v_row.sales_state <> 'open' then
    raise exception 'COLLECTION_CLOSED' using errcode = '22023';
  end if;
  if p_pieces not between 1 and (select count(*) from public.collection_models where collection_id = p_collection_id) then
    raise exception 'COLLECTION_PIECES_INVALID' using errcode = '22023';
  end if;
  if v_row.subscriber_limit <= private_api.collection_subscribers(p_collection_id) then
    raise exception 'COLLECTION_FULL' using errcode = '22023';
  end if;
  insert into public.collection_requests (user_id, collection_id, collection_name, pieces, payment_mode, shown_total)
  values (v_user, p_collection_id, v_row.name, p_pieces, p_payment_mode, p_shown_total)
  on conflict (user_id, collection_name) where status = 'new' do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'COLLECTION_REQUEST_EXISTS' using errcode = '23505';
  end if;
  return v_id;
end;
$fn$;

create or replace function private_api.collection_request_json(p_request public.collection_requests)
returns jsonb language sql immutable set search_path = ''
as $fn$
  select jsonb_build_object(
    'id', p_request.id, 'collectionId', p_request.collection_id, 'collectionName', p_request.collection_name,
    'pieces', p_request.pieces, 'paymentMode', p_request.payment_mode,
    'shownTotal', p_request.shown_total, 'status', p_request.status,
    'createdAt', p_request.created_at);
$fn$;

create function public.get_my_collections()
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select jsonb_build_object(
    'interests', coalesce((select jsonb_agg(collection_id) from public.collection_interest
                            where user_id = (select auth.uid())), '[]'::jsonb),
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'collectionId', c.id, 'slug', c.slug, 'name', c.name, 'accent', c.accent,
        'mode', s.collection_payment_mode, 'total', s.collection_total,
        'deliveries', (select jsonb_agg(jsonb_build_object(
              'id', d.id, 'number', d.delivery_number, 'month', to_char(d.delivery_date, 'YYYY-MM'),
              'status', d.status, 'trackingCode', d.tracking_code, 'paid', d.paid_at is not null,
              'item', private_api.collection_item_json(i, d.status::text = 'delivered'))
              order by d.delivery_number)
            from public.subscription_deliveries d
            join public.collection_models i on i.id = d.collection_model_id
           where d.subscription_id = s.id and d.status::text <> 'cancelled')) order by s.created_at desc)
        from public.subscriptions s join public.collections c on c.id = s.collection_id
       where s.user_id = (select auth.uid()) and s.collection_payment_mode is not null), '[]'::jsonb));
$fn$;

-- ----------------------------------------------- assinatura e mês a mês
create function public.admin_start_collection(p_request_id uuid, p_schedule jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $fn$
declare
  v_request public.collection_requests%rowtype;
  v_collection public.collections%rowtype;
  v_plan uuid;
  v_type text;
  v_expected integer;
  v_id uuid;
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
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
  insert into public.subscriptions (user_id, plan_id, plan_type, collection_id, status, payment_status,
    payment_method, deliveries_total, started_at, collection_payment_mode, collection_total)
  values (v_request.user_id, v_plan, v_type, v_collection.id, 'active', 'pending', 'pix',
    v_request.pieces, now(), v_request.payment_mode, v_request.shown_total) returning id into v_id;
  insert into public.subscription_deliveries (subscription_id, cycle_id, collection_id, collection_model_id,
    status, delivery_date, delivery_number, delivery_order)
  select v_id, private_api.month_cycle(s.month), v_collection.id, s.item_id, 'scheduled', s.month, s.n, s.n
    from (select (e.item->>'itemId')::uuid as item_id,
                 to_date(e.item->>'month' || '-01', 'YYYY-MM-DD') as month,
                 row_number() over (order by e.item->>'month')::integer as n
            from jsonb_array_elements(p_schedule) e(item)) s;
  update public.collection_requests set status = 'answered', answered_at = now() where id = p_request_id;
  insert into public.user_notifications (user_id, type, title, message, action_url)
  values (v_request.user_id, 'collection_started', 'Sua coleção ' || v_collection.name || ' começou',
          'O mês de cada peça já está na sua conta.', '/home-rank/conta/colecoes');
  return v_id;
end;
$fn$;

create function public.admin_collection_deliveries(p_from date, p_to date)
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

create function public.admin_set_collection_deliveries(
  p_ids uuid[], p_status text default null, p_paid boolean default null, p_tracking_code text default null
) returns integer language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
  v_row record;
  v_done integer := 0;
  v_bonus integer;
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 500
     or (p_status is not null and p_status not in ('scheduled', 'in_production', 'shipped', 'delivered'))
     or (p_tracking_code is not null and upper(btrim(p_tracking_code)) !~ '^[A-Z0-9][A-Z0-9 -]{5,31}$') then
    raise exception 'COLLECTION_DELIVERY_INVALID' using errcode = '22023';
  end if;
  -- Pagou de uma vez: a confirmação vale para todas as peças da assinatura.
  if p_paid is not null then
    update public.subscription_deliveries d
       set paid_at = case when p_paid then coalesce(d.paid_at, now()) end, updated_at = now()
     where d.id = any (p_ids) or d.subscription_id in (
       select s.id from public.subscriptions s join public.subscription_deliveries x on x.subscription_id = s.id
        where x.id = any (p_ids) and s.collection_payment_mode = 'full');
    update public.subscriptions s set
      payment_status = (case when open.n = 0 then 'paid' else 'pending' end)::public.payment_status,
      total_paid = round(s.collection_total * open.paid / s.deliveries_total, 2), updated_at = now()
      from (select subscription_id, count(*) filter (where paid_at is null) n, count(paid_at) paid
              from public.subscription_deliveries
             where subscription_id in (select subscription_id from public.subscription_deliveries where id = any (p_ids))
             group by subscription_id) open
     where open.subscription_id = s.id;
  end if;
  if p_status is null and p_tracking_code is null then
    return cardinality(p_ids);
  end if;
  select greatest(0, value::numeric)::integer into v_bonus from public.system_settings
   where key = 'coins_plan_bonus_per_piece' and value ~ '^[0-9]+([.][0-9]+)?$';

  for v_row in
    select d.id, d.status::text as status, d.paid_at, d.subscription_id, d.delivery_number,
           s.user_id, s.collection_total, s.deliveries_total,
           i.model_slug, coalesce(i.label, m.name, initcap(replace(i.model_slug, '-', ' '))) as title,
           c.name as collection_name
      from public.subscription_deliveries d
      join public.subscriptions s on s.id = d.subscription_id
      join public.collection_models i on i.id = d.collection_model_id
      join public.collections c on c.id = i.collection_id
      left join public.public_catalog_models m on m.slug = i.model_slug
     where d.id = any (p_ids) order by d.id for update of d
  loop
    if coalesce(p_status, v_row.status) <> 'scheduled' and v_row.title is null then
      raise exception 'COLLECTION_ITEM_UNDEFINED' using errcode = '22023';
    end if;
    if p_status in ('shipped', 'delivered') and v_row.paid_at is null then
      raise exception 'COLLECTION_DELIVERY_UNPAID' using errcode = '22023';
    end if;
    update public.subscription_deliveries set
      status = coalesce(p_status, v_row.status)::public.purchase_status,
      catalog_model_slug = case when coalesce(p_status, v_row.status) = 'scheduled' then null else v_row.model_slug end,
      tracking_code = coalesce(upper(btrim(p_tracking_code)), tracking_code),
      shipping_date = case when p_status = 'shipped' then coalesce(shipping_date, current_date) else shipping_date end,
      delivered_date = case when p_status = 'delivered' then coalesce(delivered_date, current_date)
                            when p_status is null then delivered_date end,
      updated_at = now()
    where id = v_row.id;
    v_done := v_done + 1;
    continue when p_status is null or p_status = v_row.status;

    if p_status = 'delivered' then
      insert into public.collector_pieces
        (user_id, title, catalog_model_slug, price_brl, received_on, origin, created_by, delivery_id)
      values (v_row.user_id, left(v_row.title, 160), v_row.model_slug,
              round(v_row.collection_total / v_row.deliveries_total, 2), current_date, 'collection', v_admin, v_row.id)
      on conflict (delivery_id) do nothing;
      if v_bonus > 0 then
        insert into public.tonecos_coin_entries (user_id, entry_type, delta, reference_key, reason, created_by, expires_at)
        values (v_row.user_id, 'shipment_bonus', v_bonus, v_row.id,
                left('Bônus da coleção ' || v_row.collection_name || ', peça ' || v_row.delivery_number, 500), v_admin,
                private_api.tonecos_coin_bonus_expires_at(now()))
        on conflict (user_id, reference_key) do nothing;
      end if;
    elsif v_row.status = 'delivered' then
      delete from public.collector_pieces where delivery_id = v_row.id;
    end if;
    update public.subscriptions s set
      deliveries_completed = q.n, completed_at = case when q.n = s.deliveries_total then now() end, updated_at = now()
      from (select count(*)::integer n from public.subscription_deliveries
             where subscription_id = v_row.subscription_id and status::text = 'delivered') q
     where s.id = v_row.subscription_id;
    if p_status <> 'scheduled' then
      insert into public.user_notifications (user_id, type, title, message, action_url)
      values (v_row.user_id, 'collection_delivery',
        v_row.title || case p_status when 'in_production' then ' entrou em produção'
                                     when 'shipped' then ' está a caminho' else ' chegou' end,
        'Coleção ' || v_row.collection_name || ', peça ' || v_row.delivery_number || ' de ' || v_row.deliveries_total || '.',
        '/home-rank/conta/colecoes');
    end if;
  end loop;
  if v_done <> cardinality(p_ids) then
    raise exception 'COLLECTION_DELIVERY_NOT_FOUND' using errcode = 'P0002';
  end if;
  return v_done;
end;
$fn$;

-- Akatsuki já está à venda no site: entra com 12 espaços para a Tonart preencher.
do $do$
declare v_id uuid;
begin
  select id into v_id from public.collections where slug = 'akatsuki';
  if v_id is null then
    insert into public.collections (name, slug, is_active, status, sales_state, scale, total_characters)
    values ('Akatsuki', 'akatsuki', true, 'active', 'open', '1/10', 12) returning id into v_id;
  else
    update public.collections set scale = coalesce(scale, '1/10') where id = v_id;
  end if;
  insert into public.collection_models (collection_id, position, model_slug)
  select v_id, n, c.catalog_model_slugs[n]
    from public.collections c cross join generate_series(1, 12) n where c.id = v_id;
end;
$do$;

-- ----------------------------------------------------------------- permissões
revoke all on function private_api.current_month(),
  private_api.collection_item_json(public.collection_models, boolean),
  private_api.collection_subscribers(uuid),
  private_api.collection_json(public.collections, boolean),
  private_api.month_cycle(date) from public, anon, authenticated;
revoke all on function public.public_collections(), public.admin_collections(),
  public.admin_save_collection(uuid, jsonb), public.admin_delete_collection(uuid),
  public.toggle_collection_interest(uuid, boolean),
  public.request_collection(uuid, integer, text, numeric), public.get_my_collections(),
  public.admin_start_collection(uuid, jsonb), public.admin_collection_deliveries(date, date),
  public.admin_set_collection_deliveries(uuid[], text, boolean, text) from public, anon;
grant execute on function public.admin_collections(),
  public.admin_save_collection(uuid, jsonb), public.admin_delete_collection(uuid),
  public.toggle_collection_interest(uuid, boolean),
  public.request_collection(uuid, integer, text, numeric), public.get_my_collections(),
  public.admin_start_collection(uuid, jsonb), public.admin_collection_deliveries(date, date),
  public.admin_set_collection_deliveries(uuid[], text, boolean, text) to authenticated, service_role;
grant execute on function public.public_collections() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
