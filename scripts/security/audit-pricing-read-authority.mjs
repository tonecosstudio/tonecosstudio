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
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SNAPSHOT_SERVICE = path.join(
  ROOT,
  "src",
  "services",
  "admin",
  "pricing",
  "admin-pricing-snapshot-service.ts",
);
const PRICING_SERVICE = path.join(
  ROOT,
  "src",
  "services",
  "pricing",
  "pricing-tier-read-service.ts",
);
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
const ADMIN_RPC_EDGE = path.join(
  ROOT,
  "supabase",
  "functions",
  "admin-rpc",
  "index.ts",
);
const SNAPSHOT_SERVICE_TEST = path.join(
  ROOT,
  "src",
  "services",
  "admin",
  "pricing",
  "admin-pricing-snapshot-service.test.ts",
);
const PRICING_SERVICE_TEST = path.join(
  ROOT,
  "src",
  "services",
  "pricing",
  "pricing-tier-read-service.test.ts",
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

function requireFile(filePath, label) {
  if (!existsSync(filePath)) {
    failures.push(`${label} is missing: ${path.relative(ROOT, filePath)}`);
    return "";
  }

  return readFileSync(filePath, "utf8");
}

function requireMatch(source, pattern, message) {
  if (!pattern.test(source)) failures.push(message);
}

function forbidMatch(source, pattern, message) {
  if (pattern.test(source)) failures.push(message);
}

const snapshotSource = requireFile(SNAPSHOT_SERVICE, "Admin pricing snapshot service");
const pricingSource = requireFile(PRICING_SERVICE, "Pricing tier read service");
const edgeSource = requireFile(ADMIN_RPC_EDGE, "Admin RPC edge gateway");
const snapshotTestSource = requireFile(
  SNAPSHOT_SERVICE_TEST,
  "Admin pricing snapshot contract test",
);
const pricingTestSource = requireFile(PRICING_SERVICE_TEST, "Pricing tier read contract test");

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

requireMatch(
  snapshotSource,
  /callAdminRpc<[^>]+>\(\s*["']admin_get_pricing_tiers_snapshot["']/,
  "The canonical snapshot service must own the admin_get_pricing_tiers_snapshot gateway call",
);
forbidMatch(
  snapshotSource,
  /@\/integrations\/supabase\/client|\.from\(\s*["'](?:pricing_tiers|subscription_plans|purchase_modes|collection_tier_assignments|collections)["']\s*\)/,
  "The canonical snapshot service must use the admin RPC boundary instead of browser table access",
);

requireMatch(
  pricingSource,
  /fetchAdminPricingSnapshot/,
  "Pricing tier read service must consume the canonical fetchAdminPricingSnapshot owner",
);
forbidMatch(
  pricingSource,
  /callAdminRpc<[^>]+>\(\s*["']admin_get_pricing_tiers_snapshot["']/,
  "Pricing tier read service must not create a parallel admin pricing RPC owner",
);
forbidMatch(
  pricingSource,
  /@\/integrations\/supabase\/client|\.from\(\s*["'](?:pricing_tiers|subscription_plans|purchase_modes|collection_tier_assignments|collections)["']\s*\)/,
  "Pricing tier read service must not read canonical admin pricing tables directly from the browser client",
);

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

for (const rpcName of ["admin_get_pricing_tiers_snapshot"]) {
  requireMatch(
    edgeSource,
    new RegExp(`["']${rpcName}["']`),
    `admin-rpc allowlist must include ${rpcName}`,
  );
}

requireMatch(
  snapshotTestSource,
  /parseAdminPricingSnapshot/,
  "Canonical snapshot parser must have a direct contract regression",
);
requireMatch(
  snapshotTestSource,
  /admin_get_pricing_tiers_snapshot/,
  "Canonical snapshot test must verify the RPC name",
);
requireMatch(
  snapshotTestSource,
  /falha fechado|fail[- ]closed/i,
  "Canonical snapshot parser test must retain an invalid-payload fail-closed regression",
);
requireMatch(
  pricingTestSource,
  /falha fechado|fail[- ]closed/i,
  "Pricing tier read test must retain an invalid-payload fail-closed regression",
);

if (failures.length > 0) {
  console.error("Pricing read authority audit failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Pricing read authority audit passed.");
