-- Notification center port (owner-approved 2026-12-15): admin
-- operations RPCs.
-- admin_delete_notification keeps its final retired form (20260622064140:
-- SECURITY DEFINER with no internal assert, reachable only with
-- EXECUTE service_role-only — the admin-rpc Edge gateway dispatches it
-- with a service-role client after its own admin assertion). The retired
-- file's global ALTER DEFAULT PRIVILEGES change is deliberately NOT
-- ported (design item C6): per-function revokes are sufficient.
-- admin_insert_user_notification keeps its retired form (20260525055000:
-- SECURITY DEFINER) with the retired assert_admin_access() replaced by
-- (service_role OR private_api.is_current_admin()) and the retired
-- text-validation helper inlined with the same limits.

create or replace function public.admin_delete_notification(p_notification_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_result_id uuid;
begin
  delete from public.admin_notifications
  where id = p_notification_id
  returning id into v_result_id;

  if v_result_id is null then
    raise exception 'Notification not found' using errcode = 'P0002';
  end if;

  return v_result_id;
end;
$fn$;
revoke all on function public.admin_delete_notification(uuid)
  from public, anon, authenticated;
grant execute on function public.admin_delete_notification(uuid)
  to service_role;

create or replace function public.admin_insert_user_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_message text,
  p_related_id uuid default null,
  p_related_type text default null,
  p_priority text default 'medium'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_notification_id uuid;
  v_type text := nullif(btrim(coalesce(p_type, '')), '');
  v_title text := nullif(btrim(coalesce(p_title, '')), '');
  v_message text := nullif(btrim(coalesce(p_message, '')), '');
  v_related_type text := nullif(btrim(coalesce(p_related_type, '')), '');
  v_priority text := coalesce(nullif(btrim(coalesce(p_priority, '')), ''), 'medium');
begin
  if coalesce((select auth.role()), '') <> 'service_role'
     and not (select private_api.is_current_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'User is required' using errcode = '22023';
  end if;
  if v_type is null or char_length(v_type) > 80 then
    raise exception 'Invalid notification type' using errcode = '22023';
  end if;
  if v_title is null or char_length(v_title) > 160 then
    raise exception 'Invalid notification title' using errcode = '22023';
  end if;
  if v_message is null or char_length(v_message) > 1000 then
    raise exception 'Invalid notification message' using errcode = '22023';
  end if;
  if v_related_type is not null and char_length(v_related_type) > 80 then
    raise exception 'Invalid related type' using errcode = '22023';
  end if;
  if v_priority not in ('low', 'medium', 'high', 'urgent') then
    raise exception 'Invalid notification priority' using errcode = '22023';
  end if;

  insert into public.user_notifications (
    user_id, type, title, message,
    related_id, related_type, priority, is_read, created_at
  ) values (
    p_user_id, v_type, v_title, v_message,
    p_related_id, v_related_type, v_priority, false, now()
  )
  returning id into v_notification_id;

  return v_notification_id;
end;
$fn$;
revoke all on function public.admin_insert_user_notification(uuid, text, text, text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_insert_user_notification(uuid, text, text, text, uuid, text, text)
  to service_role;

comment on function public.admin_delete_notification(uuid) is
  'Admin notification deletion; service_role-only, dispatched by the admin-rpc gateway after its admin assertion.';
comment on function public.admin_insert_user_notification(uuid, text, text, text, uuid, text, text) is
  'Creates a customer notification from a trusted admin/server context (used by the update-delivery-status Edge Function).';
notify pgrst, 'reload schema';
