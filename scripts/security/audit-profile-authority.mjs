// Profile authority audit.
//
// Decision record (2026-12-15) — read this before removing any file named
// by this audit: a file named here is a retention signal, and removing it
// requires reconciling this audit in the same commit.
//
// Why the role-trigger check was removed (SITE-PROFILE-AUDIT-
// ARBITRAGEM-2026-12-15.md, branch 2): this audit used to require the
// trigger prevent_unsafe_profile_role_change (BEFORE UPDATE OF role ON
// public.profiles). That trigger belongs to the retired generation — it
// protects a profiles.role column that does not exist in the live schema —
// and its only creators were never applied to this database:
// 20260524000000_harden_profiles_role_updates.sql and
// 20260524000002_harden_sensitive_rpc_and_public_reads.sql.
// Proof pointers:
// - ALINHA-2 archive manifesto verdict: NUNCA_APLICADO for both files
//   (one and eight net objects, zero present in the live database); both
//   live in supabase/migrations-archive/geracao-anterior-2026/ since
//   commit 081ea73d.
// - Live probes (2026-12-15): the PostgREST OpenAPI exposes exactly 15
//   columns on public.profiles — the November lineage set, with no role
//   column — and a direct probe of profiles.role returned error 42703
//   ("column profiles.role does not exist") while a full_name control
//   returned 200. The trigger function also depends on
//   public.has_role(...) and public.current_user_role(), both absent from
//   the live lineage (proven in production on 2026-12-15, when the
//   preferences migration had to be rewritten onto
//   private_api.is_current_admin()).
// In the live model, admin authority is membership, not a column:
// private_api.admin_users (RLS on; revoke all from public, anon and
// authenticated; DML only for service_role) and
// private_api.is_current_admin(). Granting or revoking admin flows through
// the gated RPC admin_set_tonecos_admin_access, which refuses to remove
// the last admin — the guard the retired trigger used to provide,
// reimplemented on the right layer. This audit therefore keeps the two
// live checks (table-level UPDATE revoked; column-level grants exist) and
// adds the two guards of the live model: the approved-column allowlist for
// authenticated UPDATE on public.profiles, and admin-authority integrity
// (admin_users and is_current_admin defined in the lineage; no DML grant
// on admin_users to authenticated/anon).
// Retention signal (mirrors the rule at the top of this file): if a
// migration creating a role column on public.profiles — or the trigger
// prevent_unsafe_profile_role_change — ever enters supabase/migrations/ in
// THIS lineage, the role-trigger check removed here must be restored in
// the same commit.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, "supabase", "migrations");
const migrations = readdirSync(MIGRATIONS_DIR)
  .filter((name) => name.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b));

let tableUpdateGranted = false;
let lastEvidence = null;
let editableColumnGrantFound = false;

// Approved self-service columns for authenticated UPDATE on public.profiles
// (decision record above). A granted column outside this list fails the
// audit, naming the column and the file that granted it.
const APPROVED_PROFILE_UPDATE_COLUMNS = new Set([
  "full_name",
  "phone",
  "whatsapp",
  "delivery_address",
  "preferred_contact_channel",
  "quote_updates",
  "production_updates",
  "marketing_emails",
  "cpf",
  "birth_date",
  "notification_preferences",
  "updated_at",
]);
const grantedProfileUpdateColumns = new Map();

let adminUsersTableFound = false;
let isCurrentAdminFunctionFound = false;
const adminUsersBrowserGrants = [];

function normalizeSql(statement) {
  return statement.replace(/\s+/g, " ").trim();
}

function isProfilesAuthenticatedGrant(statement) {
  return /\bON(?: TABLE)? public\.profiles TO authenticated\b/i.test(statement);
}

function isProfilesAuthenticatedRevoke(statement) {
  return /\bON(?: TABLE)? public\.profiles FROM authenticated\b/i.test(statement);
}

function grantsTableUpdate(statement) {
  if (!/^GRANT\b/i.test(statement) || !isProfilesAuthenticatedGrant(statement)) {
    return false;
  }

  const privilegeClause = statement
    .replace(/^GRANT\s+/i, "")
    .split(/\s+ON(?:\s+TABLE)?\s+public\.profiles\s+TO\s+authenticated/i)[0]
    ?.trim();

  if (!privilegeClause) return false;

  if (/^ALL(?: PRIVILEGES)?$/i.test(privilegeClause)) return true;

  // Column-level UPDATE, e.g. `GRANT UPDATE (full_name, phone) ...`, does not
  // restore the table-level UPDATE privilege revoked by the canonical RPC migration.
  if (/\bUPDATE\s*\(/i.test(privilegeClause)) return false;

  return /(?:^|,)\s*UPDATE\s*(?:,|$)/i.test(privilegeClause);
}

function revokesTableUpdate(statement) {
  if (!/^REVOKE\b/i.test(statement) || !isProfilesAuthenticatedRevoke(statement)) {
    return false;
  }

  const privilegeClause = statement
    .replace(/^REVOKE\s+/i, "")
    .split(/\s+ON(?:\s+TABLE)?\s+public\.profiles\s+FROM\s+authenticated/i)[0]
    ?.trim();

  if (!privilegeClause) return false;
  if (/^ALL(?: PRIVILEGES)?$/i.test(privilegeClause)) return true;
  if (/\bUPDATE\s*\(/i.test(privilegeClause)) return false;
  return /(?:^|,)\s*UPDATE\s*(?:,|$)/i.test(privilegeClause);
}

function grantsAdminUsersDmlToBrowserRole(statement) {
  if (!/^GRANT\b/i.test(statement)) return false;

  const match = statement.match(
    /^GRANT\s+(.+?)\s+ON(?:\s+TABLE)?\s+private_api\.admin_users\s+TO\s+(.+)$/i,
  );
  if (!match) return false;

  const privileges = match[1].trim();
  const roles = match[2].split(",").map((role) => role.trim().toLowerCase());
  const browserRole = roles.some((role) =>
    ["authenticated", "anon", "public"].includes(role),
  );
  if (!browserRole) return false;

  if (/^ALL(?:\s+PRIVILEGES)?$/i.test(privileges)) return true;
  return /\b(SELECT|INSERT|UPDATE|DELETE|TRUNCATE)\b/i.test(privileges);
}

for (const file of migrations) {
  const source = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");

  if (
    /authenticated_dml_tables\s+text\[\]/i.test(source) &&
    /["']profiles["']/i.test(source) &&
    /GRANT\s+SELECT,\s*INSERT,\s*UPDATE,\s*DELETE\s+ON\s+TABLE\s+public\.%I\s+TO\s+authenticated/i.test(
      source,
    )
  ) {
    tableUpdateGranted = true;
    lastEvidence = file;
  }

  for (const rawStatement of source.split(";")) {
    const statement = normalizeSql(rawStatement);
    if (!statement) continue;

    if (grantsTableUpdate(statement)) {
      tableUpdateGranted = true;
      lastEvidence = file;
    }

    if (revokesTableUpdate(statement)) {
      tableUpdateGranted = false;
      lastEvidence = file;
    }

    const columnGrant = statement.match(
      /^GRANT\s+UPDATE\s*\(([^)]*)\)\s+ON(?:\s+TABLE)?\s+public\.profiles\s+TO\s+authenticated$/i,
    );
    if (columnGrant) {
      editableColumnGrantFound = true;
      for (const rawColumn of columnGrant[1].split(",")) {
        const column = rawColumn.trim().replace(/^"|"$/g, "").toLowerCase();
        if (column && !grantedProfileUpdateColumns.has(column)) {
          grantedProfileUpdateColumns.set(column, file);
        }
      }
    }

    if (grantsAdminUsersDmlToBrowserRole(statement)) {
      adminUsersBrowserGrants.push({ file, statement });
    }
  }

  if (
    /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?private_api\.admin_users\b/i.test(
      source,
    )
  ) {
    adminUsersTableFound = true;
  }

  if (
    /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+private_api\.is_current_admin\s*\(/i.test(
      source,
    )
  ) {
    isCurrentAdminFunctionFound = true;
  }
}

const failures = [];

if (tableUpdateGranted) {
  failures.push(
    `authenticated still has table-level UPDATE on public.profiles (last evidence: ${lastEvidence})`,
  );
}

if (!editableColumnGrantFound) {
  failures.push("no authenticated column-level UPDATE grant for editable profile fields was found");
}

for (const [column, file] of grantedProfileUpdateColumns) {
  if (!APPROVED_PROFILE_UPDATE_COLUMNS.has(column)) {
    failures.push(
      `authenticated has UPDATE on non-approved public.profiles column "${column}" (granted in ${file})`,
    );
  }
}

if (!adminUsersTableFound) {
  failures.push(
    "private_api.admin_users table definition is not present in migration history",
  );
}

if (!isCurrentAdminFunctionFound) {
  failures.push(
    "private_api.is_current_admin() definition is not present in migration history",
  );
}

for (const grant of adminUsersBrowserGrants) {
  failures.push(
    `browser role has a DML grant on private_api.admin_users (${grant.file}): ${grant.statement}`,
  );
}

if (failures.length > 0) {
  console.error("Profile authority audit: FAIL");
  for (const failure of failures) console.error(`- ${failure}`);
  console.error(
    "\nExpected remediation: explicitly revoke table-level UPDATE on public.profiles from authenticated, then grant UPDATE only on approved self-service columns. Keep role/stat/financial fields outside browser column grants, and keep admin authority in private_api.admin_users / private_api.is_current_admin() with DML on admin_users reserved to service_role.",
  );
  process.exit(1);
}

console.log("Profile authority audit: PASS");
