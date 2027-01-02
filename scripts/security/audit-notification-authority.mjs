// Notification authority audit.
//
// Decision record (2026-12-15) — read this before removing any file named
// by this audit: a file named here is a retention signal, and removing it
// requires reconciling this audit in the same commit.
//
// Why the three lineage requirements are gated on subsystem presence
// (SITE-NOTIFICATION-AUDIT-ARBITRAGEM-2026-12-15.md): this audit was
// written against the pre-ALINHA-2 folder (324 files, two generations)
// and encoded the retired generation's final model — column-level grants
// of September 2026 plus the INVOKER RPC conversions of June 2026. That
// generation was never applied to this database, and ALINHA-2 archived
// it out of the lineage; this audit was never reconciled afterwards.
// The notification subsystem does not exist in the live database: the
// tables public.user_notifications / public.admin_notifications and the
// 14 notification functions are local-only.
// Proof pointers:
// - Live migration history holds only November/December 2026 versions
//   (57 versions, 63 after the login queue; migalinha-work/
//   remote-57.txt) — no retired-generation version was ever applied to
//   this project.
// - ALINHA object inventory (migalinha-work/cmp-inventory-lists.txt):
//   every notification piece is LCL (local-only) — the tables
//   user_notifications, admin_notifications,
//   admin_notification_settings and email_notifications, and the
//   functions create_admin_notification, create_user_notification,
//   delete_user_notification, mark_notification_read,
//   mark_all_notifications_read, mark_user_notification_read,
//   mark_all_user_notifications_read, admin_delete_notification,
//   admin_get_or_create_notification_settings,
//   admin_update_notification_settings, admin_insert_user_notification,
//   should_send_notification and record_email_notification_event.
// - ALINHA-2 manifesto verdict: NUNCA_APLICADO for every source file of
//   the pieces this audit used to require (20260309163045,
//   20260525000000, 20260525020000, 20260525049000, 20260615134127,
//   20260622064140, 20260916001024), archived by commit 081ea73d.
// - Live code paths (arbitration §2): the client marks read and deletes
//   its own notifications 100% via RPC (notification-center-service.ts
//   calls mark_user_notification_read,
//   mark_all_user_notifications_read and delete_user_notification) — no
//   direct UPDATE on user_notifications exists in the repo; the admin
//   reads via SELECT and never marks read; admin deletion is allowlisted
//   in the admin-rpc Edge gateway (service-role dispatch after
//   assertAdmin) with no active caller.
// The three authority requirements below (user read-state column grant,
// admin read RPC security modes, admin delete security mode) therefore
// run only when the subsystem is present in this lineage — detected by
// the anchors in the presence gate (a migration that creates or alters
// either notification table, defines any of the six mutation RPCs, or
// grants/revokes a privilege on either table). With no anchor, they
// report an annotated PASS ("notification subsystem not present in this
// lineage; authority checks armed on first introducing migration").
// The negative guards stay armed in both states and are unchanged:
// table-level UPDATE/DELETE grants to authenticated on either table
// still fail, and so do the create_admin_notification policy check, the
// payment-proof Edge ownership check and the browser-client authority
// check.
// Retention signal: the first migration that introduces the notification
// subsystem into supabase/migrations/ in THIS lineage re-arms the three
// requirements automatically (anchor detection), and whoever ports the
// subsystem must reconcile this audit in that same commit, choosing the
// model the audit then enforces — column grants subset of
// {is_read, read_at, updated_at} for read state, or a narrowly
// authorized DEFINER RPC scoped by auth.uid() (the credit the
// remediation text has always promised); deterministic security modes
// in the lineage; admin deletion coherent with its mode (DEFINER behind
// the gateway needs no table DELETE; INVOKER requires it).
// Porting the subsystem itself is a separate product decision and is
// NOT part of this correction: no migration is added here.
//
// Port record (2026-12-15): the owner approved the port, and it lands
// in migrations 20261215120000-20261215121000
// (tonart_notifications_*): the four tables and the fifteen functions,
// adapted to the November lineage (admin authority via
// private_api.admin_users and private_api.is_current_admin(); no
// profiles.role, no retired validation helpers). The port implements
// the model this audit enforces — Modelo A of
// SITE-NOTIFICACOES-PORTE-DESENHO-2026-12-15.md: column grants subset
// of {is_read, read_at, updated_at} for read state, SECURITY INVOKER
// read RPCs with the mode declared explicitly in the statement, and
// admin deletion SECURITY DEFINER with EXECUTE service_role-only
// behind the admin-rpc gateway. With the anchor present the three
// requirements above are armed and satisfied, so this audit now
// reports a full PASS (no annotation). The negative guards are
// unchanged and stay armed in both states.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, "supabase", "migrations");
const migrations = readdirSync(MIGRATIONS_DIR)
  .filter((name) => name.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b));
const PAYMENT_PROOF_EDGE_PATH = path.join(
  ROOT,
  "supabase",
  "functions",
  "upload-payment-proof",
  "index.ts",
);
// Conciliado em 25/12/2026: o envio do comprovante no navegador agora é este.
const PAYMENT_FILE_CLIENT_PATH = path.join(
  ROOT,
  "src",
  "services",
  "payments",
  "payment-voucher-storage-service.ts",
);
const paymentProofEdgeSource = readFileSync(PAYMENT_PROOF_EDGE_PATH, "utf8");
const paymentFileClientSource = readFileSync(PAYMENT_FILE_CLIENT_PATH, "utf8");

const allowedReadMutationColumns = new Set(["is_read", "read_at", "updated_at"]);

function normalizeSql(statement) {
  return statement.replace(/\s+/g, " ").trim();
}

function roleListContainsAuthenticated(statement, keyword) {
  const match = statement.match(new RegExp(`\\b${keyword}\\s+(.+)$`, "i"));
  if (!match) return false;
  return match[1]
    .split(",")
    .map((role) => role.trim().replace(/["']/g, ""))
    .some((role) => role.toLowerCase() === "authenticated");
}

function clauseIncludesPrivilege(clause, privilege) {
  if (!clause) return false;
  if (/^ALL(?: PRIVILEGES)?$/i.test(clause)) return true;
  if (new RegExp(`\\b${privilege}\\s*\\(`, "i").test(clause)) return false;
  return new RegExp(`(?:^|,)\\s*${privilege}\\s*(?:,|$)`, "i").test(clause);
}

function parseMutationState(table) {
  let tableUpdateGranted = false;
  let updateEvidence = null;
  let tableDeleteGranted = false;
  let deleteEvidence = null;
  let columnGrant = null;
  let columnEvidence = null;

  for (const file of migrations) {
    const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");

    if (
      /authenticated_dml_tables\s+text\[\]/i.test(source) &&
      new RegExp(`["']${table}["']`, "i").test(source) &&
      /GRANT\s+SELECT,\s*INSERT,\s*UPDATE,\s*DELETE\s+ON\s+TABLE\s+public\.%I\s+TO\s+authenticated/i.test(source)
    ) {
      tableUpdateGranted = true;
      updateEvidence = file;
      tableDeleteGranted = true;
      deleteEvidence = file;
    }

    for (const rawStatement of source.split(";")) {
      const statement = normalizeSql(rawStatement);
      if (!statement) continue;

      const target = new RegExp(`\\bON(?: TABLE)? public\\.${table}\\b`, "i");
      if (!target.test(statement)) continue;

      if (/^GRANT\b/i.test(statement) && roleListContainsAuthenticated(statement, "TO")) {
        const columnMatch = statement.match(/^GRANT\s+UPDATE\s*\(([^)]*)\)/i);
        if (columnMatch) {
          columnGrant = columnMatch[1]
            .split(",")
            .map((column) => column.trim().replace(/["']/g, "").toLowerCase())
            .filter(Boolean);
          columnEvidence = file;
          continue;
        }

        const clause = statement
          .replace(/^GRANT\s+/i, "")
          .split(new RegExp(`\\s+ON(?:\\s+TABLE)?\\s+public\\.${table}\\b`, "i"))[0]
          ?.trim();

        if (clauseIncludesPrivilege(clause, "UPDATE")) {
          tableUpdateGranted = true;
          updateEvidence = file;
        }
        if (clauseIncludesPrivilege(clause, "DELETE")) {
          tableDeleteGranted = true;
          deleteEvidence = file;
        }
      }

      if (/^REVOKE\b/i.test(statement) && roleListContainsAuthenticated(statement, "FROM")) {
        const clause = statement
          .replace(/^REVOKE\s+/i, "")
          .split(new RegExp(`\\s+ON(?:\\s+TABLE)?\\s+public\\.${table}\\b`, "i"))[0]
          ?.trim();

        if (clauseIncludesPrivilege(clause, "UPDATE")) {
          tableUpdateGranted = false;
          updateEvidence = file;
        }
        if (clauseIncludesPrivilege(clause, "DELETE")) {
          tableDeleteGranted = false;
          deleteEvidence = file;
        }
      }
    }
  }

  return {
    tableUpdateGranted,
    updateEvidence,
    tableDeleteGranted,
    deleteEvidence,
    columnGrant,
    columnEvidence,
  };
}

function latestFunctionSecurityMode(functionName) {
  let mode = null;
  let evidence = null;
  const escapedName = functionName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  for (const file of migrations) {
    const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    const regex = new RegExp(
      `CREATE\\s+OR\\s+REPLACE\\s+FUNCTION\\s+(?:public\\.)?${escapedName}\\s*\\([^)]*\\)[\\s\\S]*?(SECURITY\\s+(?:INVOKER|DEFINER))`,
      "gi",
    );

    for (const match of source.matchAll(regex)) {
      mode = match[1].replace(/\s+/g, " ").toUpperCase();
      evidence = file;
    }
  }

  return { mode, evidence };
}

function latestCreateAdminNotificationPolicy() {
  let allowsCustomerPaymentNotification = false;
  let evidence = null;

  for (const file of migrations) {
    const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");

    if (/DROP\s+FUNCTION(?:\s+IF\s+EXISTS)?\s+(?:public\.)?create_admin_notification\s*\(/i.test(source)) {
      allowsCustomerPaymentNotification = false;
      evidence = file;
    }

    if (/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:public\.)?create_admin_notification\s*\(/i.test(source)) {
      allowsCustomerPaymentNotification =
        /payment_created/i.test(source) &&
        /payment_under_review/i.test(source) &&
        /manual_payments/i.test(source) &&
        /mp\.user_id\s*=\s*auth\.uid\(\)/i.test(source);
      evidence = file;
    }
  }

  return { allowsCustomerPaymentNotification, evidence };
}

function validateColumnGrant(table, state, failures) {
  if (!state.columnGrant) {
    failures.push(
      `${table}: no authenticated column-level UPDATE grant was found for read-state mutation`,
    );
    return;
  }

  const forbidden = state.columnGrant.filter((column) => !allowedReadMutationColumns.has(column));
  if (forbidden.length > 0) {
    failures.push(
      `${table}: column UPDATE grant includes non-read fields (${forbidden.join(", ")}) in ${state.columnEvidence}`,
    );
  }

  if (!state.columnGrant.includes("is_read")) {
    failures.push(`${table}: read-state column grant does not include is_read`);
  }
}

const failures = [];

// Subsystem presence gate (decision record above): the three authority
// requirements (user read-state column grant, admin read RPC security
// modes, admin delete security mode) are armed only when a migration in
// this lineage anchors the notification subsystem — creating or
// altering either notification table, defining any of the six mutation
// RPCs, or granting/revoking a privilege on either table. The negative
// guards (table-level grants to authenticated on either table) run in
// both states, unchanged.
const anchorPatterns = [
  /\b(?:CREATE|ALTER)\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?(?:user_notifications|admin_notifications)\b/i,
  /\bCREATE\s+OR\s+REPLACE\s+FUNCTION\s+(?:public\.)?(?:mark_user_notification_read|mark_all_user_notifications_read|delete_user_notification|mark_notification_read|mark_all_notifications_read|admin_delete_notification)\s*\(/i,
  /\b(?:GRANT|REVOKE)\b[^;]*\bON\s+(?:TABLE\s+)?(?:public\.)?(?:user_notifications|admin_notifications)\b/i,
];

function fileAnchorsSubsystem(source) {
  if (anchorPatterns.some((pattern) => pattern.test(source))) return true;
  // Blanket form: the table name sits in the authenticated_dml_tables
  // array while the GRANT itself targets public.%I (mirrors the blanket
  // detection in parseMutationState).
  return (
    /authenticated_dml_tables\s+text\[\]/i.test(source) &&
    /GRANT\s+SELECT,\s*INSERT,\s*UPDATE,\s*DELETE\s+ON\s+TABLE\s+public\.%I\s+TO\s+authenticated/i.test(source) &&
    /["'](?:user_notifications|admin_notifications)["']/i.test(source)
  );
}

const subsystemAnchors = [];
for (const file of migrations) {
  const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
  if (fileAnchorsSubsystem(source)) subsystemAnchors.push(file);
}
const subsystemPresent = subsystemAnchors.length > 0;

const userNotifications = parseMutationState("user_notifications");
if (userNotifications.tableUpdateGranted) {
  failures.push(
    `user_notifications: authenticated still has table-level UPDATE (last evidence: ${userNotifications.updateEvidence})`,
  );
}
if (subsystemPresent) {
  validateColumnGrant("user_notifications", userNotifications, failures);
}

const adminNotifications = parseMutationState("admin_notifications");
if (adminNotifications.tableUpdateGranted) {
  failures.push(
    `admin_notifications: authenticated has table-level UPDATE; notification read mutation must be column-scoped (last evidence: ${adminNotifications.updateEvidence})`,
  );
}

const markOneMode = latestFunctionSecurityMode("mark_notification_read");
const markAllMode = latestFunctionSecurityMode("mark_all_notifications_read");
const deleteMode = latestFunctionSecurityMode("admin_delete_notification");
const adminCreationPolicy = latestCreateAdminNotificationPolicy();

if (subsystemPresent) {
  if (markOneMode.mode === "SECURITY INVOKER" || markAllMode.mode === "SECURITY INVOKER") {
    validateColumnGrant("admin_notifications", adminNotifications, failures);
  }

  if (!markOneMode.mode || !markAllMode.mode) {
    failures.push("admin notification read RPC security mode could not be determined from migrations");
  }

  if (deleteMode.mode === "SECURITY INVOKER" && !adminNotifications.tableDeleteGranted) {
    failures.push(
      `admin_delete_notification: latest function is SECURITY INVOKER (${deleteMode.evidence}) but authenticated has no DELETE privilege on admin_notifications (${adminNotifications.deleteEvidence ?? "no grant evidence"})`,
    );
  }

  if (!deleteMode.mode) {
    failures.push("admin_delete_notification security mode could not be determined from migrations");
  }
}

if (adminCreationPolicy.allowsCustomerPaymentNotification) {
  failures.push(
    `create_admin_notification: generic admin-notification RPC still contains a customer-owned manual-payment exception (${adminCreationPolicy.evidence}); validated payment events must create admin alerts server-side instead`,
  );
}

const edgeOwnsFirstProofNotification =
  /if\s*\(\s*uploadResult\.firstFile(?:\s*===\s*true)?\s*\)/.test(paymentProofEdgeSource) &&
  /notifyAdminsPaymentUnderReview\s*\(/.test(paymentProofEdgeSource) &&
  /service\.rpc\(\s*["']create_admin_notification["']/.test(paymentProofEdgeSource) &&
  /p_type:\s*["']payment_under_review["']/.test(paymentProofEdgeSource);

if (!edgeOwnsFirstProofNotification) {
  failures.push(
    "upload-payment-proof: first-proof admin notification is not owned by the validated Edge Function",
  );
}

if (
  /getNotificationService|sendPaymentUnderReview|create_admin_notification/.test(
    paymentFileClientSource,
  )
) {
  failures.push(
    "payment-voucher-storage-service: browser still contains admin-notification authority after proof upload",
  );
}

if (failures.length > 0) {
  console.error("Notification authority audit: FAIL");
  for (const failure of failures) console.error(`- ${failure}`);
  console.error(
    "\nExpected remediation: revoke table-level UPDATE from authenticated. For read state, grant only is_read/read_at/updated_at or use a narrowly authorized RPC. Admin deletion must stay behind an admin-asserting boundary. Generic admin-notification creation must not be customer-executable; trusted Edge/RPC payment events should create those alerts after ownership and state validation. Payment-proof review alerts must remain server-owned and must not be recreated in the browser.",
  );
  process.exit(1);
}

if (subsystemPresent) {
  console.log("Notification authority audit: PASS");
} else {
  console.log(
    "Notification authority audit: PASS (annotated) — notification subsystem not present in this lineage; authority checks armed on first introducing migration",
  );
}
