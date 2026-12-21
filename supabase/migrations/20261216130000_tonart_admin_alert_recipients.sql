-- Admin alert recipients derived from the canonical admin authority
-- (2026-12-16). The three role-based alert flows in the Edge Functions
-- (cron error alert in _shared/cron-logger.ts, the partial-failure alert in
-- cron-create-deliveries, and the daily digest in send-alert-digest) select
-- their recipients from public.profiles filtered by a `role` column that
-- does not exist in the live schema, so every alert dies silently (or, in
-- the digest, with a 500 before any send). The canonical administrator
-- authority is private_api.admin_users -- the same set the admin panel and
-- the tonart_admin_profiles_directory already govern by.
-- This migration exposes exactly that set to the service role as an RPC:
-- the private_api implementation joins admin_users to profiles, and the
-- public wrapper follows the directory pattern. Access is by grant only:
-- the callers are service-role crons (no auth.uid()), so there is no
-- in-function admin guard; anon and authenticated cannot execute either
-- function. No column is added to profiles and admin_users is untouched.
begin;

create or replace function private_api.tonart_admin_alert_recipients()
returns table (user_id uuid, email text, full_name text)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.id, p.email, p.full_name
    from private_api.admin_users a
    join public.profiles p on p.id = a.user_id
   where p.email is not null and btrim(p.email) <> '';
$function$;

revoke all on function private_api.tonart_admin_alert_recipients()
  from public, anon, authenticated;
grant execute on function private_api.tonart_admin_alert_recipients()
  to service_role;

create or replace function public.tonart_admin_alert_recipients()
returns table (user_id uuid, email text, full_name text)
language sql
stable
security invoker
set search_path = ''
as $function$
  select * from private_api.tonart_admin_alert_recipients();
$function$;

revoke all on function public.tonart_admin_alert_recipients()
  from public, anon, authenticated;
grant execute on function public.tonart_admin_alert_recipients()
  to service_role;

comment on function public.tonart_admin_alert_recipients() is
  'Admin alert recipients (user_id, email, full_name) derived from private_api.admin_users. Service role only; used by the cron alert and digest Edge Functions.';

notify pgrst, 'reload schema';
commit;
