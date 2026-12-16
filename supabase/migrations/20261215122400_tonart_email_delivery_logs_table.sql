-- Edge correction B (stage-4 arbitration, 2026-12-15): port of the
-- email_delivery_logs table. The live send-email Edge Function opens a
-- delivery log before every direct email and updates it after the send
-- (through the RPCs of the companion migration), and the
-- email-delivery-webhook Edge reads/updates the same table to reconcile
-- provider events. The table only ever existed in the retired generation
-- (20260525085000) and answers PGRST205 today, so the delivery trail is
-- silently lost: send-email swallows the RPC errors and the webhook
-- throws on the read. This is NOT public.email_notifications: that table
-- (notifications port) records support-conversation notification events
-- keyed by conversation/message, while this one is the per-message
-- provider delivery trail keyed by provider_message_id.
-- Kept from the retired final form: the full column set, the status
-- vocabulary and the indexes. Adapted to this lineage: constraints use
-- the tonart_ naming of the November lineage, RLS follows the canonical
-- pattern (ENABLE + FORCE, own-row-or-admin SELECT for authenticated via
-- private_api.is_current_admin() instead of the retired
-- public.has_role(...), explicit service_role policy).
begin;

create table public.email_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  recipient_email text not null,
  email_type text not null default 'other',
  subject text not null,
  status text not null default 'pending',
  provider text not null default 'edge-function',
  metadata jsonb not null default '{}'::jsonb,
  error_message text,
  retry_count integer not null default 0,
  provider_message_id text,
  sent_at timestamptz,
  opened_at timestamptz,
  clicked_at timestamptz,
  bounced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tonart_email_delivery_logs_status_valid
    check (status in ('pending', 'sent', 'failed', 'bounced', 'opened', 'clicked')),
  constraint tonart_email_delivery_logs_retry_count_valid
    check (retry_count >= 0),
  constraint tonart_email_delivery_logs_metadata_object
    check (jsonb_typeof(metadata) = 'object')
);

create index idx_email_delivery_logs_user_id
  on public.email_delivery_logs (user_id);
create index idx_email_delivery_logs_created_at
  on public.email_delivery_logs (created_at desc);
create index idx_email_delivery_logs_status
  on public.email_delivery_logs (status);
create index idx_email_delivery_logs_recipient_email
  on public.email_delivery_logs (recipient_email);
create index idx_email_delivery_logs_provider_message_id
  on public.email_delivery_logs (provider_message_id)
  where provider_message_id is not null;

alter table public.email_delivery_logs enable row level security;
alter table public.email_delivery_logs force row level security;

create policy email_delivery_logs_select_admin_or_own
  on public.email_delivery_logs
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private_api.is_current_admin())
  );

create policy email_delivery_logs_service_role_all
  on public.email_delivery_logs
  for all to service_role
  using (true) with check (true);

revoke all on table public.email_delivery_logs from public, anon, authenticated, service_role;
grant select on table public.email_delivery_logs to authenticated;
grant select, insert, update, delete on table public.email_delivery_logs to service_role;

comment on table public.email_delivery_logs is
  'Per-message email delivery trail written by the create/update_email_delivery_log RPCs (send-email Edge) and reconciled by the email-delivery-webhook Edge via provider_message_id.';

notify pgrst, 'reload schema';
commit;
