-- Notification center port (owner-approved 2026-12-15): the
-- is_safe_in_app_path helper from the retired 20260524000001, so stored
-- notification click targets cannot become open redirects or script
-- URLs. Adapted to the November lineage mold: search_path = '' and
-- explicit execute grants (the retired form relied on default PUBLIC
-- execute; here EXECUTE is revoked from public/anon and granted only to
-- authenticated and service_role, per the port design).

create or replace function public.is_safe_in_app_path(p_path text)
returns boolean
language sql
immutable
set search_path = ''
as $fn$
  select
    p_path is null
    or (
      char_length(p_path) <= 2048
      and left(p_path, 1) = '/'
      and left(p_path, 2) <> '//'
      and p_path !~ '[[:cntrl:]]'
    );
$fn$;
revoke all on function public.is_safe_in_app_path(text) from public, anon;
grant execute on function public.is_safe_in_app_path(text) to authenticated, service_role;

comment on function public.is_safe_in_app_path(text) is
  'Validates internal app paths used as notification action URLs';
notify pgrst, 'reload schema';
