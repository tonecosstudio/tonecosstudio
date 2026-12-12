-- Private TONART Telegram collector library.
-- This is intentionally separate from the public catalogue's Worker/D1/R2 pipeline.

create table if not exists public.tonart_collector_sources (
  id uuid primary key default gen_random_uuid(),
  local_id text not null unique,
  peer_id text not null,
  topic_id text not null default '',
  link text not null,
  chat_title text not null,
  topic_title text not null default '',
  source_type text not null check (source_type in ('chat','topic')),
  folder_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (peer_id, topic_id)
);

create table if not exists public.tonart_collector_posts (
  id uuid primary key default gen_random_uuid(),
  local_id text not null unique,
  source_id uuid not null references public.tonart_collector_sources(id) on delete restrict,
  post_key text not null,
  first_message_id bigint not null,
  title text not null,
  folder_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, post_key)
);

create table if not exists public.tonart_collector_assets (
  id uuid primary key default gen_random_uuid(),
  sha256 char(64) not null unique check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text not null unique,
  preview_path text,
  webp_path text,
  original_mime text not null,
  original_size bigint not null check (original_size >= 0),
  original_name text,
  storage_status text not null default 'queued'
    check (storage_status in ('queued','uploading','stored','failed')),
  conversion_status text not null default 'pending'
    check (conversion_status in ('pending','processing','converted','not_needed','failed')),
  webp_sha256 char(64) check (webp_sha256 is null or webp_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tonart_collector_occurrences (
  id uuid primary key default gen_random_uuid(),
  local_id text not null unique,
  source_id uuid not null references public.tonart_collector_sources(id) on delete restrict,
  post_id uuid not null references public.tonart_collector_posts(id) on delete restrict,
  asset_id uuid references public.tonart_collector_assets(id) on delete restrict,
  telegram_message_id bigint not null,
  telegram_media_id text,
  file_name text not null,
  mime_type text not null,
  download_status text not null default 'downloaded'
    check (download_status in ('pending','downloaded','failed','restored')),
  classification_status text not null default 'unclassified'
    check (classification_status in ('unclassified','classified','review','discarded')),
  studio text,
  franchise text,
  character_name text,
  curated_folder text,
  duplicate_state text not null default 'none'
    check (duplicate_state in ('none','same_asset','candidate','confirmed','dismissed')),
  duplicate_of uuid references public.tonart_collector_occurrences(id) on delete set null,
  search_vector tsvector not null default ''::tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, telegram_message_id)
);

create table if not exists public.tonart_collector_audit_events (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  entity_type text not null,
  entity_id text not null,
  action text not null,
  before_state jsonb,
  after_state jsonb,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.tonart_collector_update_search_vector()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.search_vector := to_tsvector('simple',
    concat_ws(' ', new.file_name, new.studio, new.franchise, new.character_name));
  return new;
end;
$$;

drop trigger if exists tonart_collector_search_vector on public.tonart_collector_occurrences;
create trigger tonart_collector_search_vector
  before insert or update of file_name, studio, franchise, character_name
  on public.tonart_collector_occurrences
  for each row execute function public.tonart_collector_update_search_vector();

create index if not exists idx_tonart_collector_posts_source_created
  on public.tonart_collector_posts(source_id, created_at desc, id desc);
create index if not exists idx_tonart_collector_occurrences_gallery
  on public.tonart_collector_occurrences(created_at desc, id desc);
create index if not exists idx_tonart_collector_occurrences_source
  on public.tonart_collector_occurrences(source_id, created_at desc, id desc);
create index if not exists idx_tonart_collector_occurrences_asset
  on public.tonart_collector_occurrences(asset_id);
create index if not exists idx_tonart_collector_occurrences_classification
  on public.tonart_collector_occurrences(classification_status, created_at desc, id desc);
create index if not exists idx_tonart_collector_occurrences_studio_franchise
  on public.tonart_collector_occurrences(studio, franchise, created_at desc, id desc);
create index if not exists idx_tonart_collector_occurrences_search
  on public.tonart_collector_occurrences using gin(search_vector);
create index if not exists idx_tonart_collector_assets_storage_status
  on public.tonart_collector_assets(storage_status, updated_at);

alter table public.tonart_collector_sources enable row level security;
alter table public.tonart_collector_posts enable row level security;
alter table public.tonart_collector_assets enable row level security;
alter table public.tonart_collector_occurrences enable row level security;
alter table public.tonart_collector_audit_events enable row level security;

grant select, insert, update, delete on public.tonart_collector_sources to authenticated;
grant select, insert, update, delete on public.tonart_collector_posts to authenticated;
grant select, insert, update, delete on public.tonart_collector_assets to authenticated;
grant select, insert, update, delete on public.tonart_collector_occurrences to authenticated;
grant select, insert on public.tonart_collector_audit_events to authenticated;
grant usage, select on sequence public.tonart_collector_audit_events_id_seq to authenticated;

drop policy if exists tonart_collector_sources_admin_all on public.tonart_collector_sources;
create policy tonart_collector_sources_admin_all on public.tonart_collector_sources
  for all to authenticated using ((select private_api.is_current_admin()))
  with check ((select private_api.is_current_admin()));

drop policy if exists tonart_collector_posts_admin_all on public.tonart_collector_posts;
create policy tonart_collector_posts_admin_all on public.tonart_collector_posts
  for all to authenticated using ((select private_api.is_current_admin()))
  with check ((select private_api.is_current_admin()));

drop policy if exists tonart_collector_assets_admin_all on public.tonart_collector_assets;
create policy tonart_collector_assets_admin_all on public.tonart_collector_assets
  for all to authenticated using ((select private_api.is_current_admin()))
  with check ((select private_api.is_current_admin()));

drop policy if exists tonart_collector_occurrences_admin_all on public.tonart_collector_occurrences;
create policy tonart_collector_occurrences_admin_all on public.tonart_collector_occurrences
  for all to authenticated using ((select private_api.is_current_admin()))
  with check ((select private_api.is_current_admin()));

drop policy if exists tonart_collector_audit_events_admin_read on public.tonart_collector_audit_events;
create policy tonart_collector_audit_events_admin_read on public.tonart_collector_audit_events
  for select to authenticated using ((select private_api.is_current_admin()));

drop policy if exists tonart_collector_audit_events_admin_insert on public.tonart_collector_audit_events;
create policy tonart_collector_audit_events_admin_insert on public.tonart_collector_audit_events
  for insert to authenticated
  with check ((select private_api.is_current_admin()) and actor_user_id = (select auth.uid()));

create or replace function public.tonart_collector_gallery_page(
  p_limit integer default 49,
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_classification_status text default null,
  p_studio text default null,
  p_franchise text default null,
  p_search text default null
)
returns table (
  id uuid, asset_id uuid, created_at timestamptz, message_id bigint,
  file_name text, source_title text, post_title text, storage_path text,
  preview_path text, sha256 text, mime_type text, file_size bigint,
  classification_status text, studio text, franchise text,
  character_name text, duplicate_state text
)
language sql stable security invoker set search_path = ''
as $$
  select
    o.id, o.asset_id, o.created_at, o.telegram_message_id, o.file_name,
    s.chat_title || case when s.topic_title <> '' then ' / ' || s.topic_title else '' end,
    p.title, a.storage_path, coalesce(a.preview_path, a.webp_path, a.storage_path),
    a.sha256, a.original_mime, a.original_size,
    o.classification_status, o.studio, o.franchise, o.character_name, o.duplicate_state
  from public.tonart_collector_occurrences o
  join public.tonart_collector_sources s on s.id = o.source_id
  join public.tonart_collector_posts p on p.id = o.post_id
  left join public.tonart_collector_assets a on a.id = o.asset_id
  where (select private_api.is_current_admin())
    and (p_cursor_created_at is null or (o.created_at, o.id) < (p_cursor_created_at, p_cursor_id))
    and (p_classification_status is null or o.classification_status = p_classification_status)
    and (p_studio is null or o.studio = p_studio)
    and (p_franchise is null or o.franchise = p_franchise)
    and (nullif(btrim(p_search), '') is null or o.search_vector @@ websearch_to_tsquery('simple', p_search))
  order by o.created_at desc, o.id desc
  limit least(greatest(coalesce(p_limit, 49), 1), 73);
$$;

create or replace function public.tonart_collector_dashboard()
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'sources', (select count(*) from public.tonart_collector_sources),
    'posts', (select count(*) from public.tonart_collector_posts),
    'occurrences', (select count(*) from public.tonart_collector_occurrences),
    'assets', (select count(*) from public.tonart_collector_assets),
    'stored_assets', (select count(*) from public.tonart_collector_assets where storage_status = 'stored'),
    'pending_uploads', (select count(*) from public.tonart_collector_assets where storage_status in ('queued','uploading')),
    'failed_uploads', (select count(*) from public.tonart_collector_assets where storage_status = 'failed'),
    'unclassified', (select count(*) from public.tonart_collector_occurrences where classification_status = 'unclassified'),
    'duplicate_occurrences', (select count(*) from public.tonart_collector_occurrences where duplicate_state in ('same_asset','candidate','confirmed')),
    'last_activity_at', (select max(created_at) from public.tonart_collector_audit_events)
  );
end;
$$;

revoke all on function public.tonart_collector_gallery_page(integer,timestamptz,uuid,text,text,text,text) from public, anon;
grant execute on function public.tonart_collector_gallery_page(integer,timestamptz,uuid,text,text,text,text) to authenticated;
revoke all on function public.tonart_collector_dashboard() from public, anon;
grant execute on function public.tonart_collector_dashboard() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tonart-collector-assets','tonart-collector-assets',false,52428800,
  array['image/jpeg','image/png','image/webp','image/gif','image/bmp'])
on conflict (id) do update set
  public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists tonart_collector_assets_admin_select on storage.objects;
create policy tonart_collector_assets_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'tonart-collector-assets' and (select private_api.is_current_admin()));

drop policy if exists tonart_collector_assets_admin_insert on storage.objects;
create policy tonart_collector_assets_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'tonart-collector-assets' and (select private_api.is_current_admin()));

drop policy if exists tonart_collector_assets_admin_update on storage.objects;
create policy tonart_collector_assets_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'tonart-collector-assets' and (select private_api.is_current_admin()))
  with check (bucket_id = 'tonart-collector-assets' and (select private_api.is_current_admin()));

drop policy if exists tonart_collector_assets_admin_delete on storage.objects;
create policy tonart_collector_assets_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'tonart-collector-assets' and (select private_api.is_current_admin()));
