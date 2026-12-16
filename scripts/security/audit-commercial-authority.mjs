// Commercial authority audit.
//
// Decision record (2026-12-15) — read this before removing any file named
// by this audit: a file named here is a retention signal, and removing it
// requires reconciling this audit in the same commit.
//
// Why the two subscription-credit balance-binding requirements are gated
// on subsystem presence (SITE-COMMERCIAL-AUDIT-ARBITRAGEM-2026-12-15.md):
// this audit was written against the pre-ALINHA-2 folder (324 files, two
// generations) and encoded requirements over a subscription-credit
// subsystem that belongs entirely to the retired generation. That
// generation was never applied to this database, and ALINHA-2 archived
// it out of the lineage; this audit was never reconciled afterwards.
// The subscription-credit subsystem does not exist in the live database:
// its 8 tables and 17 functions (25 objects) are local-only.
// Proof pointers:
// - Source file 20260525078000_subscription_credit_mutation_rpcs.sql
//   creates the whole subsystem (8 tables + 17 functions, including the
//   two RPCs below) and carries the ALINHA-2 manifesto verdict
//   NUNCA_APLICADO (25 net objects, 0 live).
// - ALINHA object inventory (migalinha-work/cmp-inventory-lists.txt):
//   all 25 subsystem objects are LCL (local-only), including
//   public.create_subscription_credit_individual_order,
//   public.admin_close_subscription_credit_production_cycle and
//   public.subscription_credit_user_credits; no private_api copy of the
//   subsystem exists in the live database either.
// - The active lineage (the post-ALINHA-2 folder) has zero occurrences
//   of "subscription_credit" — no active migration creates, alters,
//   revokes or mentions any piece of the subsystem.
// - Live probes (2026-12-15): the REST OpenAPI document lists 128 paths
//   with no subscription_credit_* path (the only credit path is the
//   live /rpc/admin_credit_tonecos_coins), and a direct read of
//   subscription_credit_user_credits returns 404 PGRST205 while the
//   control table subscription_plans returns 200. Live money runs
//   through the November-lineage plans/checkout plus Coins — there is
//   no subscription-credit balance in production to bind wrongly.
// Substantive record — the binding requirement itself is CORRECT and
// stays armed; it is not retired. The retired body of
// create_subscription_credit_individual_order (20260525078000) really
// did look the balance up by user_id alone, with no subscription_id in
// the lookup and no uniqueness constraint on user_id, so a debit could
// land on another subscription's balance row of the same user. The
// retired final form of admin_close_subscription_credit_production_cycle
// (20260902072000_mvp_authority_hardening.sql) already bound its lookup
// to v_order.subscription_id — the exact shape the armed check demands.
// The two binding requirements below therefore run only when the
// subsystem is present in this lineage — detected by the anchors in the
// presence gate (a migration that creates any subscription_credit_*
// table or defines either of the two RPCs). With no anchor, they report
// an annotated PASS ("subscription credit subsystem not present in this
// lineage; balance-binding checks armed on first introducing
// migration"). Every other check in this audit is a negative guard
// (absence of grants/execute) and stays armed in both states,
// unchanged.
// When armed, the binding checks read the BODY of the last textual
// implementation of each function (from its CREATE OR REPLACE FUNCTION
// header to the closing dollar quote), not the whole file: the retired
// file-level reading passed function 1 by conflation, because the
// binding-shaped SET subscription_id = v_subscription.id of the
// activation function sat in the same file as the unbound lookup. An
// implementation created dynamically (prosrc copy) with no readable
// textual body counts as insufficient evidence and fails named — never
// a silent pass.
// Retention signal: the first migration that introduces the
// subscription-credit subsystem into supabase/migrations/ in THIS
// lineage re-arms the two binding checks automatically (anchor
// detection), and whoever ports the subsystem must reconcile this audit
// in that same commit. Porting function 1 verbatim from the retired
// file is not an option: either its lookup is born bound to the active
// subscription, or the design declares a single wallet per user with
// UNIQUE(user_id) proving the equivalence.
// Porting the subsystem itself (and the client residue that still calls
// it) is a separate product decision and is NOT part of this correction:
// no migration is added here.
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

const unsafeAuthenticatedMutationRpcs = [
  "activate_subscription_credit_for_current_user",
];

const misleadingFinancialMutationRpcs = [
  "cancel_subscription_credit_with_refund",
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

// Subsystem presence gate (decision record at the top of this file):
// the two balance-binding checks below are armed only when a migration
// in this lineage anchors the subscription-credit subsystem — creating
// any subscription_credit_* table or defining either of the two RPCs.
// With no anchor, the checks report an annotated PASS instead of failing
// on a subsystem this lineage never had. Every other check in this
// audit is a negative guard and runs in both states, unchanged.
const subscriptionCreditAnchorPatterns = [
  /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?subscription_credit_[a-z0-9_]+\b/i,
  /\bCREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:(?:public|private_api)\.)?(?:create_subscription_credit_individual_order|admin_close_subscription_credit_production_cycle)\s*\(/i,
];

const subsystemAnchors = [];
for (const file of migrationFiles) {
  const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
  if (
    subscriptionCreditAnchorPatterns.some((pattern) => pattern.test(source))
  ) {
    subsystemAnchors.push(file);
  }
}
const subsystemPresent = subsystemAnchors.length > 0;

function extractDollarQuotedBody(source, fromIndex) {
  const rest = source.slice(fromIndex);
  const open = rest.match(/\$[A-Za-z_][A-Za-z_0-9]*\$|\$\$/);
  if (!open) return null;
  const tag = open[0];
  const bodyStart = (open.index ?? 0) + tag.length;
  const closeIndex = rest.indexOf(tag, bodyStart);
  if (closeIndex === -1) return null;
  return rest.slice(bodyStart, closeIndex);
}

function latestFunctionImplementation(functionName) {
  const name = escaped(functionName);
  const headerPattern = new RegExp(
    `CREATE\\s+OR\\s+REPLACE\\s+FUNCTION\\s+(?:(?:public|private_api)\\.)?${name}\\s*\\(`,
    "gi",
  );
  let implementation = null;

  for (const file of migrationFiles) {
    const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    let textual = null;

    for (const match of source.matchAll(headerPattern)) {
      textual = {
        kind: "textual",
        sourceFile: file,
        body: extractDollarQuotedBody(
          source,
          (match.index ?? 0) + match[0].length,
        ),
      };
    }

    if (textual) {
      implementation = textual;
      continue;
    }

    // A later file that re-creates the function dynamically — copying
    // prosrc out of pg_proc — leaves no readable textual body in the
    // lineage. That is insufficient evidence, never a silent pass.
    if (
      implementation &&
      new RegExp(`\\b${name}\\b`, "i").test(source) &&
      /\bprosrc\b/i.test(source)
    ) {
      implementation = { kind: "dynamic", sourceFile: file, body: null };
    }
  }

  return implementation;
}

function subscriptionCreditBindingState(
  functionName,
  userIdPattern,
  bindingPattern,
) {
  const implementation = latestFunctionImplementation(functionName);

  if (!implementation) {
    return { safe: false, sourceFile: null, unreadable: false };
  }

  if (implementation.kind !== "textual" || implementation.body === null) {
    return {
      safe: false,
      sourceFile: implementation.sourceFile,
      unreadable: true,
    };
  }

  const body = implementation.body;
  const hasCreditBalanceLookup =
    /FROM\s+(?:public\.)?subscription_credit_user_credits/i.test(body) &&
    userIdPattern.test(body);

  return {
    safe: hasCreditBalanceLookup && bindingPattern.test(body),
    sourceFile: implementation.sourceFile,
    unreadable: false,
  };
}

function subscriptionCreditBalanceBindingState() {
  return subscriptionCreditBindingState(
    "create_subscription_credit_individual_order",
    /WHERE\s+user_id\s*=\s*v_user_id/i,
    /subscription_id\s*=\s*v_subscription\.id/i,
  );
}

function subscriptionCreditCycleCloseBindingState() {
  return subscriptionCreditBindingState(
    "admin_close_subscription_credit_production_cycle",
    /WHERE\s+user_id\s*=\s*v_order\.user_id/i,
    /subscription_id\s*=\s*v_order\.subscription_id/i,
  );
}

function bindingEvidenceLabel(state) {
  if (state.unreadable) {
    return `${state.sourceFile} — no readable textual body (dynamic creation)`;
  }
  return state.sourceFile ?? "not found";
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

for (const functionName of unsafeAuthenticatedMutationRpcs) {
  for (const result of authenticatedRpcExecuteStates(functionName)) {
    if (result.granted) {
      failures.push(
        `${result.schema}.${functionName}: authenticated can still execute a mutation that activates commercial credit state without payment proof (last evidence: ${result.sourceFile})`,
      );
    }
  }
}

for (const functionName of misleadingFinancialMutationRpcs) {
  for (const result of authenticatedRpcExecuteStates(functionName)) {
    if (result.granted) {
      failures.push(
        `${result.schema}.${functionName}: authenticated can still execute a financial mutation advertised as a refund even though the versioned implementation does not perform a refund (last evidence: ${result.sourceFile})`,
      );
    }
  }
}

if (subsystemPresent) {
  const creditBalanceBinding = subscriptionCreditBalanceBindingState();
  if (!creditBalanceBinding.safe) {
    failures.push(
      `create_subscription_credit_individual_order: credit balance lookup is not bound to the active subscription_id (last implementation evidence: ${bindingEvidenceLabel(creditBalanceBinding)})`,
    );
  }

  const cycleCloseBinding = subscriptionCreditCycleCloseBindingState();
  if (!cycleCloseBinding.safe) {
    failures.push(
      `admin_close_subscription_credit_production_cycle: credit balance lookup is not bound to each order subscription_id (last implementation evidence: ${bindingEvidenceLabel(cycleCloseBinding)})`,
    );
  }
}

if (failures.length > 0) {
  console.error("Commercial authority audit: FAIL");
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  console.error(
    "\nExpected remediation: revoke effective authenticated INSERT/UPDATE/DELETE on critical commercial tables and route writes through server-authoritative RPCs that derive price/state from canonical records. Remove obsolete amount-authority, unpaid-activation, and fake-refund RPCs in every executable schema even when their frontend callers are gone. Credit debits must bind the selected balance row to the exact active/order subscription, not merely to user_id.",
  );
  process.exit(1);
}

if (subsystemPresent) {
  console.log("Commercial authority audit: PASS");
} else {
  console.log(
    "Commercial authority audit: PASS (annotated) — subscription credit subsystem not present in this lineage; balance-binding checks armed on first introducing migration",
  );
}
