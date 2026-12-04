alter table public.tonart_collector_occurrences
  add column if not exists source_mime_type text,
  add column if not exists source_sha256 char(64),
  add column if not exists source_size bigint,
  add column if not exists conversion_version text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'tonart_collector_occurrences_webp_only'
      and conrelid = 'public.tonart_collector_occurrences'::regclass
  ) then
    alter table public.tonart_collector_occurrences
      add constraint tonart_collector_occurrences_webp_only
      check (mime_type = 'image/webp');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'tonart_collector_assets_webp_only'
      and conrelid = 'public.tonart_collector_assets'::regclass
  ) then
    alter table public.tonart_collector_assets
      add constraint tonart_collector_assets_webp_only
      check (original_mime = 'image/webp');
  end if;
end;
$$;

update storage.buckets
set allowed_mime_types = array['image/webp']::text[]
where id = 'tonart-collector-assets';

drop function if exists public.tonart_collector_restore_page(integer,timestamptz,uuid);

create function public.tonart_collector_restore_page(
  p_limit integer default 24,
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null
)
returns table (
  occurrence_id uuid, occurrence_local_id text, occurrence_created_at timestamptz,
  telegram_message_id bigint, file_name text, mime_type text, download_status text,
  classification_status text, studio text, franchise text, character_name text,
  curated_folder text, duplicate_state text, duplicate_of uuid, canonical_local_id text,
  source_cloud_id uuid, source_local_id text, source_link text, peer_id text, peer_ref text,
  topic_id text, chat_title text, topic_title text, source_type text, source_folder_name text,
  source_active boolean, source_created_at timestamptz, post_cloud_id uuid, post_local_id text,
  post_key text, first_message_id bigint, post_title text, post_folder_path text,
  post_created_at timestamptz, asset_cloud_id uuid, asset_sha256 text, storage_path text,
  original_mime text, original_size bigint, original_name text, webp_path text,
  webp_sha256 text, storage_status text, source_mime_type text, source_sha256 text,
  source_size bigint, conversion_version text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    o.id, o.local_id, o.created_at, o.telegram_message_id, o.file_name, o.mime_type,
    o.download_status, o.classification_status, o.studio, o.franchise, o.character_name,
    o.curated_folder, o.duplicate_state, o.duplicate_of, canonical.local_id,
    s.id, s.local_id, s.link, s.peer_id, s.peer_ref, s.topic_id, s.chat_title,
    s.topic_title, s.source_type, s.folder_name, s.active, s.created_at,
    p.id, p.local_id, p.post_key, p.first_message_id, p.title, p.folder_path, p.created_at,
    a.id, a.sha256, a.storage_path, a.original_mime, a.original_size, a.original_name,
    a.webp_path, a.webp_sha256, a.storage_status,
    o.source_mime_type, o.source_sha256, o.source_size, o.conversion_version
  from public.tonart_collector_occurrences o
  join public.tonart_collector_sources s on s.id = o.source_id
  join public.tonart_collector_posts p on p.id = o.post_id
  join public.tonart_collector_assets a on a.id = o.asset_id
  left join public.tonart_collector_occurrences canonical on canonical.id = o.duplicate_of
  where (select private_api.is_current_admin())
    and (p_cursor_created_at is null or (o.created_at, o.id) > (p_cursor_created_at, p_cursor_id))
  order by o.created_at asc, o.id asc
  limit least(greatest(coalesce(p_limit, 24), 1), 48);
$$;

revoke all on function public.tonart_collector_restore_page(integer,timestamptz,uuid) from public, anon;
grant execute on function public.tonart_collector_restore_page(integer,timestamptz,uuid) to authenticated;
