// Commercial authority audit.
//
// Decision record — read this before removing any file named by this
// audit: a file named here is a retention signal, and removing it
// requires reconciling this audit in the same commit.
//
// Subscription-credit guards — RETIRED (owner decision, 2026-12-16).
// This audit once carried guards specific to the subscription-credit
// subsystem: two negative EXECUTE guards
// (activate_subscription_credit_for_current_user in
// unsafeAuthenticatedMutationRpcs, cancel_subscription_credit_with_refund
// in misleadingFinancialMutationRpcs) and two balance-binding checks
// gated on a subsystem-presence anchor. That subsystem belonged
// entirely to the retired generation archived by ALINHA-2 (source file
// 20260525078000_subscription_credit_mutation_rpcs.sql, manifesto
// verdict NUNCA_APLICADO: 25 net objects, 0 live); it never existed in
// the live database, and the port design
// (SITE-CREDITOS-PORTE-DESENHO-2026-12-16.md) proved it had no client
// caller — the only references were this audit, the admin-rpc allowlist
// and generated-type fiction (the last already removed by the type
// regeneration). The owner decided the subsystem will NOT be ported, so
// those guards are retired here and the six admin RPC names were
// removed from the admin-rpc allowlist in the same change
// (SITE-CREDITOS-LIMPEZA-2026-12-16.md). The archived generation stays
// untouched as history; no migration is added or changed.
// Every remaining check in this audit is a negative guard (absence of
// grants/execute on critical commercial tables and on client-amount
// RPCs) and stays armed, unchanged.
// If a subscription-credit subsystem is ever introduced into
// supabase/migrations/ in this lineage, its guards must be re-authored
// in that same commit — including the balance-binding requirement the
// retired checks enforced (a credit debit must bind the selected
// balance row to the exact active/order subscription, not merely to
// user_id) and the two negative guards (no authenticated EXECUTE on an
// activation mutation without payment proof, nor on a mutation
// advertised as a refund that performs no refund).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, "supabase", "migrations");

const criticalTables = [
  {
    table: "quotes",
    forbiddenPolicies: ["quotes_insert_own"],
  },
  {
    table: "standalone_purchases",
    forbiddenPolicies: ["standalone_purchases_insert_own"],
  },
  {
    table: "subscriptions",
    forbiddenPolicies: [
      "subscriptions_insert_own",
      "subscriptions_insert_own_pending_checkout",
    ],
  },
  {
    table: "payment_links",
    forbiddenPolicies: [],
  },
  {
    table: "quote_payments",
    forbiddenPolicies: [],
  },
  {
    table: "manual_payments",
    forbiddenPolicies: [],
  },
  {
    table: "order_status_history",
    forbiddenPolicies: [],
  },
  {
    table: "payment_info_requests",
    forbiddenPolicies: [],
  },
  {
    table: "admin_payment_methods",
    forbiddenPolicies: [],
  },
  {
    table: "payment_files",
    forbiddenPolicies: [],
  },
  {
    table: "production_photo_metadata",
    forbiddenPolicies: [],
  },
];

const forbiddenDirectDml = ["INSERT", "UPDATE", "DELETE"];

const clientAmountRpcs = [
  "create_manual_payment_for_current_user",
  "notify_quote_payment_for_current_user",
];

const rpcSchemas = ["public", "private_api"];

const migrationFiles = readdirSync(MIGRATIONS_DIR)
  .filter((name) => name.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b));

function escaped(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSql(statement) {
  return statement
    .replace(/--.*$/gm, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function policyState(policyName) {
  const name = escaped(policyName);
  let state = "absent";
  let sourceFile = null;

  for (const file of migrationFiles) {
    const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    const events = [];

    for (const match of source.matchAll(
      new RegExp(`DROP\\s+POLICY\\s+IF\\s+EXISTS\\s+["']?${name}["']?`, "gi"),
    )) {
      events.push({ index: match.index ?? 0, state: "absent" });
    }

    for (const match of source.matchAll(
      new RegExp(`CREATE\\s+POLICY\\s+["']?${name}["']?`, "gi"),
    )) {
      events.push({ index: match.index ?? 0, state: "present" });
    }

    events.sort((a, b) => a.index - b.index);
    for (const event of events) {
      state = event.state;
      sourceFile = file;
    }
  }

  return { state, sourceFile };
}

function roleListContainsAuthenticated(statement, keyword) {
  const match = statement.match(new RegExp(`\\b${keyword}\\s+(.+)$`, "i"));
  if (!match) return false;
  return match[1]
    .split(",")
    .map((role) => role.trim().replace(/["']/g, ""))
    .some((role) => role.toLowerCase() === "authenticated");
}

function statementTargetsTable(statement, table) {
  return new RegExp(`\\bON(?: TABLE)? public\\.${escaped(table)}\\b`, "i").test(statement);
}

function privilegeClause(statement, keyword, table) {
  const prefix = new RegExp(`^${keyword}\\s+`, "i");
  return statement
    .replace(prefix, "")
    .split(new RegExp(`\\s+ON(?:\\s+TABLE)?\\s+public\\.${escaped(table)}\\b`, "i"))[0]
    ?.trim();
}

function clauseIncludesPrivilege(clause, privilege) {
  if (!clause) return false;
  if (/^ALL(?: PRIVILEGES)?$/i.test(clause)) return true;

  return new RegExp(
    `(?:^|,)\\s*${escaped(privilege)}(?:\\s*\\([^)]*\\))?\\s*(?:,|$)`,
    "i",
  ).test(clause);
}

function authenticatedDmlGrantStates(table) {
  const tablePattern = escaped(table);
  const states = new Map(
    forbiddenDirectDml.map((privilege) => [
      privilege,
      { privilege, granted: false, sourceFile: null },
    ]),
  );

  for (const file of migrationFiles) {
    const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");

    if (
      /authenticated_dml_tables\s+text\[\]/i.test(source) &&
      new RegExp(`["']${tablePattern}["']`, "i").test(source) &&
      /GRANT\s+SELECT,\s*INSERT,\s*UPDATE,\s*DELETE\s+ON\s+TABLE\s+public\.%I\s+TO\s+authenticated/i.test(
        source,
      )
    ) {
      for (const state of states.values()) {
        state.granted = true;
        state.sourceFile = file;
      }
    }

    for (const rawStatement of source.split(";")) {
      const statement = normalizeSql(rawStatement);
      if (!statement || !statementTargetsTable(statement, table)) continue;

      if (
        /^GRANT\b/i.test(statement) &&
        roleListContainsAuthenticated(statement, "TO")
      ) {
        const clause = privilegeClause(statement, "GRANT", table);
        for (const state of states.values()) {
          if (clauseIncludesPrivilege(clause, state.privilege)) {
            state.granted = true;
            state.sourceFile = file;
          }
        }
      }

      if (
        /^REVOKE\b/i.test(statement) &&
        roleListContainsAuthenticated(statement, "FROM")
      ) {
        const clause = privilegeClause(statement, "REVOKE", table);
        for (const state of states.values()) {
          if (clauseIncludesPrivilege(clause, state.privilege)) {
            state.granted = false;
            state.sourceFile = file;
          }
        }
      }
    }
  }

  return [...states.values()];
}

function authenticatedRpcExecuteStates(functionName) {
  const fn = escaped(functionName);
  const states = new Map(
    rpcSchemas.map((schema) => [
      schema,
      { schema, granted: false, sourceFile: null },
    ]),
  );

  for (const file of migrationFiles) {
    const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");

    for (const schema of rpcSchemas) {
      const qualifiedFunctionPattern =
        schema === "public"
          ? `(?:public\\.)?${fn}`
          : `${escaped(schema)}\\.${fn}`;
      const events = [];

      for (const match of source.matchAll(
        new RegExp(
          `GRANT\\s+EXECUTE\\s+ON\\s+FUNCTION\\s+${qualifiedFunctionPattern}\\s*\\([^;]*?\\)\\s+TO\\s+[^;]*\\bauthenticated\\b`,
          "gi",
        ),
      )) {
        events.push({ index: match.index ?? 0, granted: true });
      }

      for (const match of source.matchAll(
        new RegExp(
          `REVOKE\\s+(?:ALL|EXECUTE)\\s+ON\\s+FUNCTION\\s+${qualifiedFunctionPattern}\\s*\\([^;]*?\\)\\s+FROM\\s+[^;]*\\bauthenticated\\b`,
          "gi",
        ),
      )) {
        events.push({ index: match.index ?? 0, granted: false });
      }

      for (const match of source.matchAll(
        new RegExp(
          `DROP\\s+FUNCTION(?:\\s+IF\\s+EXISTS)?\\s+${qualifiedFunctionPattern}\\s*\\(`,
          "gi",
        ),
      )) {
        events.push({ index: match.index ?? 0, granted: false });
      }

      events.sort((a, b) => a.index - b.index);
      const state = states.get(schema);
      for (const event of events) {
        state.granted = event.granted;
        state.sourceFile = file;
      }
    }
  }

  return [...states.values()];
}

const failures = [];

for (const { table, forbiddenPolicies } of criticalTables) {
  const dmlStates = authenticatedDmlGrantStates(table);

  for (const state of dmlStates) {
    if (!state.granted) continue;

    failures.push(
      `${table}: authenticated still has direct ${state.privilege} privilege (last evidence: ${state.sourceFile})`,
    );

    if (state.privilege !== "INSERT") continue;
    for (const policy of forbiddenPolicies) {
      const policyResult = policyState(policy);
      if (policyResult.state === "present") {
        failures.push(
          `${table}: direct INSERT privilege is reachable through ${policy} (last policy evidence: ${policyResult.sourceFile})`,
        );
      }
    }
  }
}

for (const functionName of clientAmountRpcs) {
  for (const result of authenticatedRpcExecuteStates(functionName)) {
    if (result.granted) {
      failures.push(
        `${result.schema}.${functionName}: authenticated can still execute a legacy RPC that accepts client-supplied amount (last evidence: ${result.sourceFile})`,
      );
    }
  }
}

if (failures.length > 0) {
  console.error("Commercial authority audit: FAIL");
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  console.error(
    "\nExpected remediation: revoke effective authenticated INSERT/UPDATE/DELETE on critical commercial tables and route writes through server-authoritative RPCs that derive price/state from canonical records. Remove obsolete amount-authority RPCs in every executable schema even when their frontend callers are gone.",
  );
  process.exit(1);
}

console.log("Commercial authority audit: PASS");
