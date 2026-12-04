-- Machine identities are narrowly scoped to the private TONART collector.
-- The clear token lives only in the Windows DPAPI vault; only its SHA-256 is stored here.
create table if not exists public.tonart_collector_machine_credentials (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(btrim(label)) between 1 and 120),
  token_hash char(64) not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  scopes text[] not null default array['sync','restore','read','curate']::text[],
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  constraint tonart_collector_machine_scopes_allowed
    check (scopes <@ array['sync','restore','read','curate']::text[])
);

alter table public.tonart_collector_machine_credentials enable row level security;
revoke all on table public.tonart_collector_machine_credentials from public, anon, authenticated;
grant select, update on table public.tonart_collector_machine_credentials to service_role;
grant select, insert, update, delete on public.tonart_collector_sources, public.tonart_collector_posts, public.tonart_collector_assets, public.tonart_collector_occurrences, public.tonart_collector_audit_events to service_role;
grant usage, select on sequence public.tonart_collector_audit_events_id_seq to service_role;

drop policy if exists tonart_collector_machine_credentials_service_only
  on public.tonart_collector_machine_credentials;
create policy tonart_collector_machine_credentials_service_only
  on public.tonart_collector_machine_credentials
  for all to service_role
  using (true)
  with check (true);

comment on table public.tonart_collector_machine_credentials is
  'Private machine identities for the TONART Telegram collector agent. Stores token hashes only; access through the tonart-collector-agent Edge Function.';

-- Dedicated server-only dashboard RPC; the legacy user-facing RPCs retain their existing signatures.
create or replace function public.tonart_collector_agent_dashboard()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'sources', (select count(*) from public.tonart_collector_sources),
    'posts', (select count(*) from public.tonart_collector_posts),
    'occurrences', (select count(*) from public.tonart_collector_occurrences),
    'assets', (select count(*) from public.tonart_collector_assets),
    'stored_assets', (select count(*) from public.tonart_collector_assets where storage_status = 'stored'),
    'stored_bytes', (select coalesce(sum(original_size), 0) from public.tonart_collector_assets where storage_status = 'stored'),
    'pending_uploads', (select count(*) from public.tonart_collector_assets where storage_status in ('queued', 'uploading')),
    'pending_bytes', (select coalesce(sum(original_size), 0) from public.tonart_collector_assets where storage_status in ('queued', 'uploading')),
    'failed_uploads', (select count(*) from public.tonart_collector_assets where storage_status = 'failed'),
    'unclassified', (select count(*) from public.tonart_collector_occurrences where classification_status = 'unclassified'),
    'duplicate_occurrences', (select count(*) from public.tonart_collector_occurrences where duplicate_state in ('same_asset', 'candidate', 'confirmed')),
    'last_activity_at', (select max(created_at) from public.tonart_collector_audit_events)
  );
$$;

revoke all on function public.tonart_collector_agent_dashboard() from public, anon, authenticated;
grant execute on function public.tonart_collector_agent_dashboard() to service_role;
