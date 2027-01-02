// Autoridade de leitura dos preços do admin.
//
// Até 23/12/2026 esta auditoria exigia dois serviços do painel original
// (admin-pricing-snapshot-service e pricing-tier-read-service). Eles liam
// tabelas que nunca existiram no banco em uso (pricing_tiers, purchase_modes e
// collection_tier_assignments) e saíram com aquele painel. O que continua
// valendo, e agora para o código todo: o navegador nunca lê essas tabelas
// direto, e as RPCs de preço ficam atrás do gateway admin-rpc.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const TABLE_READ =
  /\.from\(\s*["'](?:pricing_tiers|purchase_modes|collection_tier_assignments)["']/;
const RPCS = [
  "admin_get_pricing_tiers_snapshot",
  "admin_get_collections_for_bulk_assign",
];

const failures = [];
const sources = readdirSync(path.join(ROOT, "src"), {
  recursive: true,
  encoding: "utf8",
}).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));

for (const file of sources) {
  const source = readFileSync(path.join(ROOT, "src", file), "utf8");
  if (TABLE_READ.test(source)) {
    failures.push(`src/${file}: leitura direta de tabela de preço do admin`);
  }
  for (const rpc of RPCS) {
    if (new RegExp(`\\.rpc\\(\\s*["']${rpc}["']`).test(source)) {
      failures.push(`src/${file}: ${rpc} só pode ser chamada por callAdminRpc`);
    }
  }
}

const gateway = readFileSync(
  path.join(ROOT, "supabase", "functions", "admin-rpc", "index.ts"),
  "utf8",
);
for (const rpc of RPCS) {
  if (!new RegExp(`["']${rpc}["']`).test(gateway)) {
    failures.push(`admin-rpc: falta ${rpc} na lista de RPCs permitidas`);
  }
}

if (failures.length > 0) {
  console.error("Pricing read authority audit failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("Pricing read authority audit passed.");
