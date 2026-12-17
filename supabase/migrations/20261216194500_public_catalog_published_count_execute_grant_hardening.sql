-- Published-count EXECUTE grant hardening (follow-up to
-- 20261216193000_public_catalog_preview_leak_hardening).
--
-- 20261216193000 created public.public_catalog_published_count() with
-- `grant execute ... to authenticated` only, but never revoked the
-- default EXECUTE grant to PUBLIC that PostgreSQL attaches to every new
-- function -- and the project's default privileges also left an explicit
-- grant to anon. Measured live ACL after that migration (pg_proc,
-- 2026-12-16): {=X/postgres, postgres=X/postgres, anon=X/postgres,
-- authenticated=X/postgres, service_role=X/postgres} -- so anyone
-- holding the publishable key (which ships in the browser by design)
-- can call the count RPC as anon, against the recorded design (the only
-- caller is the admin analytics service, authenticated; see
-- docs/CATALOGO-PUBLICO-ARQUITETURA-E-CARGA.md section 5).
--
-- The exposure is a single scalar -- the published-model count, which
-- the public sitemap already exposes slug by slug -- but the grant
-- deviates from the design and is corrected here, at the source.
--
-- Revoking from anon alone is NOT enough: the `=X` PUBLIC entry covers
-- anon by inheritance, so PUBLIC is revoked too. authenticated (the
-- designed caller) and service_role keep EXECUTE; the explicit
-- re-grant below makes the end state independent of whatever grants
-- the function happens to carry, so this migration is idempotent and
-- safe to re-run.
--
-- public_catalog_sitemap_slugs() is deliberately NOT touched: its anon
-- grant is by design (the release sitemap generator calls it with the
-- publishable key).
--
-- Authorship rule recorded with this fix: every future migration that
-- creates a function must check the resulting ACL after apply --
-- EXECUTE to PUBLIC is PostgreSQL's silent default, not a decision.
--
-- Rollback: GRANT EXECUTE ON FUNCTION
--   public.public_catalog_published_count() TO PUBLIC, anon;
BEGIN;

REVOKE EXECUTE ON FUNCTION public.public_catalog_published_count()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.public_catalog_published_count()
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
