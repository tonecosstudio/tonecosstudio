-- Painel do admin: etapa de produção dos pedidos e gestão do catálogo.
--
-- PREPARADA, NÃO APLICADA. Aplicar depois de
-- 20261222180000_tonart_collector_pieces_and_requests.sql.
--
-- 1. order_progress guarda a etapa e o rastreio de cada pedido. Até aqui não
--    existia tabela para isso, e o acompanhamento do cliente ficava sem dado.
--    Marcar como entregue põe as peças na estante do cliente.
-- 2. O admin passa a ocultar, renomear e destacar modelos do catálogo. Das
--    RPCs públicas, só public_catalog_recent muda, para trazer os destaques
--    antes dos recentes. Modelo oculto sai da tabela pública e fica
--    guardado inteiro para voltar. Os gatilhos fazem oculto e nome corrigido
--    resistirem às próximas cargas.
begin;

-- ---------------------------------------------------------------- pedidos
create table public.order_progress (
  quote_id uuid primary key references public.quotes(id) on delete cascade,
  stage text not null check (stage in (
    'payment_confirmed', 'model_preparation', 'printing', 'post_processing',
    'painting', 'quality_check', 'packaging', 'ready_to_ship', 'shipped', 'delivered')),
  tracking_code text check (tracking_code is null or tracking_code ~ '^[A-Z0-9][A-Z0-9 -]{5,31}$'),
  tracking_carrier text check (tracking_carrier is null or length(tracking_carrier) between 2 and 60),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
create index order_progress_updated_by_idx on public.order_progress (updated_by);
alter table public.order_progress enable row level security;
revoke all on public.order_progress from public, anon, authenticated;
grant all on public.order_progress to service_role;

alter table public.collector_pieces
  add column quote_id uuid references public.quotes(id) on delete set null;
create index collector_pieces_quote_idx on public.collector_pieces (quote_id);

create function public.admin_set_order_progress(
  p_quote_id uuid, p_stage text, p_tracking_code text default null, p_tracking_carrier text default null
) returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
  v_quote public.quotes%rowtype;
  v_previous text;
  v_units integer;
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  select * into v_quote from public.quotes where id = p_quote_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_quote.status <> 'answered'
     or coalesce(v_quote.payment_status, '') not in ('deposit_paid', 'under_review', 'fully_paid') then
    raise exception 'ORDER_NOT_PAID' using errcode = '22023';
  end if;
  if p_stage in ('shipped', 'delivered') and v_quote.payment_status <> 'fully_paid' then
    raise exception 'ORDER_BALANCE_OPEN' using errcode = '22023';
  end if;
  select stage into v_previous from public.order_progress where quote_id = p_quote_id;
  insert into public.order_progress as o
    (quote_id, stage, tracking_code, tracking_carrier, updated_at, updated_by)
  values (p_quote_id, p_stage, nullif(upper(btrim(coalesce(p_tracking_code, ''))), ''),
          nullif(btrim(coalesce(p_tracking_carrier, '')), ''), now(), v_admin)
  on conflict (quote_id) do update set
    stage = excluded.stage,
    tracking_code = coalesce(excluded.tracking_code, o.tracking_code),
    tracking_carrier = coalesce(excluded.tracking_carrier, o.tracking_carrier),
    updated_at = excluded.updated_at, updated_by = excluded.updated_by;

  if p_stage = 'delivered' and v_previous is distinct from 'delivered' then
    select sum((e.item->>'quantity')::integer) into v_units
      from jsonb_array_elements(v_quote.requested_catalog_models) as e(item);
    insert into public.collector_pieces
      (user_id, title, catalog_model_slug, price_brl, received_on, origin, created_by, quote_id)
    select v_quote.user_id, left(coalesce(m.name, replace(e.item->>'slug', '-', ' ')), 160),
           e.item->>'slug', nullif(round(v_quote.total_amount / v_units, 2), 0),
           current_date, 'order', v_admin, p_quote_id
      from jsonb_array_elements(v_quote.requested_catalog_models) as e(item)
      left join public.public_catalog_models m on m.slug = e.item->>'slug'
      cross join lateral generate_series(1, (e.item->>'quantity')::integer);
  elsif v_previous = 'delivered' and p_stage <> 'delivered' then
    delete from public.collector_pieces where quote_id = p_quote_id;
  end if;

  if v_previous is distinct from p_stage and p_stage in ('painting', 'shipped', 'delivered') then
    insert into public.user_notifications (user_id, type, title, message, action_url)
    values (v_quote.user_id, 'order_progress',
      case p_stage when 'painting' then 'Sua peça está na pintura'
                   when 'shipped' then 'Sua peça está a caminho'
                   else 'Sua peça foi entregue' end,
      case p_stage when 'delivered' then 'Ela já está na sua estante e conta no seu rank.'
                   else 'Acompanhe cada etapa na sua conta.' end,
      '/home-rank/conta/pedidos/' || p_quote_id);
  end if;
end;
$fn$;

create function private_api.order_progress_json(p_row public.order_progress)
returns jsonb language sql immutable set search_path = ''
as $fn$
  select jsonb_build_object('quoteId', p_row.quote_id, 'stage', p_row.stage,
    'trackingCode', p_row.tracking_code, 'trackingCarrier', p_row.tracking_carrier,
    'updatedAt', p_row.updated_at);
$fn$;

create function public.get_my_order_progress()
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select coalesce(jsonb_agg(private_api.order_progress_json(o)), '[]'::jsonb)
    from public.order_progress o
    join public.quotes q on q.id = o.quote_id
   where q.user_id = (select auth.uid());
$fn$;

create function public.admin_order_progress()
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(private_api.order_progress_json(o)), '[]'::jsonb)
            from public.order_progress o);
end;
$fn$;

-- ---------------------------------------------------------------- catálogo
create table public.public_catalog_hidden (
  model_id text primary key,
  slug text not null unique,
  name text not null,
  snapshot jsonb not null,
  images jsonb not null,
  hidden_at timestamptz not null default now(),
  hidden_by uuid references public.profiles(id) on delete set null
);
create index public_catalog_hidden_by_idx on public.public_catalog_hidden (hidden_by);
create table public.public_catalog_overrides (
  model_id text primary key,
  name text not null check (length(name) between 1 and 160),
  original_name text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
create index public_catalog_overrides_by_idx on public.public_catalog_overrides (updated_by);
create table public.public_catalog_featured (
  model_id text primary key references public.public_catalog_models(id) on delete cascade,
  position smallint not null
);
alter table public.public_catalog_hidden enable row level security;
alter table public.public_catalog_overrides enable row level security;
alter table public.public_catalog_featured enable row level security;
revoke all on public.public_catalog_hidden, public.public_catalog_overrides,
  public.public_catalog_featured from public, anon, authenticated;
grant all on public.public_catalog_hidden, public.public_catalog_overrides,
  public.public_catalog_featured to service_role;

-- A carga refaz upsert de tudo: oculto continua oculto (com dados novos) e
-- nome corrigido continua corrigido.
create function private_api.public_catalog_model_guard()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
declare
  v_name text;
  v_search text;
begin
  if tg_op = 'INSERT' then
    update public.public_catalog_hidden set snapshot = to_jsonb(new) where model_id = new.id;
    if found then return null; end if;
  end if;
  select name into v_name from public.public_catalog_overrides where model_id = new.id;
  if found then
    new.name := v_name;
    v_search := public.public_catalog_normalize(v_name);
    if position(v_search in new.search_normalized) = 0 then
      new.search_normalized := v_search || ' ' || new.search_normalized;
    end if;
  end if;
  return new;
end;
$fn$;
create trigger public_catalog_model_guard before insert or update
  on public.public_catalog_models for each row
  execute function private_api.public_catalog_model_guard();

create function private_api.public_catalog_image_guard()
returns trigger language plpgsql security definer set search_path = ''
as $fn$
begin
  if exists (select 1 from public.public_catalog_hidden where model_id = new.model_id) then
    return null;
  end if;
  return new;
end;
$fn$;
create trigger public_catalog_image_guard before insert
  on public.public_catalog_images for each row
  execute function private_api.public_catalog_image_guard();

create function private_api.public_catalog_shift_counts(p_model public.public_catalog_models, p_delta integer)
returns void language plpgsql security definer set search_path = ''
as $fn$
begin
  if p_model.telegram_preview is not null then return; end if;
  update public.public_catalog_categories
     set model_count = greatest(0, model_count + p_delta) where slug = p_model.category_slug;
  update public.public_catalog_franchises
     set model_count = greatest(0, model_count + p_delta)
   where category_slug = p_model.category_slug and slug = p_model.franchise_slug;
  update public.public_catalog_folders
     set model_count = greatest(0, model_count + p_delta)
   where category_slug = p_model.category_slug and franchise_slug = p_model.franchise_slug
     and (p_model.folder_path = path or starts_with(p_model.folder_path, path || '/'));
end;
$fn$;

create function public.admin_set_catalog_visibility(p_slug text, p_visible boolean)
returns void language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
  v_model public.public_catalog_models%rowtype;
  v_hidden public.public_catalog_hidden%rowtype;
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_visible then
    delete from public.public_catalog_hidden where slug = p_slug returning * into v_hidden;
    if not found then
      raise exception 'CATALOG_MODEL_NOT_FOUND' using errcode = 'P0002';
    end if;
    v_model := jsonb_populate_record(null::public.public_catalog_models, v_hidden.snapshot);
    insert into public.public_catalog_models select v_model.*;
    insert into public.public_catalog_images
      select * from jsonb_populate_recordset(null::public.public_catalog_images, v_hidden.images);
    perform private_api.public_catalog_shift_counts(v_model, 1);
  else
    select * into v_model from public.public_catalog_models where slug = p_slug for update;
    if not found then
      raise exception 'CATALOG_MODEL_NOT_FOUND' using errcode = 'P0002';
    end if;
    insert into public.public_catalog_hidden (model_id, slug, name, snapshot, images, hidden_by)
    select v_model.id, v_model.slug, v_model.name, to_jsonb(v_model),
           coalesce((select jsonb_agg(to_jsonb(i) order by i.position)
                       from public.public_catalog_images i where i.model_id = v_model.id), '[]'::jsonb),
           v_admin;
    delete from public.public_catalog_models where id = v_model.id;
    perform private_api.public_catalog_shift_counts(v_model, -1);
  end if;
end;
$fn$;

-- Nome vazio desfaz a correção.
create function public.admin_rename_catalog_model(p_slug text, p_name text)
returns text language plpgsql security definer set search_path = ''
as $fn$
declare
  v_admin uuid := (select auth.uid());
  v_model public.public_catalog_models%rowtype;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_original text;
begin
  if v_admin is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  select * into v_model from public.public_catalog_models where slug = p_slug for update;
  if not found then
    raise exception 'CATALOG_MODEL_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_name is null then
    delete from public.public_catalog_overrides where model_id = v_model.id
      returning original_name into v_original;
    update public.public_catalog_models set name = coalesce(v_original, name) where id = v_model.id;
  else
    insert into public.public_catalog_overrides (model_id, name, original_name, updated_by)
    values (v_model.id, v_name, v_model.name, v_admin)
    on conflict (model_id) do update
      set name = excluded.name, updated_at = now(), updated_by = excluded.updated_by;
    update public.public_catalog_models set name = v_name where id = v_model.id;
  end if;
  return (select name from public.public_catalog_models where id = v_model.id);
end;
$fn$;

create function public.admin_set_catalog_featured(p_slugs text[])
returns integer language plpgsql security definer set search_path = ''
as $fn$
declare v_count integer;
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_slugs), 0) > 12 then
    raise exception 'CATALOG_FEATURED_LIMIT' using errcode = '22023';
  end if;
  delete from public.public_catalog_featured where true;
  insert into public.public_catalog_featured (model_id, position)
  select m.id, min(s.n) from unnest(p_slugs) with ordinality as s(slug, n)
    join public.public_catalog_models m on m.slug = s.slug and m.telegram_preview is null
   group by m.id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$fn$;

create function public.public_catalog_featured()
returns jsonb language sql stable security definer set search_path = ''
as $fn$
  select jsonb_build_object('items',
    coalesce(jsonb_agg(public.public_catalog_model_json(m) order by f.position), '[]'::jsonb))
    from public.public_catalog_featured f
    join public.public_catalog_models m on m.id = f.model_id;
$fn$;

-- Corpo de 20261216193000 com os destaques do admin na frente.
create or replace function public.public_catalog_recent(p_limit integer default 12)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare
  items jsonb := '[]'::jsonb;
  rec public.public_catalog_models%rowtype;
begin
  for rec in
    select m.*
    from public.public_catalog_models m
    left join public.public_catalog_featured f on f.model_id = m.id
    where (m.recent_rank is not null or f.model_id is not null)
      and m.telegram_preview is null
    order by f.position nulls last, m.recent_rank
    limit least(greatest(coalesce(p_limit, 12), 1), 24)
  loop
    items := items || jsonb_build_array(public.public_catalog_model_json(rec));
  end loop;
  return jsonb_build_object('items', items);
end;
$fn$;

-- Recortes que a busca pública não faz: ocultos, sem capa e renomeados.
create function public.admin_catalog_list(p_kind text, p_query text default null, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
declare v_query text := public.public_catalog_normalize(coalesce(p_query, ''));
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (
    with rows as (
      select public.public_catalog_model_json(
               jsonb_populate_record(null::public.public_catalog_models, h.snapshot)) as item,
             h.name, h.hidden_at as at
        from public.public_catalog_hidden h where p_kind = 'hidden'
      union all
      select public.public_catalog_model_json(m), m.name, null
        from public.public_catalog_models m
       where p_kind = 'no_cover' and m.cover_storage_key is null and m.telegram_preview is null
      union all
      select public.public_catalog_model_json(m), m.name, o.updated_at
        from public.public_catalog_overrides o
        join public.public_catalog_models m on m.id = o.model_id where p_kind = 'renamed'
    ), found as (
      select * from rows
       where v_query = '' or position(v_query in public.public_catalog_normalize(name)) > 0
    )
    select jsonb_build_object('total', (select count(*) from found), 'items',
      coalesce((select jsonb_agg(p.item order by p.at desc nulls last, p.name)
                  from (select * from found order by at desc nulls last, name
                         limit 48 offset greatest(0, coalesce(p_offset, 0))) p), '[]'::jsonb)));
end;
$fn$;

-- Peças do cliente, para o painel calcular o rank com as mesmas regras do site.
create function public.admin_customer_pieces(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null or not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', p.id, 'title', p.title, 'modelSlug', p.catalog_model_slug,
            'priceBrl', p.price_brl, 'receivedOn', p.received_on, 'origin', p.origin)
            order by p.received_on nulls last, p.created_at), '[]'::jsonb)
            from public.collector_pieces p where p.user_id = p_user_id);
end;
$fn$;

-- ---------------------------------------------------------------- permissões
revoke all on function private_api.order_progress_json(public.order_progress),
  private_api.public_catalog_model_guard(), private_api.public_catalog_image_guard(),
  private_api.public_catalog_shift_counts(public.public_catalog_models, integer)
  from public, anon, authenticated;
revoke all on function public.admin_set_order_progress(uuid, text, text, text),
  public.get_my_order_progress(), public.admin_order_progress(),
  public.admin_set_catalog_visibility(text, boolean), public.admin_rename_catalog_model(text, text),
  public.admin_set_catalog_featured(text[]), public.admin_catalog_list(text, text, integer),
  public.admin_customer_pieces(uuid),
  public.public_catalog_featured() from public, anon;
grant execute on function public.admin_set_order_progress(uuid, text, text, text),
  public.get_my_order_progress(), public.admin_order_progress(),
  public.admin_set_catalog_visibility(text, boolean), public.admin_rename_catalog_model(text, text),
  public.admin_set_catalog_featured(text[]), public.admin_catalog_list(text, text, integer),
  public.admin_customer_pieces(uuid)
  to authenticated, service_role;
grant execute on function public.public_catalog_featured() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
