-- Collector dashboard EXECUTE grant hardening (security audit finding N2).
-- public.tonart_collector_agent_dashboard() was created in
-- 20261209131841_tonart_collector_dashboard_single_pass.sql without
-- revoking the default EXECUTE grant to PUBLIC, the only function in the
-- active lineage missing the repo-standard revoke-all step. The exposure
-- is contained (the function is INVOKER with search_path='' and its
-- source tables are admin-only via RLS, so a non-admin caller receives
-- only zeroed aggregates), but the grant deviates from the project
-- pattern and is corrected here.
-- The only caller is the tonart-collector-agent Edge Function, which
-- invokes this RPC through the service-role client
-- (supabase/functions/tonart-collector-agent/index.ts, getServiceClient).
-- No browser, anon or authenticated caller exists, so EXECUTE is
-- restricted to service_role, mirroring public.record_security_event
-- (20261116080000).
-- Rollback: GRANT EXECUTE ON FUNCTION
--   public.tonart_collector_agent_dashboard() TO PUBLIC;
BEGIN;

REVOKE ALL ON FUNCTION public.tonart_collector_agent_dashboard()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tonart_collector_agent_dashboard()
  TO service_role;

COMMENT ON FUNCTION public.tonart_collector_agent_dashboard() IS
  'Service-role-only collector dashboard aggregates for the tonart-collector-agent Edge Function.';

NOTIFY pgrst, 'reload schema';
COMMIT;
