-- Public catalog on Supabase (owner decision, 2026-12-13).
--
-- Until this migration the public site catalog was served only by the
-- Cloudflare Worker `tonecos-catalogo-api` (D1 + R2) and the canonical
-- endpoint note said "No catalog rows are copied to Supabase". The owner
-- superseded that rule on 2026-12-13 ("Pode migrar: criar o schema no
-- Supabase e fazer a troca"). This migration creates the public catalog
-- schema in this repository's Supabase project (icmtmaakjucmuzxnofkd):
--
--   * public_catalog_categories / franchises / folders / models / images
--     mirror exactly what the site gateway consumes from the Worker API;
--   * bucket `catalog-public` (public) holds the display WebP objects under
--     the same `media/...` keys the Worker serves from R2. Display versions
--     are generated from the masters by the existing pipeline; the masters
--     themselves are never recompressed or modified;
--   * the `public_catalog_*` RPC functions return byte-compatible JSON with
--     the Worker endpoints (api/categories, api/franchises, api/folders,
--     api/catalog, api/recent, api/models/:slug, api/models/:slug/images),
--     including the same keyset/offset cursor encodings, so the frontend
--     decoders and validations keep working unchanged;
--   * the Worker stays deployed as the rollback path. Quotes, admin and the
--     /api/telegram-studios media route remain on the Worker in this cut.
--
-- Data is loaded by scripts/catalog/load-public-catalog-to-supabase.mjs,
-- which exports the live Worker API and upserts the rows + objects here.
-- Apply through the existing Supabase owner gate (SQL Editor), like every
-- other production change in this repository. Safe to re-run.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.public_catalog_categories (
  slug text primary key,
  name text not null,
  position integer not null,
  model_count integer not null default 0,
  cover_storage_key text
);

create table if not exists public.public_catalog_franchises (
  category_slug text not null
    references public.public_catalog_categories (slug) on delete cascade,
  slug text not null,
  name text not null,
  model_count integer not null default 0,
  cover_storage_key text,
  search_normalized text not null default '',
  primary key (category_slug, slug)
);

-- Covers databases where the franchises table predates search_normalized.
alter table public.public_catalog_franchises
  add column if not exists search_normalized text not null default '';

create table if not exists public.public_catalog_folders (
  category_slug text not null,
  franchise_slug text not null,
  path text not null,
  parent_path text,
  name text not null,
  depth integer not null,
  model_count integer not null default 0,
  cover_storage_key text,
  primary key (category_slug, franchise_slug, path),
  foreign key (category_slug, franchise_slug)
    references public.public_catalog_franchises (category_slug, slug)
    on delete cascade
);

create table if not exists public.public_catalog_models (
  id text primary key,
  slug text not null unique,
  code text not null,
  name text not null,
  variant_name text not null default '',
  collection text,
  material text,
  height_cm numeric,
  description text,
  search_text text not null default '',
  search_normalized text not null default '',
  folder_path text,
  image_count integer not null default 0,
  gallery_version integer not null default 1,
  cover_storage_key text,
  franchise_slug text not null,
  franchise_name text not null,
  category_slug text not null,
  category_name text not null,
  tags jsonb not null default '[]'::jsonb,
  telegram_preview jsonb,
  recent_rank integer
);

create table if not exists public.public_catalog_images (
  model_id text not null
    references public.public_catalog_models (id) on delete cascade,
  position integer not null,
  id text not null,
  role text not null check (role in ('cover', 'gallery')),
  width integer not null,
  height integer not null,
  bytes bigint not null,
  mime text not null,
  quality_score double precision not null,
  source_sha256 text not null,
  variant_keys jsonb not null default '{}'::jsonb,
  primary key (model_id, position)
);

create index if not exists public_catalog_models_name_order_idx
  on public.public_catalog_models (lower(name), id);
create index if not exists public_catalog_models_category_idx
  on public.public_catalog_models (category_slug, franchise_slug);
create index if not exists public_catalog_models_folder_idx
  on public.public_catalog_models (category_slug, franchise_slug, folder_path);
create index if not exists public_catalog_models_recent_idx
  on public.public_catalog_models (recent_rank)
  where recent_rank is not null;
create index if not exists public_catalog_models_tags_gin_idx
  on public.public_catalog_models using gin (tags);
create index if not exists public_catalog_folders_parent_idx
  on public.public_catalog_folders (category_slug, franchise_slug, parent_path);

-- ---------------------------------------------------------------------------
-- Public display bucket (objects keep their Worker/R2 `media/...` keys)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('catalog-public', 'catalog-public', true, 52428800)
on conflict (id) do nothing;

drop policy if exists "catalog-public public read" on storage.objects;
create policy "catalog-public public read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'catalog-public');

-- ---------------------------------------------------------------------------
-- Row level security: public read only; writes happen through the
-- service-role load script, which bypasses RLS.
-- ---------------------------------------------------------------------------

alter table public.public_catalog_categories enable row level security;
alter table public.public_catalog_franchises enable row level security;
alter table public.public_catalog_folders enable row level security;
alter table public.public_catalog_models enable row level security;
alter table public.public_catalog_images enable row level security;

drop policy if exists "public catalog read" on public.public_catalog_categories;
create policy "public catalog read" on public.public_catalog_categories
  for select to anon, authenticated using (true);
drop policy if exists "public catalog read" on public.public_catalog_franchises;
create policy "public catalog read" on public.public_catalog_franchises
  for select to anon, authenticated using (true);
drop policy if exists "public catalog read" on public.public_catalog_folders;
create policy "public catalog read" on public.public_catalog_folders
  for select to anon, authenticated using (true);
drop policy if exists "public catalog read" on public.public_catalog_models;
create policy "public catalog read" on public.public_catalog_models
  for select to anon, authenticated using (true);
drop policy if exists "public catalog read" on public.public_catalog_images;
create policy "public catalog read" on public.public_catalog_images
  for select to anon, authenticated using (true);

grant select on public.public_catalog_categories to anon, authenticated;
grant select on public.public_catalog_franchises to anon, authenticated;
grant select on public.public_catalog_folders to anon, authenticated;
grant select on public.public_catalog_models to anon, authenticated;
grant select on public.public_catalog_images to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Same normalization the D1 FTS index applies (lowercase, diacritics
-- stripped). The load script computes `search_normalized` with the same
-- rule in JavaScript (NFD + combining-mark removal).
create or replace function public.public_catalog_normalize(value text)
returns text
language sql
immutable
as $$
  select translate(
    lower(coalesce(value, '')),
    'áàâãäéèêëíìîïóòôõöúùûüýÿçñ',
    'aaaaaeeeeiiiiooooouuuuyycn'
  );
$$;

-- Worker catalog cursor: base64url(JSON {"name": ..., "id": ...}).
create or replace function public.public_catalog_encode_cursor(
  p_name text,
  p_id text
)
returns text
language sql
immutable
as $$
  select rtrim(
    translate(
      encode(convert_to(json_build_object('name', p_name, 'id', p_id)::text, 'UTF8'), 'base64'),
      '+/',
      '-_'
    ),
    '='
  );
$$;

create or replace function public.public_catalog_decode_cursor(p_cursor text)
returns jsonb
language plpgsql
immutable
as $$
declare
  normalized text;
  decoded jsonb;
begin
  if p_cursor is null or p_cursor = '' then
    return null;
  end if;
  normalized := translate(p_cursor, '-_', '+/');
  normalized := normalized || repeat('=', (4 - length(normalized) % 4) % 4);
  begin
    decoded := convert_from(decode(normalized, 'base64'), 'UTF8')::jsonb;
  exception when others then
    return null;
  end;
  if jsonb_typeof(decoded) <> 'object'
     or not (decoded ? 'name')
     or not (decoded ? 'id')
     or jsonb_typeof(decoded -> 'name') <> 'string'
     or jsonb_typeof(decoded -> 'id') <> 'string'
     or (decoded ->> 'id') = '' then
    return null;
  end if;
  return decoded;
end;
$$;

-- Worker gallery cursor: base64(String(offset)).
create or replace function public.public_catalog_decode_offset(p_cursor text)
returns integer
language plpgsql
immutable
as $$
declare
  normalized text;
  parsed integer;
begin
  if p_cursor is null or p_cursor = '' then
    return 0;
  end if;
  normalized := p_cursor || repeat('=', (4 - length(p_cursor) % 4) % 4);
  begin
    parsed := convert_from(decode(normalized, 'base64'), 'UTF8')::integer;
  exception when others then
    return null;
  end;
  if parsed < 0 then
    return null;
  end if;
  return parsed;
end;
$$;

-- The exact model projection the Worker list/recent endpoints return.
create or replace function public.public_catalog_model_json(
  m public.public_catalog_models
)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'id', m.id,
    'slug', m.slug,
    'code', m.code,
    'name', m.name,
    'variant_name', m.variant_name,
    'collection', m.collection,
    'material', m.material,
    'height_cm', m.height_cm,
    'folder_path', m.folder_path,
    'image_count', m.image_count,
    'gallery_version', m.gallery_version,
    'cover_storage_key', m.cover_storage_key,
    'franchise', m.franchise_name,
    'franchise_slug', m.franchise_slug,
    'category', m.category_name,
    'category_slug', m.category_slug,
    'tags', m.tags
  );
$$;

-- ---------------------------------------------------------------------------
-- RPC: api/categories
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_categories()
returns jsonb
language sql
stable
as $$
  with rows as (
    select
      jsonb_build_object(
        'id', slug,
        'label', name,
        'count', model_count,
        'cover_storage_key', cover_storage_key
      ) as item,
      position
    from public.public_catalog_categories
  ),
  total as (
    select coalesce(sum(model_count), 0)::integer as count
    from public.public_catalog_categories
  )
  select jsonb_build_object(
    'items',
    jsonb_build_array(
      jsonb_build_object(
        'id', 'all',
        'label', 'Todos',
        'count', (select count from total),
        'cover_storage_key', null
      )
    ) || coalesce(
      (select jsonb_agg(item order by position) from rows),
      '[]'::jsonb
    )
  );
$$;

-- ---------------------------------------------------------------------------
-- RPC: api/franchises?category&q&limit
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_franchises(
  p_category text default null,
  p_query text default null,
  p_limit integer default 24
)
returns jsonb
language plpgsql
stable
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 48);
  total_count integer;
  items jsonb;
begin
  select count(*) into total_count
  from public.public_catalog_franchises f
  where (p_category is null or f.category_slug = p_category)
    and (
      p_query is null
      or f.search_normalized like '%' || public.public_catalog_normalize(p_query) || '%'
    );

  select coalesce(jsonb_agg(item order by model_count desc, lower_name, slug), '[]'::jsonb)
  into items
  from (
    select
      jsonb_build_object(
        'id', f.slug,
        'label', f.name,
        'count', f.model_count,
        'category', f.category_slug,
        'cover_storage_key', f.cover_storage_key
      ) as item,
      f.model_count as model_count,
      lower(f.name) as lower_name,
      f.slug as slug
    from public.public_catalog_franchises f
    where (p_category is null or f.category_slug = p_category)
      and (
        p_query is null
        or f.search_normalized like '%' || public.public_catalog_normalize(p_query) || '%'
      )
    order by f.model_count desc, lower(f.name), f.slug
    limit lim
  ) page;

  return jsonb_build_object(
    'items', items,
    'truncated', total_count > lim
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: api/folders?category&franchise&parent
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_folders(
  p_category text,
  p_franchise text,
  p_parent text default ''
)
returns jsonb
language plpgsql
stable
as $$
declare
  parent text := coalesce(p_parent, '');
  current_row public.public_catalog_folders%rowtype;
  current_json jsonb := null;
  trail jsonb := '[]'::jsonb;
  items jsonb := '[]'::jsonb;
begin
  if parent <> '' then
    select * into current_row
    from public.public_catalog_folders
    where category_slug = p_category
      and franchise_slug = p_franchise
      and path = parent;
    if not found then
      return jsonb_build_object('__status', 404);
    end if;
    current_json := jsonb_build_object(
      'id', current_row.path,
      'label', current_row.name,
      'count', current_row.model_count
    );
    select coalesce(jsonb_agg(
      jsonb_build_object('id', ancestor.path, 'label', ancestor.name)
      order by ancestor.depth, ancestor.path
    ), '[]'::jsonb)
    into trail
    from public.public_catalog_folders ancestor
    where ancestor.category_slug = p_category
      and ancestor.franchise_slug = p_franchise
      and (parent = ancestor.path or parent like ancestor.path || '/%');
  end if;

  select coalesce(jsonb_agg(item order by lower_name, path), '[]'::jsonb)
  into items
  from (
    select
      jsonb_build_object(
        'id', child.path,
        'label', child.name,
        'count', child.model_count,
        'hasChildren', exists (
          select 1 from public.public_catalog_folders grandchild
          where grandchild.category_slug = child.category_slug
            and grandchild.franchise_slug = child.franchise_slug
            and grandchild.parent_path = child.path
        ),
        'cover_storage_key', child.cover_storage_key
      ) as item,
      lower(child.name) as lower_name,
      child.path as path
    from public.public_catalog_folders child
    where child.category_slug = p_category
      and child.franchise_slug = p_franchise
      and (
        (parent = '' and child.parent_path is null)
        or (parent <> '' and child.parent_path = parent)
      )
  ) children;

  return jsonb_build_object(
    'current', current_json,
    'trail', trail,
    'items', items
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: api/catalog (model pages with the Worker keyset cursor)
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_page(
  p_category text default null,
  p_franchise text default null,
  p_folder text default null,
  p_character_id text default null,
  p_attribute_id text default null,
  p_query text default null,
  p_global boolean default false,
  p_limit integer default 24,
  p_cursor text default null
)
returns jsonb
language plpgsql
stable
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  cursor_json jsonb := null;
  cursor_name text;
  cursor_id text;
  items jsonb := '[]'::jsonb;
  rec public.public_catalog_models%rowtype;
  fetched integer := 0;
  last_name text;
  last_id text;
begin
  if p_cursor is not null then
    cursor_json := public.public_catalog_decode_cursor(p_cursor);
    if cursor_json is null then
      return jsonb_build_object('__status', 400);
    end if;
    cursor_name := cursor_json ->> 'name';
    cursor_id := cursor_json ->> 'id';
  end if;

  if p_folder is not null and not exists (
    select 1 from public.public_catalog_folders
    where category_slug = p_category
      and franchise_slug = p_franchise
      and path = p_folder
  ) then
    return jsonb_build_object('__status', 404);
  end if;

  for rec in
    select m.*
    from public.public_catalog_models m
    where (coalesce(p_global, false) or m.telegram_preview is null)
      and (p_category is null or m.category_slug = p_category)
      and (p_franchise is null or m.franchise_slug = p_franchise)
      and (
        p_folder is null
        or m.folder_path = p_folder
        or m.folder_path like p_folder || '/%'
      )
      and (
        p_character_id is null
        or exists (
          select 1
          from jsonb_array_elements(m.tags) tag
          where tag ->> 'kind' = 'character'
            and tag ->> 'id' = p_character_id
        )
      )
      and (
        p_attribute_id is null
        or exists (
          select 1
          from jsonb_array_elements(m.tags) tag
          where tag ->> 'kind' in ('publisher', 'universe', 'sign', 'constellation')
            and tag ->> 'id' = p_attribute_id
        )
      )
      and (
        p_query is null
        or m.search_normalized like '%' || public.public_catalog_normalize(p_query) || '%'
      )
      and (
        cursor_json is null
        or (lower(m.name), m.id) > (lower(cursor_name), cursor_id)
      )
    order by lower(m.name), m.id
    limit lim + 1
  loop
    fetched := fetched + 1;
    if fetched <= lim then
      items := items || jsonb_build_array(
        public.public_catalog_model_json(rec)
          || case
               when rec.telegram_preview is not null
                 then jsonb_build_object('telegram_preview', rec.telegram_preview)
               else '{}'::jsonb
             end
      );
      last_name := rec.name;
      last_id := rec.id;
    end if;
  end loop;

  return jsonb_build_object(
    'items', items,
    'nextCursor',
    case
      when fetched > lim and last_id is not null
        then public.public_catalog_encode_cursor(last_name, last_id)
      else null
    end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: api/recent?limit
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_recent(
  p_limit integer default 12
)
returns jsonb
language plpgsql
stable
as $$
declare
  items jsonb := '[]'::jsonb;
  rec public.public_catalog_models%rowtype;
begin
  for rec in
    select *
    from public.public_catalog_models
    where recent_rank is not null
    order by recent_rank
    limit least(greatest(coalesce(p_limit, 12), 1), 24)
  loop
    items := items || jsonb_build_array(public.public_catalog_model_json(rec));
  end loop;
  return jsonb_build_object('items', items);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: api/models/:slug
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_model(p_slug text)
returns jsonb
language plpgsql
stable
as $$
declare
  found_model public.public_catalog_models%rowtype;
begin
  select * into found_model
  from public.public_catalog_models
  where slug = p_slug
    and telegram_preview is null;
  if not found then
    return null;
  end if;
  return public.public_catalog_model_json(found_model)
    || jsonb_build_object('description', found_model.description);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: api/models/:slug/images?limit&v&cursor
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_gallery(
  p_slug text,
  p_version integer default null,
  p_limit integer default 24,
  p_cursor text default null
)
returns jsonb
language plpgsql
stable
as $$
declare
  lim integer := least(greatest(coalesce(p_limit, 24), 1), 60);
  model_row public.public_catalog_models%rowtype;
  image_offset integer := public.public_catalog_decode_offset(p_cursor);
  total_count integer := 0;
  items jsonb := '[]'::jsonb;
  returned integer := 0;
begin
  select * into model_row
  from public.public_catalog_models
  where slug = p_slug
    and telegram_preview is null;
  if not found then
    return null;
  end if;
  if image_offset is null then
    return jsonb_build_object('__status', 400);
  end if;

  select count(*)::integer into total_count
  from public.public_catalog_images
  where model_id = model_row.id;

  select
    coalesce(jsonb_agg(item order by position), '[]'::jsonb),
    count(*)::integer
  into items, returned
  from (
    select
      jsonb_build_object(
        'id', i.id,
        'role', i.role,
        'width', i.width,
        'height', i.height,
        'bytes', i.bytes,
        'mime', i.mime,
        'qualityScore', i.quality_score,
        'sourceSha256', i.source_sha256,
        'variantKeys', i.variant_keys
      ) as item,
      i.position as position
    from public.public_catalog_images i
    where i.model_id = model_row.id
    order by i.position
    limit lim
    offset image_offset
  ) page;

  return jsonb_build_object(
    'items', items,
    'nextCursor',
    case
      when image_offset + returned < total_count
        then encode(convert_to((image_offset + returned)::text, 'UTF8'), 'base64')
      else null
    end,
    'total', total_count,
    'version', model_row.gallery_version
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC access for the browser publishable key
-- ---------------------------------------------------------------------------

grant execute on function public.public_catalog_normalize(text) to anon, authenticated;
grant execute on function public.public_catalog_categories() to anon, authenticated;
grant execute on function public.public_catalog_franchises(text, text, integer) to anon, authenticated;
grant execute on function public.public_catalog_folders(text, text, text) to anon, authenticated;
grant execute on function public.public_catalog_page(text, text, text, text, text, text, boolean, integer, text) to anon, authenticated;
grant execute on function public.public_catalog_recent(integer) to anon, authenticated;
grant execute on function public.public_catalog_model(text) to anon, authenticated;
grant execute on function public.public_catalog_gallery(text, integer, integer, text) to anon, authenticated;
