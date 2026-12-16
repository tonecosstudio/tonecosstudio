-- Public catalog preview leak hardening (2026-12-16).
--
-- The 2026-12-13 cutover (20261213090000) filtered the 4,262 Telegram
-- preview rows (`telegram_preview is not null`) out of the ficha, gallery,
-- normal page scope and sitemap, but left three leaks around those filters:
--
--   1. Direct table read: `public_catalog_models` and
--      `public_catalog_images` carry `grant select` to anon/authenticated
--      and an RLS policy `using (true)`, so anyone holding the publishable
--      key (which ships in the browser by design) can read EVERY column of
--      EVERY preview row through PostgREST -- name, description,
--      search_text, cover_storage_key and the full telegram_preview object.
--      The RPC filters are decorative while this side door exists.
--   2. `public_catalog_recent` has no preview filter at all: any preview
--      row the load ranks (`recent_rank is not null`) is returned as a
--      normal model, with its real cover. The Worker sibling filters
--      `published=1` in the equivalent endpoint.
--   3. `public_catalog_page` with p_global=true (the designed "Em revisao"
--      surface) returns the preview rows' REAL cover_storage_key; the
--      Worker sibling nulls it in the global scope and exposes the cover
--      only as the thumb inside the telegram_preview object.
--
-- Fix, at the source:
--
--   * The four RPCs that read the two tables (page, recent, model,
--     gallery) become SECURITY DEFINER with search_path pinned, the same
--     idiom as the payment/notification RPCs of 2026-12-15. Today they are
--     invoker functions and read the tables AS the caller, so they only
--     work because of the direct grant this migration revokes; as definer
--     functions they keep returning exactly the projections they already
--     returned, and nothing else becomes reachable: the only path to the
--     tables is the designed projections.
--   * `public_catalog_recent` gains `and telegram_preview is null`
--     (Worker parity).
--   * `public_catalog_page` nulls cover_storage_key on preview rows in
--     the item assembly (Worker parity); the non-global scope never
--     returns preview rows, so only the global scope changes.
--   * Two narrow SECURITY DEFINER readers replace the two direct readers
--     that legitimately existed:
--       - public_catalog_sitemap_slugs(): the release sitemap generator
--         read the models table directly with the publishable key; it now
--         reads the published slugs through this RPC (same paged PostgREST
--         contract: rows of {slug}, exact count, slug order).
--       - public_catalog_published_count(): the admin analytics service
--         counted the table directly (and counted previews too: 27,565
--         instead of 23,303 published); it now counts published rows
--         through this RPC. Granted to authenticated only (its sole
--         consumer is the admin session); anon has no consumer.
--   * Direct read is revoked: the public policies on the two tables are
--     replaced by a service-role-only policy and `select` is revoked from
--     anon/authenticated. The load script writes through service_role,
--     which bypasses RLS, and is untouched. Categories/franchises/folders
--     keep their public read: they hold precomputed aggregates only and
--     never reach preview rows (their RPCs and grants are unchanged).
--
-- Order matters inside this file: definer conversion and the new RPCs
-- land first, the revoke lands last, so no intermediate state breaks the
-- public RPCs.
--
-- Rollback: restore the cutover definitions of public_catalog_page /
-- public_catalog_recent (invoker, no cover nulling, no recent filter),
-- `alter function ... security invoker` + reset search_path on
-- public_catalog_model / public_catalog_gallery, drop the two new
-- functions, recreate the "public catalog read" policies using (true) on
-- both tables and re-grant select to anon, authenticated.
--
-- Apply through the existing Supabase owner gate, like every other
-- production change in this repository. Safe to re-run.

-- ---------------------------------------------------------------------------
-- 1. public_catalog_page: SECURITY DEFINER + cover nulling on previews
--    (body identical to the cutover except the item assembly case)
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
security definer
set search_path = ''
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
                 then jsonb_build_object(
                        'cover_storage_key', null,
                        'telegram_preview', rec.telegram_preview
                      )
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
-- 2. public_catalog_recent: SECURITY DEFINER + preview filter
-- ---------------------------------------------------------------------------

create or replace function public.public_catalog_recent(
  p_limit integer default 12
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  items jsonb := '[]'::jsonb;
  rec public.public_catalog_models%rowtype;
begin
  for rec in
    select *
    from public.public_catalog_models
    where recent_rank is not null
      and telegram_preview is null
    order by recent_rank
    limit least(greatest(coalesce(p_limit, 12), 1), 24)
  loop
    items := items || jsonb_build_array(public.public_catalog_model_json(rec));
  end loop;
  return jsonb_build_object('items', items);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. public_catalog_model / public_catalog_gallery: attribute-only change
--    to SECURITY DEFINER (bodies unchanged from the cutover)
-- ---------------------------------------------------------------------------

alter function public.public_catalog_model(text) security definer;
alter function public.public_catalog_model(text) set search_path = '';

alter function public.public_catalog_gallery(text, integer, integer, text)
  security definer;
alter function public.public_catalog_gallery(text, integer, integer, text)
  set search_path = '';

-- ---------------------------------------------------------------------------
-- 4. Narrow readers that replace the two legitimate direct reads
-- ---------------------------------------------------------------------------

-- Published model slugs for the release sitemap generator (was: direct
-- table read with the publishable key + client-side preview filter; the
-- filter now lives here, at the source).
create or replace function public.public_catalog_sitemap_slugs()
returns table (slug text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.slug
  from public.public_catalog_models m
  where m.telegram_preview is null;
$$;

-- Published model count for the admin analytics service (was: direct
-- head count over the whole table, previews included).
create or replace function public.public_catalog_published_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)
  from public.public_catalog_models m
  where m.telegram_preview is null;
$$;

grant execute on function public.public_catalog_sitemap_slugs()
  to anon, authenticated;
grant execute on function public.public_catalog_published_count()
  to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Close the direct read (last: everything above must already work
--    without it)
-- ---------------------------------------------------------------------------

drop policy if exists "public catalog read" on public.public_catalog_models;
drop policy if exists "public catalog service role read"
  on public.public_catalog_models;
create policy "public catalog service role read"
  on public.public_catalog_models
  for select to service_role using (true);

drop policy if exists "public catalog read" on public.public_catalog_images;
drop policy if exists "public catalog service role read"
  on public.public_catalog_images;
create policy "public catalog service role read"
  on public.public_catalog_images
  for select to service_role using (true);

revoke select on public.public_catalog_models from anon, authenticated;
revoke select on public.public_catalog_images from anon, authenticated;
