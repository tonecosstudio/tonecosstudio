-- Notification center port (owner-approved 2026-12-15): the admin
-- read-state RPCs (mark_notification_read, mark_all_notifications_read).
-- Final retired form (20260615134127): SECURITY INVOKER, scoped to rows
-- addressed to the caller (recipient_user_id = auth.uid()) — they run on
-- the column-scoped grant (is_read, read_at, updated_at) and the own-row
-- update policy of the admin table migration. The SECURITY INVOKER
-- clause is declared explicitly in the statement: the stage-7 audit
-- determines the mode from the lineage, and an undeclared mode re-arms
-- its "could not be determined" finding.

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  update public.admin_notifications
  set
    is_read = true,
    read_at = now(),
    updated_at = now()
  where id = p_notification_id
    and recipient_user_id = (select auth.uid());
end;
$fn$;
revoke all on function public.mark_notification_read(uuid)
  from public, anon, authenticated;
grant execute on function public.mark_notification_read(uuid)
  to authenticated, service_role;

create or replace function public.mark_all_notifications_read()
returns void
language plpgsql
security invoker
set search_path = ''
as $fn$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  update public.admin_notifications
  set
    is_read = true,
    read_at = now(),
    updated_at = now()
  where recipient_user_id = (select auth.uid())
    and is_read = false;
end;
$fn$;
revoke all on function public.mark_all_notifications_read()
  from public, anon, authenticated;
grant execute on function public.mark_all_notifications_read()
  to authenticated, service_role;

comment on function public.mark_notification_read(uuid) is
  'Marks one admin notification addressed to the caller as read (INVOKER, recipient scoped).';
comment on function public.mark_all_notifications_read() is
  'Marks all admin notifications addressed to the caller as read (INVOKER, recipient scoped).';
notify pgrst, 'reload schema';
