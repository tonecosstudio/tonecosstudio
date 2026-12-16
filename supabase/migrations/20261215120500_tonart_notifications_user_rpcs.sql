-- Notification center port (owner-approved 2026-12-15): the customer
-- read-state RPCs the notification-center-service already calls
-- (mark_user_notification_read, mark_all_user_notifications_read,
-- delete_user_notification). Final retired form (20260615134127):
-- SECURITY INVOKER, scoped to the caller's own rows — they run on the
-- column-scoped grant and the own-row policies of the user table
-- migration. Adapted to the November lineage mold: explicit SECURITY
-- INVOKER clause, search_path = '' with qualified object names, and
-- revoke-all-first execute grants.

create or replace function public.mark_user_notification_read(p_notification_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  update public.user_notifications
  set
    is_read = true,
    read_at = coalesce(read_at, now())
  where id = p_notification_id
    and user_id = (select auth.uid());
end;
$fn$;
revoke all on function public.mark_user_notification_read(uuid)
  from public, anon, authenticated;
grant execute on function public.mark_user_notification_read(uuid)
  to authenticated, service_role;

create or replace function public.mark_all_user_notifications_read()
returns integer
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_count integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  update public.user_notifications
  set
    is_read = true,
    read_at = coalesce(read_at, now())
  where user_id = (select auth.uid())
    and is_read = false;

  get diagnostics v_count = row_count;
  return v_count;
end;
$fn$;
revoke all on function public.mark_all_user_notifications_read()
  from public, anon, authenticated;
grant execute on function public.mark_all_user_notifications_read()
  to authenticated, service_role;

create or replace function public.delete_user_notification(p_notification_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  delete from public.user_notifications
  where id = p_notification_id
    and user_id = (select auth.uid());
end;
$fn$;
revoke all on function public.delete_user_notification(uuid)
  from public, anon, authenticated;
grant execute on function public.delete_user_notification(uuid)
  to authenticated, service_role;

comment on function public.mark_user_notification_read(uuid) is
  'Marks one of the caller''s own notifications as read (INVOKER, own-row scoped).';
comment on function public.mark_all_user_notifications_read() is
  'Marks all of the caller''s own notifications as read; returns how many changed.';
comment on function public.delete_user_notification(uuid) is
  'Deletes one of the caller''s own notifications (INVOKER, own-row scoped).';
notify pgrst, 'reload schema';
