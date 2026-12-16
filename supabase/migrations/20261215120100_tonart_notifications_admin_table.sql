-- Notification center port (owner-approved 2026-12-15): admin_notifications.
-- Consolidated final form of the retired generation (creation 20260309143938
-- plus the columns/indexes of 20260309163045), adapted to the November
-- lineage: admin authority is a row in private_api.admin_users tested by
-- private_api.is_current_admin() (there is no profiles.role in this
-- lineage), grants are revoke-all-first and read state is column-scoped.
-- Direct INSERT/DELETE stay closed: creation is server RPC only, deletion
-- is the SECURITY DEFINER admin_delete_notification behind the gateway.

create table public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  type text default 'info',
  is_read boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  recipient_user_id uuid references public.profiles(id) on delete cascade,
  priority text not null default 'medium',
  icon text,
  action_url text
    constraint admin_notifications_action_url_safe
    check (
      action_url is null
      or (
        action_url like '/%'
        and action_url not like '//%'
        and action_url !~* '^[[:space:]]*javascript:'
      )
    ),
  related_id uuid,
  related_type text,
  read_at timestamptz,
  metadata jsonb default '{}'::jsonb
);
create index idx_admin_notifications_is_read
  on public.admin_notifications (is_read);
create index idx_admin_notifications_created_at
  on public.admin_notifications (created_at desc);
create index idx_admin_notifications_recipient
  on public.admin_notifications (recipient_user_id);
create index idx_admin_notifications_priority
  on public.admin_notifications (priority);
create index idx_admin_notifications_related
  on public.admin_notifications (related_id, related_type);

alter table public.admin_notifications enable row level security;
revoke all on public.admin_notifications from public, anon, authenticated;
grant select on public.admin_notifications to authenticated;
grant update (is_read, read_at, updated_at) on public.admin_notifications to authenticated;
grant all on public.admin_notifications to service_role;
create policy tonecos_admin_notifications_select_own_or_admin on public.admin_notifications
  for select to authenticated
  using (
    recipient_user_id = (select auth.uid())
    or (recipient_user_id is null and (select private_api.is_current_admin()))
  );
create policy tonecos_admin_notifications_update_own on public.admin_notifications
  for update to authenticated
  using (recipient_user_id = (select auth.uid()))
  with check (recipient_user_id = (select auth.uid()));

comment on table public.admin_notifications is
  'Admin notification center inbox; one row per recipient admin, or a broadcast row when recipient_user_id is null.';
comment on column public.admin_notifications.recipient_user_id is
  'Admin who receives the notification. NULL = broadcast to all admins';
comment on column public.admin_notifications.priority is
  'Priority: low, medium, high, urgent';
comment on column public.admin_notifications.icon is
  'Icon name to display';
comment on column public.admin_notifications.action_url is
  'Safe in-app action path for notification clicks';
comment on column public.admin_notifications.related_id is
  'Related record id';
comment on column public.admin_notifications.related_type is
  'Related record type (quote, payment, etc)';
comment on column public.admin_notifications.read_at is
  'Timestamp of when it was read';
comment on column public.admin_notifications.metadata is
  'Additional notification metadata';
notify pgrst, 'reload schema';
