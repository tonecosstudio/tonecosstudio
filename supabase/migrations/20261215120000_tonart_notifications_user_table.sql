-- Notification center port (owner-approved 2026-12-15): user_notifications.
-- Consolidated final form of the retired generation (creation 20260309163330
-- plus the SSOT columns/checks/indexes of 20260525020000), adapted to the
-- November lineage: revoke-all-first grants, column-scoped read-state grant,
-- and tonecos_* own-row policies keyed on (select auth.uid()).
-- Direct INSERT stays closed: rows are created only by the server RPCs
-- (create_user_notification / admin_insert_user_notification).

create table public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text,
  title text not null,
  message text,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  priority text not null default 'medium'
    constraint user_notifications_priority_check
    check (priority in ('low', 'medium', 'high', 'urgent')),
  icon text,
  related_id uuid,
  related_type text,
  action_url text
    constraint user_notifications_action_url_safe
    check (
      action_url is null
      or (
        action_url like '/%'
        and action_url not like '//%'
        and action_url !~* '^[[:space:]]*javascript:'
      )
    ),
  action_label text,
  read_at timestamptz,
  metadata jsonb not null default '{}'::jsonb
);
create index idx_user_notifications_user_id
  on public.user_notifications (user_id);
create index idx_user_notifications_is_read
  on public.user_notifications (is_read);
create index idx_user_notifications_created_at
  on public.user_notifications (created_at desc);
create index idx_user_notifications_user_unread
  on public.user_notifications (user_id, is_read) where is_read = false;
create index idx_user_notifications_related
  on public.user_notifications (related_id, related_type);
create index idx_user_notifications_priority
  on public.user_notifications (priority);

alter table public.user_notifications enable row level security;
revoke all on public.user_notifications from public, anon, authenticated;
grant select on public.user_notifications to authenticated;
grant update (is_read, read_at) on public.user_notifications to authenticated;
grant delete on public.user_notifications to authenticated;
grant all on public.user_notifications to service_role;
create policy tonecos_user_notifications_select_own on public.user_notifications
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy tonecos_user_notifications_update_own on public.user_notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy tonecos_user_notifications_delete_own on public.user_notifications
  for delete to authenticated
  using (user_id = (select auth.uid()));

comment on table public.user_notifications is
  'Customer notification center inbox; rows are created only by server RPCs.';
comment on column public.user_notifications.priority is
  'Priority: low, medium, high, urgent';
comment on column public.user_notifications.action_url is
  'Safe in-app action path for notification clicks';
comment on column public.user_notifications.related_id is
  'Optional related entity id';
comment on column public.user_notifications.related_type is
  'Optional related entity type';
comment on column public.user_notifications.metadata is
  'Additional notification metadata';
notify pgrst, 'reload schema';
