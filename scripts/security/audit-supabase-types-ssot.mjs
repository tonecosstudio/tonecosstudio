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

// Whitespace-collapsed copy for checks whose target the generator may break
// across lines (see the cycle_status re-anchor note below).
const flatSource = source.replace(/\s+/g, " ");

function requireFlatMatch(pattern, message) {
  if (!pattern.test(flatSource)) failures.push(message);
}

// Returns the `{ ... }` block whose opening brace sits at openBraceIndex,
// or "" when the braces never balance.
function extractObjectBlock(text, openBraceIndex) {
  let depth = 0;
  for (let i = openBraceIndex; i < text.length; i += 1) {
    if (text[i] === "{") depth += 1;
    else if (text[i] === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(openBraceIndex, i + 1);
    }
  }
  return "";
}

// The `Row: { ... }` block of one Tables entry, or "" when either level is
// absent. Lets a table contract be verified inside the table's own Row,
// independent of field order or of sibling entries elsewhere in the file.
function tableRowBlock(tableName) {
  const tableMatch = new RegExp(`\\b${tableName}:\\s*\\{`).exec(source);
  if (!tableMatch) return "";
  const tableBlock = extractObjectBlock(
    source,
    tableMatch.index + tableMatch[0].length - 1,
  );
  const rowMatch = /\bRow:\s*\{/.exec(tableBlock);
  if (!rowMatch) return "";
  return extractObjectBlock(
    tableBlock,
    rowMatch.index + rowMatch[0].length - 1,
  );
}

// Canonical signals generated from Supabase project rgsgxrkesreefxttwzlx on 2026-12-15.
// This is deliberately a contract guard, not a hand-maintained replacement for `supabase gen types`.
// Re-anchored 2026-12-15: the previous anchor (retired project pdytjhtjlxvbbeuxgnms,
// PostgREST 14.5, signals dated 2026-09-16) protected a types file generated from a
// dead schema. Every required signal below names an object whose absence breaks a
// live path: the public catalog, the commercial quote intake, the Coins ledger,
// the notifications subsystem (ported 2026-12-15), subscription plans, or the
// production cycle enum. types.ts is the single types SSOT (tonecos-mvp.types.ts
// was absorbed into it).
// Re-anchored 2026-12-16 for the supabase CLI 3.6.0 representation, with the
// signals' strength over content unchanged: the CLI breaks long enum unions
// across lines, so the cycle_status signal now matches against a
// whitespace-collapsed copy (the 'sales' -> 'production' adjacency it guards
// is unchanged); and it folds the former standalone public_catalog_model_json
// entry into public_catalog_models as a computed field, so the catalog table
// contract is now verified inside the table's own Row block (slug +
// search_normalized, any field order) instead of relying on a second
// search_normalized occurrence in that extinct entry. Both re-anchored
// signals accept the previous one-line representation as well.
requireMatch(
  /PostgrestVersion:\s*["']14\.18["']/,
  "Generated Supabase types are stale: expected PostgREST 14.18 from the canonical project",
);
const publicCatalogModelsRow = tableRowBlock("public_catalog_models");
if (
  !/\bslug:\s*string;/.test(publicCatalogModelsRow) ||
  !/\bsearch_normalized:\s*string;/.test(publicCatalogModelsRow)
) {
  failures.push(
    "Generated Supabase types are missing the public_catalog_models table contract",
  );
}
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
requireFlatMatch(
  /\bcycle_status:\s*(?:\|\s*)?["']sales["']\s*\|\s*["']production["']/,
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
    "Regenerate src/integrations/supabase/types.ts from canonical Supabase project rgsgxrkesreefxttwzlx (supabase gen types typescript --project-id rgsgxrkesreefxttwzlx --schema public); do not patch generated types or add schema casts to bypass this gate.",
  );
  process.exit(1);
}

console.log("Supabase generated types SSOT audit passed.");
