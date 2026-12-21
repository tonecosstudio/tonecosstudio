// Pricing read authority audit.
//
// Decision record (2026-12-15) — read this before removing any file named
// by this audit: a file named here is a retention signal, and removing it
// requires reconciling this audit in the same commit.
//
// Why this audit was narrowed (SITE-PRICING-AUDIT-DESENHO-2026-12-15.md,
// option B): the B3 cleanup wave (commit eef57a5b) removed two client
// wrappers that this audit used to require as mandatory owners —
// purchase-modes-read-service.ts and collections-for-bulk-assign-service.ts
// — without reconciling this audit in the same commit. Both wrappers were
// proven dead code (zero production consumers; only their own contract
// tests imported them), so the fix narrows the audit instead of restoring
// dead code:
// - Purchase modes: the canonical owner is the admin pricing snapshot
//   service, already guarded below; the wrapper requirement was removed.
// - Bulk assign: every server-side check (migration + edge allowlist)
//   stays, because the RPC is live and callable through service_role. The
//   client requirement became a conditional guard: if a client service
//   for admin_get_collections_for_bulk_assign exists, it must call the RPC
//   through callAdminRpc, must not read tables directly, and must carry a
//   contract test with the RPC name and a fail-closed regression. If no
//   client exists, the guard passes silently — the boundary stays armed
//   for the day a bulk-assign screen is built, without forcing dead code
//   to be kept today.
//
// Decision record (2026-12-15, SITE-PRICING-AUDIT-ARBITRAGEM-2026-12-15.md,
// branch 2) — this supersedes the option-B retention of the two migration
// checks: the migrations
// 20260916121355_expand_admin_pricing_snapshot_configuration.sql and
// 20260916122121_admin_bulk_assign_collections_snapshot.sql belong to the
// retired generation-1 lineage and were never applied to this database.
// Proof pointers:
// - ALINHA-2 archive manifesto verdict: NUNCA_APLICADO for both files (one
//   net object each, zero present in the live database); the files live in
//   supabase/migrations-archive/geracao-anterior-2026/ since commit 081ea73d.
// - Live probes (2026-12-15): the PostgREST OpenAPI exposes no
//   /rpc/admin_get_pricing_tiers_snapshot or
//   /rpc/admin_get_collections_for_bulk_assign path, and direct probes of
//   both RPCs returned 404 PGRST202 while a known-live RPC control returned
//   403 — absence, not a permission artifact.
// - The tables those migrations read (public.pricing_tiers,
//   public.purchase_modes, public.collection_tier_assignments) do not exist
//   in the live database.
// Restoring the files would falsify the lineage (they would re-enter as
// pending migrations creating RPCs over tables this database never had), so
// the stale expectation was removed from this audit instead. Every live-code
// guard stays: canonical snapshot-service ownership, the conditional
// bulk-assign client guard, the edge allowlist for both RPC names, the
// contract tests, and the legacy purchase-modes prohibition.
// Retention signal (mirrors the rule at the top of this file): if a
// migration creating admin_get_pricing_tiers_snapshot or
// admin_get_collections_for_bulk_assign ever enters supabase/migrations/ in
// THIS lineage, the migration checks removed here must be restored in the
// same commit.
//
// Decision record (2026-12-20, onda GitHub do site, frente T1-CONFLITO) —
// this supersedes the 2026-12-15 option-B retention of the edge-allowlist
// requirement for admin_get_collections_for_bulk_assign ONLY (the
// requirement for admin_get_pricing_tiers_snapshot is untouched: that RPC
// is live, has a canonical caller, and stays in the allowlist). The
// gateway T1 act removed the name from the admin-rpc allowlist and this
// audit was reconciled in the same PR, on triple proof that the RPC is a
// fossil in this lineage:
// - Zero callers in the entire repository (src/, apps/ — including the
//   collector host —, scripts/, supabase/functions/); the only occurrences
//   of the name are this audit itself and the archived generation-1
//   migration in supabase/migrations-archive/geracao-anterior-2026/,
//   already proven NUNCA_APLICADO by the 2026-12-15 arbitragem above.
// - The function does not exist in the restored production schema
//   (pg_proc probe for '%bulk_assign%' / '%collections_for_bulk%' on the
//   current Supabase project returned zero rows).
// - The name is not among the 32 governing names of the gateway stack's
//   final allowlist (SITE-GATEWAY-P10-EXEC-ROTEIRO-2026-12-17.md §0.1).
// What stays armed: the conditional bulk-assign client guard below (if a
// client service for this RPC is ever built, it must call through
// callAdminRpc with its contract test) and the retention signal above (if
// a migration ever creates this RPC in supabase/migrations/, the allowlist
// requirement removed here must be restored in the same commit).
// Decision record (2026-12-20, onda GitHub do site, frente P1) — this
// supersedes the 2026-12-15 retention of the snapshot-service guards
// and of the edge-allowlist requirement for
// admin_get_pricing_tiers_snapshot ONLY (the requirement for
// admin_get_collections_for_bulk_assign is untouched by this record;
// the conditional bulk-assign client guard and the legacy
// purchase-modes prohibition below stay armed). The gateway P1 act
// removed the two pricing read services, their contract tests and the
// RPC name from the admin-rpc allowlist, and this audit is reconciled
// in the same PR, on triple proof that the RPC is a fossil in this
// lineage:
// - Zero callers after the P1 act: the canonical snapshot service was
//   the only caller of the RPC and the pricing tier read service its
//   only consumer (SITE-EDGE-FOSSEIS-CONFERENCIA-2026-12-16.md); both
//   are removed by the act, and the five P1 names have zero
//   occurrences left in src/ and supabase/functions/ (measured by the
//   P1 act, ONDA-P1-2026-12-20.md).
// - The function does not exist in the production schema: the
//   2026-12-15 probes recorded above (PostgREST 404 PGRST202 for
//   /rpc/admin_get_pricing_tiers_snapshot against a 403 live control;
//   public.pricing_tiers, public.purchase_modes and
//   public.collection_tier_assignments absent) hold for the restored
//   project, which is this same lineage restored (83/83 ledger
//   migrations; the generation-1 migration that would create the RPC
//   stays archived and NUNCA_APLICADO), and a pg_proc probe for
//   '%pricing_tiers_snapshot%' on the restored project returned zero
//   rows.
// - The name is not among the 32 governing names of the gateway
//   stack's final allowlist (SITE-GATEWAY-P10-EXEC-ROTEIRO-2026-12-17.md
//   §0.1); the P1 stage of the stack trajectory is 100 -> 95 with it
//   removed.
// What stays armed: the retention signal above (if a migration ever
// creates this RPC in supabase/migrations/, the guards removed here —
// canonical snapshot-service ownership, the two contract tests and the
// allowlist requirement — must be restored in the same commit), the
// conditional bulk-assign client guard, and the prohibition on
// restoring the legacy purchase-modes service.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BULK_ASSIGN_SERVICE = path.join(
  ROOT,
  "src",
  "services",
  "admin",
  "catalog",
  "collections-for-bulk-assign-service.ts",
);
const LEGACY_PURCHASE_MODES_SERVICE = path.join(
  ROOT,
  "src",
  "services",
  "payments",
  "purchase-modes-service.ts",
);
const BULK_ASSIGN_TEST = path.join(
  ROOT,
  "src",
  "services",
  "admin",
  "catalog",
  "collections-for-bulk-assign-service.test.ts",
);

const failures = [];

function requireMatch(source, pattern, message) {
  if (!pattern.test(source)) failures.push(message);
}

function forbidMatch(source, pattern, message) {
  if (pattern.test(source)) failures.push(message);
}

// Conditional bulk-assign client (see the decision record in the header):
// the client is optional today, so its sources load only when present and
// the client checks below run only when the service file exists.
const bulkAssignServiceExists = existsSync(BULK_ASSIGN_SERVICE);
const bulkAssignSource = bulkAssignServiceExists
  ? readFileSync(BULK_ASSIGN_SERVICE, "utf8")
  : "";
const bulkAssignTestExists = existsSync(BULK_ASSIGN_TEST);
const bulkAssignTestSource = bulkAssignTestExists
  ? readFileSync(BULK_ASSIGN_TEST, "utf8")
  : "";

if (existsSync(LEGACY_PURCHASE_MODES_SERVICE)) {
  failures.push(
    "Legacy browser purchase-modes-service.ts must not be restored; admin purchase modes belong behind the canonical pricing snapshot",
  );
}

// Conditional guard: a bulk-assign client, when one exists, must stay
// behind the canonical admin RPC boundary and carry its contract test.
if (bulkAssignServiceExists) {
  requireMatch(
    bulkAssignSource,
    /callAdminRpc<[^>]+>\(\s*["']admin_get_collections_for_bulk_assign["']/,
    "Bulk collection assignment reads must use admin_get_collections_for_bulk_assign through callAdminRpc",
  );
  forbidMatch(
    bulkAssignSource,
    /@\/integrations\/supabase\/client|\.from\s*\(/,
    "Bulk collection assignment reads must not access Supabase tables directly from the browser client",
  );
  if (!bulkAssignTestExists) {
    failures.push(
      `Bulk collection assignment client exists but its contract test is missing: ${path.relative(ROOT, BULK_ASSIGN_TEST)}`,
    );
  } else {
    requireMatch(
      bulkAssignTestSource,
      /admin_get_collections_for_bulk_assign/,
      "Bulk collection assignment snapshot test must verify the canonical RPC name",
    );
    requireMatch(
      bulkAssignTestSource,
      /falha fechado|fail[- ]closed/i,
      "Bulk collection assignment snapshot test must retain an invalid-payload fail-closed regression",
    );
  }
}

if (failures.length > 0) {
  console.error("Pricing read authority audit failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Pricing read authority audit passed.");
