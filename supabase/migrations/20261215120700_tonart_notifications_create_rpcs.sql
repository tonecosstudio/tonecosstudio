-- Notification center port (owner-approved 2026-12-15): the two
-- server-side creation RPCs. Notification content is never authored by
-- the browser: EXECUTE on both is service_role-only.
-- create_admin_notification keeps its final retired form (20260916001024:
-- SECURITY DEFINER, service_role assert, content/priority/metadata
-- validation, safe action path) with one adaptation: the fan-out no
-- longer iterates profiles by role (this lineage has no profiles.role) —
-- it iterates private_api.admin_users, readable here because the
-- function runs with the owner's rights.
-- create_user_notification keeps its final retired form (20260622001719:
-- SECURITY INVOKER with an internal service_role-or-admin check) with
-- two adaptations: the admin check is private_api.is_current_admin(),
-- and the retired text-validation helper (not part of this lineage) is
-- inlined with the same limits, as is the safe-path helper check.

create or replace function public.create_admin_notification(
  p_type text default 'info',
  p_title text default 'Notificacao',
  p_message text default '',
  p_priority text default 'medium',
  p_icon text default null,
  p_action_url text default null,
  p_related_id uuid default null,
  p_related_type text default null,
  p_metadata jsonb default '{}'::jsonb,
  p_recipient_user_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_notification_id uuid;
  v_admin_user_id uuid;
  v_action_url text := nullif(btrim(coalesce(p_action_url, '')), '');
begin
  if coalesce((select auth.role()), '') <> 'service_role' then
    raise exception 'TRUSTED_SERVER_REQUIRED' using errcode = '42501';
  end if;
  if not public.is_safe_in_app_path(v_action_url) then
    raise exception 'UNSAFE_NOTIFICATION_ACTION_URL' using errcode = '22023';
  end if;
  if char_length(coalesce(p_title, '')) > 160
     or char_length(coalesce(p_message, '')) > 2000 then
    raise exception 'NOTIFICATION_CONTENT_TOO_LONG' using errcode = '22023';
  end if;
  if coalesce(p_priority, '') not in ('low', 'medium', 'high', 'urgent') then
    raise exception 'INVALID_NOTIFICATION_PRIORITY' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_metadata, '{}'::jsonb)) <> 'object' then
    raise exception 'NOTIFICATION_METADATA_MUST_BE_OBJECT' using errcode = '22023';
  end if;

  if p_recipient_user_id is not null then
    insert into public.admin_notifications (
      type, title, message, priority, icon, action_url,
      related_id, related_type, metadata, recipient_user_id
    ) values (
      p_type, p_title, p_message, p_priority, p_icon, v_action_url,
      p_related_id, p_related_type, coalesce(p_metadata, '{}'::jsonb),
      p_recipient_user_id
    )
    returning id into v_notification_id;
    return v_notification_id;
  end if;

  for v_admin_user_id in
    select user_id from private_api.admin_users
  loop
    insert into public.admin_notifications (
      type, title, message, priority, icon, action_url,
      related_id, related_type, metadata, recipient_user_id
    ) values (
      p_type, p_title, p_message, p_priority, p_icon, v_action_url,
      p_related_id, p_related_type, coalesce(p_metadata, '{}'::jsonb),
      v_admin_user_id
    )
    returning id into v_notification_id;
  end loop;

  return v_notification_id;
end;
$fn$;
revoke all on function public.create_admin_notification(text, text, text, text, text, text, uuid, text, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.create_admin_notification(text, text, text, text, text, text, uuid, text, jsonb, uuid)
  to service_role;

create or replace function public.create_user_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_message text,
  p_priority text default 'medium',
  p_action_url text default null,
  p_related_id uuid default null,
  p_related_type text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_notification_id uuid;
  v_type text := nullif(btrim(coalesce(p_type, '')), '');
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
  v_priority text := coalesce(nullif(btrim(coalesce(p_priority, '')), ''), 'medium');
  v_related_type text := nullif(btrim(coalesce(p_related_type, '')), '');
  v_action_url text := nullif(btrim(coalesce(p_action_url, '')), '');
  v_metadata jsonb := coalesce(p_metadata, '{}'::jsonb);
begin
  if coalesce((select auth.role()), '') <> 'service_role'
     and not (select private_api.is_current_admin()) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  if p_user_id is null
     or not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if v_type is null or char_length(v_type) > 80 then
    raise exception 'Invalid notification type' using errcode = '22023';
  end if;
  if v_title is null or char_length(v_title) > 160 then
    raise exception 'Invalid notification title' using errcode = '22023';
  end if;
  if v_message is not null and char_length(v_message) > 1000 then
    raise exception 'Invalid notification message' using errcode = '22023';
  end if;
  if v_related_type is not null and char_length(v_related_type) > 80 then
    raise exception 'Invalid notification related type' using errcode = '22023';
  end if;
  if v_priority not in ('low', 'medium', 'high', 'urgent') then
    raise exception 'Invalid notification priority' using errcode = '22023';
  end if;
  if not public.is_safe_in_app_path(v_action_url) then
    raise exception 'Invalid notification action URL' using errcode = '22023';
  end if;
  if jsonb_typeof(v_metadata) <> 'object' then
    raise exception 'Notification metadata must be an object' using errcode = '22023';
  end if;

  insert into public.user_notifications (
    user_id, type, title, message, priority,
    action_url, related_id, related_type, metadata
  ) values (
    p_user_id, v_type, v_title, v_message, v_priority,
    v_action_url, p_related_id, v_related_type, v_metadata
  )
  returning id into v_notification_id;

  return v_notification_id;
end;
$fn$;
revoke all on function public.create_user_notification(uuid, text, text, text, text, text, uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_user_notification(uuid, text, text, text, text, text, uuid, text, jsonb)
  to service_role;

comment on function public.create_admin_notification(text, text, text, text, text, text, uuid, text, jsonb, uuid) is
  'Service-role only: creates an admin notification for one admin or fans out to every admin in private_api.admin_users.';
comment on function public.create_user_notification(uuid, text, text, text, text, text, uuid, text, jsonb) is
  'Server-side customer notification creation (INVOKER; caller must be service_role or a current admin).';
notify pgrst, 'reload schema';
