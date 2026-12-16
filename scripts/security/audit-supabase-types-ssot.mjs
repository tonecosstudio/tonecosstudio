import { readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const TYPES_PATH = path.join(ROOT, "src", "integrations", "supabase", "types.ts");
const source = readFileSync(TYPES_PATH, "utf8");

const failures = [];

function requireMatch(pattern, message) {
  if (!pattern.test(source)) failures.push(message);
}

function forbidMatch(pattern, message) {
  if (pattern.test(source)) failures.push(message);
}

// Canonical signals generated from Supabase project icmtmaakjucmuzxnofkd on 2026-12-15.
// This is deliberately a contract guard, not a hand-maintained replacement for `supabase gen types`.
// Re-anchored 2026-12-15: the previous anchor (retired project pdytjhtjlxvbbeuxgnms,
// PostgREST 14.5, signals dated 2026-09-16) protected a types file generated from a
// dead schema. Every required signal below names an object whose absence breaks a
// live path: the public catalog, the commercial quote intake, the Coins ledger,
// the notifications subsystem (ported 2026-12-15), subscription plans, or the
// production cycle enum. types.ts is the single types SSOT (tonecos-mvp.types.ts
// was absorbed into it).
requireMatch(
  /PostgrestVersion:\s*["']14\.18["']/,
  "Generated Supabase types are stale: expected PostgREST 14.18 from the canonical project",
);
requireMatch(
  /\bpublic_catalog_models:\s*\{[\s\S]*?Row:\s*\{[\s\S]*?\bslug:\s*string;[\s\S]*?\bsearch_normalized:\s*string;/,
  "Generated Supabase types are missing the public_catalog_models table contract",
);
requireMatch(
  /\bsubmit_catalog_quote_request:\s*\{[\s\S]*?Args:\s*\{[\s\S]*?\bp_models:\s*Json;/,
  "Generated Supabase types are missing the commercial quote intake RPC (submit_catalog_quote_request)",
);
requireMatch(
  /\btonecos_coin_entries:\s*\{[\s\S]*?Row:\s*\{[\s\S]*?\bdelta:\s*number;[\s\S]*?\breference_key:\s*string;/,
  "Generated Supabase types are missing the Coins ledger table (tonecos_coin_entries)",
);
requireMatch(
  /\buser_notifications:\s*\{[\s\S]*?Row:\s*\{[\s\S]*?\bis_read:\s*boolean;/,
  "Generated Supabase types are missing the notifications table (user_notifications)",
);
requireMatch(
  /\bcreate_admin_notification:\s*\{/,
  "Generated Supabase types are missing the notifications create RPC (create_admin_notification)",
);
requireMatch(
  /\bsubscription_plans:\s*\{[\s\S]*?Row:\s*\{[\s\S]*?\bpricing_tier_id:\s*string\s*\|\s*null;/,
  "Generated Supabase types are missing subscription_plans.pricing_tier_id",
);
requireMatch(
  /\bcycle_status:\s*["']sales["']\s*\|\s*["']production["']/,
  "Generated Supabase types are missing the live cycle_status enum (with 'production')",
);

forbidMatch(
  /PostgrestVersion:\s*["']14\.5["']/,
  "Generated Supabase types still carry the retired project PostgREST version (14.5)",
);
forbidMatch(
  /\bpurchase_modes:\s*\{/,
  "Generated Supabase types still contain removed purchase_modes table",
);
forbidMatch(
  /\bpricing_tiers:\s*\{/,
  "Generated Supabase types still contain removed pricing_tiers table",
);
forbidMatch(
  /\bpricing_tiers_with_plans:\s*\{/,
  "Generated Supabase types still contain removed pricing_tiers_with_plans view",
);
forbidMatch(
  /\bpricing_tier_stats:\s*\{/,
  "Generated Supabase types still contain removed pricing_tier_stats view",
);
forbidMatch(
  /\buser_role:\s*["']/,
  "Generated Supabase types still contain removed user_role enum",
);
forbidMatch(
  /\bsubscription_credit_/,
  "Generated Supabase types still contain the removed subscription_credit_* family",
);

if (failures.length > 0) {
  console.error("Supabase generated types SSOT audit failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  console.error(
    "Regenerate src/integrations/supabase/types.ts from canonical Supabase project icmtmaakjucmuzxnofkd (supabase gen types typescript --project-id icmtmaakjucmuzxnofkd --schema public); do not patch generated types or add schema casts to bypass this gate.",
  );
  process.exit(1);
}

console.log("Supabase generated types SSOT audit passed.");
