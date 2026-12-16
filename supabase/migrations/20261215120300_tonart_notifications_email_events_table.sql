-- Notification center port (owner-approved 2026-12-15):
-- email_notifications, the email event log written by the send-email Edge
-- Function through record_email_notification_event. Table shape and checks
-- from the retired 20260525088000, with one deliberate narrowing (design
-- item C7): the retired generation granted SELECT to authenticated, but
-- the only consumer is the service-role Edge writer, so this table is
-- service_role-only — RLS is enabled with no authenticated policy and no
-- authenticated grant, and nothing is readable from the browser.

create table public.email_notifications (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid,
  message_id uuid,
  recipient_user_id uuid,
  status text not null default 'pending'
    constraint email_notifications_status_check
    check (status in ('pending', 'sent', 'failed', 'skipped')),
  sent_at timestamptz,
  error_message text,
  retry_count integer not null default 0
    constraint email_notifications_retry_count_check
    check (retry_count >= 0),
  created_at timestamptz not null default now()
);
create index idx_email_notifications_recipient_user_id
  on public.email_notifications (recipient_user_id);
create index idx_email_notifications_conversation_id
  on public.email_notifications (conversation_id);
create index idx_email_notifications_created_at
  on public.email_notifications (created_at desc);
create index idx_email_notifications_status
  on public.email_notifications (status);

alter table public.email_notifications enable row level security;
revoke all on public.email_notifications from public, anon, authenticated;
grant all on public.email_notifications to service_role;

comment on table public.email_notifications is
  'Service-role-only log of email notification events (send trail for the send-email Edge Function).';
notify pgrst, 'reload schema';
