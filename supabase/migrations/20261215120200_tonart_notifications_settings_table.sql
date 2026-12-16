-- Notification center port (owner-approved 2026-12-15):
-- admin_notification_settings. Consolidated final form of the retired
-- generation (creation 20260309162815 plus the event toggles and
-- email_frequency of the SSOT 20260525010000), adapted to the November
-- lineage: own-row policies only (the retired admins-read-all policy and
-- the role-based auto-create trigger relied on profiles.role, which does
-- not exist here) and NO updated_at trigger — the retired
-- handle_updated_at() helper is not part of this lineage, so
-- admin_update_notification_settings maintains updated_at itself.

create table public.admin_notification_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  browser_enabled boolean not null default true,
  email_enabled boolean not null default true,
  sound_enabled boolean not null default true,
  sound_volume numeric(3,2) not null default 0.5
    check (sound_volume >= 0 and sound_volume <= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  new_quote_enabled boolean not null default true,
  payment_received_enabled boolean not null default true,
  support_ticket_enabled boolean not null default true,
  subscription_canceled_enabled boolean not null default true,
  low_stock_enabled boolean not null default true,
  system_error_enabled boolean not null default true,
  new_user_enabled boolean not null default false,
  preorder_completed_enabled boolean not null default true,
  production_ready_enabled boolean not null default true,
  message_received_enabled boolean not null default true,
  email_frequency text not null default 'instant'
    constraint admin_notification_settings_email_frequency_check
    check (email_frequency in ('instant', 'hourly', 'daily')),
  push_enabled boolean not null default false
);
create index idx_admin_notification_settings_user_id
  on public.admin_notification_settings (user_id);

alter table public.admin_notification_settings enable row level security;
revoke all on public.admin_notification_settings from public, anon, authenticated;
grant select, insert, update on public.admin_notification_settings to authenticated;
grant all on public.admin_notification_settings to service_role;
create policy tonecos_admin_notification_settings_select_own on public.admin_notification_settings
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy tonecos_admin_notification_settings_insert_own on public.admin_notification_settings
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy tonecos_admin_notification_settings_update_own on public.admin_notification_settings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

comment on table public.admin_notification_settings is
  'Per-admin notification center preferences (channels, sound, event toggles).';
comment on column public.admin_notification_settings.browser_enabled is
  'Browser notifications enabled';
comment on column public.admin_notification_settings.email_enabled is
  'Email notifications enabled';
comment on column public.admin_notification_settings.sound_enabled is
  'Notification sound enabled';
comment on column public.admin_notification_settings.sound_volume is
  'Sound volume (0.0 to 1.0)';
notify pgrst, 'reload schema';
