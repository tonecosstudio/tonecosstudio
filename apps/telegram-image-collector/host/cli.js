import process from "node:process";
import net from "node:net";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { startupTask } from "./startup.js";

const PORT = Number(process.env.TG_COLLECTOR_PORT || 17640);
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RELOAD_HINT = "O host local não está iniciado ou ainda está reiniciando. Confirme o processo do Telegram Image Collector.";

function output(value, code = 0) {
  process.stdout.write(JSON.stringify(value) + "\n");
  process.exitCode = code;
}

async function getToken() {
  let response;
  try {
    response = await fetch(BASE + "/api/mcp/bootstrap", { headers: { accept: "application/json" } });
  } catch {
    throw Object.assign(new Error(RELOAD_HINT), { code: "host_unavailable" });
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true || typeof result.token !== "string" || !result.token) {
    throw Object.assign(new Error(result.error || `Falha na autenticação MCP local: HTTP ${response.status}.`), {
      code: result.code || "mcp_bootstrap_failed",
      status: response.status
    });
  }
  return result.token;
}

async function getManifest() {
  let response;
  try {
    response = await fetch(BASE + "/mcp/manifest", { headers: { accept: "application/json" } });
  } catch {
    throw Object.assign(new Error(RELOAD_HINT), { code: "host_unavailable" });
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true) {
    throw Object.assign(new Error(result.error || `Falha ao consultar manifesto MCP: HTTP ${response.status}.`), {
      code: result.code || "mcp_manifest_failed",
      status: response.status
    });
  }
  return result;
}

async function api(path, method = "GET", body) {
  const token = await getToken();
  let response;
  try {
    response = await fetch(BASE + "/api" + path, {
      method,
      headers: {
        "x-app-token": token,
        ...(body === undefined ? {} : { "content-type": "application/json" })
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store"
    });
  } catch {
    throw Object.assign(new Error(RELOAD_HINT), { code: "host_unavailable" });
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok === false) {
    throw Object.assign(new Error(result.error || `Falha HTTP ${response.status}`), {
      code: result.code || `http_${response.status}`,
      status: response.status
    });
  }
  return result;
}

async function hashFile(filePath) {
  const hash = createHash("sha256");
  let size = 0;
  for await (const chunk of fs.createReadStream(filePath)) {
    size += chunk.length;
    hash.update(chunk);
  }
  return { size, sha256: hash.digest("hex") };
}

async function verifyDownloads(requestedLimit = 500) {
  const limitValue = Number(requestedLimit);
  const limit = Number.isSafeInteger(limitValue) ? Math.min(5000, Math.max(1, limitValue)) : 500;
  const appData = path.join(
    process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || ROOT, "AppData", "Local"),
    "TelegramImageCollector"
  );
  const dbPath = path.join(appData, "state.sqlite");
  if (!fs.existsSync(dbPath)) {
    throw Object.assign(new Error("Banco local ainda não foi criado."), { code: "database_missing" });
  }

  const db = new DatabaseSync(dbPath, { readOnly: true });
  let totalDownloaded = 0;
  let rows = [];
  try {
    const counts = db.prepare("SELECT status,COUNT(*) AS count FROM media GROUP BY status").all();
    totalDownloaded = Number(counts.find(row => row.status === "downloaded")?.count || 0);
    rows = db.prepare(
      "SELECT message_id,file_path,sha256,file_size FROM media WHERE status='downloaded' ORDER BY message_id DESC LIMIT ?"
    ).all(limit);
  } finally {
    db.close();
  }

  let verified = 0;
  let missing = 0;
  let sizeMismatch = 0;
  let hashMismatch = 0;
  let readErrors = 0;
  const issues = [];

  for (const row of rows) {
    const filePath = String(row.file_path || "");
    if (!filePath || !fs.existsSync(filePath)) {
      missing += 1;
      issues.push({ message_id: row.message_id, issue: "missing_file" });
      continue;
    }

    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size !== Number(row.file_size)) {
        sizeMismatch += 1;
        issues.push({ message_id: row.message_id, issue: "size_mismatch", expected: Number(row.file_size), actual: stat.size });
        continue;
      }
      const digest = await hashFile(filePath);
      if (digest.sha256 !== row.sha256) {
        hashMismatch += 1;
        issues.push({ message_id: row.message_id, issue: "sha256_mismatch" });
        continue;
      }
      verified += 1;
    } catch {
      readErrors += 1;
      issues.push({ message_id: row.message_id, issue: "read_error" });
    }
  }

  const remaining = Math.max(0, totalDownloaded - rows.length);
  return {
    ok: issues.length === 0,
    audit: {
      downloaded_total: totalDownloaded,
      checked: rows.length,
      verified,
      missing,
      size_mismatch: sizeMismatch,
      sha256_mismatch: hashMismatch,
      read_errors: readErrors,
      remaining_unchecked: remaining,
      complete: remaining === 0 && issues.length === 0,
      issues: issues.slice(0, 50)
    }
  };
}

function usage() {
  return {
    ok: true,
    usage: [
      "node host/cli.js host start|stop",
      "node host/cli.js startup install|remove|status",
      "node host/cli.js manifest",
      "node host/cli.js diagnose",
      "node host/cli.js status",
      "node host/cli.js sources list",
      "node host/cli.js source add <telegram-link> [--no-history]",
      "node host/cli.js source pause <source-id>",
      "node host/cli.js source resume <source-id>",
      "node host/cli.js source disable <source-id>",
      "node host/cli.js monitor start|stop",
      "node host/cli.js logs [limit]",
      "node host/cli.js downloads verify [limit]",
      "node host/cli.js cloud status",
      "node host/cli.js cloud sync start|stop",
      "node host/cli.js restore start|stop|status",
      "node host/cli.js gallery page [limit]",
      "node host/cli.js curate <occurrence-id> <json>",
      "node host/cli.js folder set <absolute-path>"
    ],
    note: "Comandos locais, sem navegador ou automação de tela. A saída é JSON."
  };
}

async function readStatus() {
  const state = await api("/state");
  const telegramReady = Boolean(state.telegram?.authenticated);
  const activeSources = state.sources.filter(source => source.active);
  const stage = String(state.telegram?.stage || "disconnected");
  const blockers = [];
  let nextAction = "none";
  if (!telegramReady) {
    const authActions = {
      missing_api: ["telegram_api_not_configured", "configure_api_in_local_panel"],
      awaiting_phone: ["telegram_phone_required", "enter_phone_in_local_panel"],
      awaiting_code: ["telegram_code_required", "enter_telegram_code_in_local_panel"],
      awaiting_password: ["telegram_two_step_password_required", "enter_telegram_2fa_password_in_local_panel"],
      awaiting_email: ["telegram_recovery_email_required", "enter_recovery_email_in_local_panel"],
      awaiting_email_code: ["telegram_email_code_required", "enter_email_code_in_local_panel"],
      awaiting_captcha: ["telegram_captcha_required", "complete_telegram_verification_in_local_panel"]
    };
    const action = authActions[stage] || ["telegram_account_not_authenticated", "complete_telegram_authentication_in_local_panel"];
    blockers.push(action[0]);
    nextAction = action[1];
  } else if (activeSources.length === 0) {
    blockers.push("no_active_sources");
    nextAction = "add_first_source_via_mcp";
  } else if (!state.monitoring) {
    blockers.push("monitoring_not_started");
    nextAction = "start_monitoring_via_mcp";
  }

  return {
    ok: true,
    host: "online",
    telegram: state.telegram,
    monitoring: state.monitoring,
    summary: state.summary,
    source_count: state.sources.length,
    active_source_count: activeSources.length,
    sources: state.sources,
    download_root: state.downloadRoot,
    runtime: state.runtime,
    cloud: state.cloud,
    readiness: {
      can_add_source: telegramReady,
      can_start_monitoring: telegramReady,
      can_download: telegramReady && state.monitoring && activeSources.length > 0,
      blockers,
      next_action: nextAction
    }
  };
}

async function delay(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function hostOnline() {
  return new Promise(resolve => {
    const socket = net.createConnection({ host: "127.0.0.1", port: PORT });
    const timer = setTimeout(() => { socket.destroy(); resolve(false); }, 1000);
    timer.unref();
    socket.once("connect", () => { clearTimeout(timer); socket.destroy(); resolve(true); });
    socket.once("error", () => { clearTimeout(timer); resolve(false); });
  });
}

async function startHost() {
  if (await hostOnline()) return { ok: true, host: "online", already_running: true };

  const appData = path.join(
    process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || ROOT, "AppData", "Local"),
    "TelegramImageCollector"
  );
  fs.mkdirSync(appData, { recursive: true });
  const logPath = path.join(appData, "host.log");
  const logFd = fs.openSync(logPath, "a");
  let child;
  try {
    child = spawn(process.execPath, [path.join(ROOT, "host", "server.js")], {
      cwd: ROOT,
      detached: true,
      stdio: ["ignore", logFd, logFd],
      windowsHide: true
    });
  } finally {
    fs.closeSync(logFd);
  }
  child.once("error", () => {});
  child.unref();

  for (let attempt = 0; attempt < 20; attempt += 1) {
    await delay(350);
    if (await hostOnline()) return { ok: true, host: "online", started: true, log: logPath };
  }
  throw Object.assign(new Error("O host não iniciou dentro do período de verificação. Consulte host.log."), {
    code: "host_start_failed"
  });
}

async function stopHost() {
  const script = path.join(ROOT, "Parar.ps1");
  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], {
      cwd: ROOT,
      stdio: "ignore",
      windowsHide: true
    });
    child.once("error", reject);
    child.once("exit", code => resolve(code ?? 1));
  });
  if (exitCode !== 0) {
    throw Object.assign(new Error("O script de parada recusou encerrar a porta porque ela não pertence ao host esperado."), {
      code: "host_stop_failed"
    });
  }
  await delay(250);
  const online = await hostOnline();
  if (online) throw Object.assign(new Error("O host continuou respondendo após o pedido de parada."), { code: "host_stop_unconfirmed" });
  return { ok: true, host: "offline", stopped: true };
}

async function main(args) {
  const [command, action, ...rest] = args;

  if (!command || command === "help" || command === "--help") return usage();

  if (command === "startup" && ["install", "remove", "status"].includes(action)) return startupTask(action);

  if (command === "host" && action === "start") return await startHost();
  if (command === "host" && action === "stop") return await stopHost();
  if (command === "manifest") return await getManifest();

  if (command === "status" || command === "diagnose") {
    const status = await readStatus();
    if (command === "diagnose") {
      status.manifest = await getManifest();
      status.startup = await startupTask("status");
    }
    return status;
  }

  if (command === "sources" && action === "list") {
    const state = await api("/state");
    return { ok: true, sources: state.sources, count: state.sources.length };
  }

  if (command === "source" && action === "add") {
    const link = rest.find(value => !value.startsWith("--"));
    if (!link) throw Object.assign(new Error("Informe o link do Telegram."), { code: "missing_link" });
    const backfill = !rest.includes("--no-history") && !rest.includes("--no-backfill");
    const result = await api("/sources", "POST", { link, backfill });
    return { ok: true, source: result.source };
  }

  if (command === "source" && ["pause", "resume", "disable"].includes(action)) {
    const id = rest[0];
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      throw Object.assign(new Error("Informe o ID válido da fonte."), { code: "invalid_source_id" });
    }
    if (action === "disable") {
      return await api(`/sources/${id}/remove`, "POST", {});
    }
    return await api(`/sources/${id}/active`, "POST", { active: action === "resume" });
  }

  if (command === "monitor" && ["start", "stop"].includes(action)) {
    const result = await api(action === "start" ? "/monitor/start" : "/monitor/stop", "POST", {});
    return { ok: true, monitoring: action === "start", result };
  }

  if (command === "downloads" && action === "verify") return await verifyDownloads(rest[0] ?? 500);

  if (command === "cloud" && action === "curate-telegram") {
    const requested = Number(rest[0] || 1000);
    const limit = Number.isSafeInteger(requested) ? Math.min(5000, Math.max(1, requested)) : 1000;
    return await api("/cloud/curate-from-telegram", "POST", { limit });
  }
  if (command === "cloud" && action === "status") {
    return await api("/cloud/state");
  }

  if (command === "restore") {
    if (action === "status") return await api("/cloud/restore/state");
    if (["start","stop"].includes(action)) return await api("/cloud/restore/" + action,"POST",{});
    throw new Error("Use restore start, restore stop ou restore status.");
  }
  if (command === "cloud" && action === "refresh") {
    return await api("/cloud/refresh", "POST", {});
  }

  if (command === "cloud" && action === "sync" && ["start", "stop"].includes(rest[0])) {
    return await api("/cloud/sync/" + rest[0], "POST", {});
  }

  if (command === "gallery" && action === "page") {
    const requested = Number(rest[0] || 24);
    const limit = Number.isSafeInteger(requested) ? Math.min(48, Math.max(1, requested)) : 24;
    return await api("/cloud/gallery?limit=" + limit);
  }

  if (command === "curate") {
    const id = action;
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      throw Object.assign(new Error("Informe o UUID da ocorr?ncia da galeria."), { code: "invalid_occurrence_id" });
    }
    const payload = JSON.parse(rest.join(" "));
    return await api("/cloud/curate", "POST", { ...payload, id });
  }

  if (command === "logs") {
    const requested = Number(action ?? 30);
    const limit = Number.isSafeInteger(requested) ? Math.min(80, Math.max(1, requested)) : 30;
    const state = await api("/state");
    return { ok: true, logs: state.logs.slice(-limit), count: Math.min(limit, state.logs.length) };
  }

  if (command === "folder" && action === "set") {
    const folder = rest.join(" ").trim();
    if (!folder) throw Object.assign(new Error("Informe o caminho absoluto da pasta."), { code: "missing_path" });
    const result = await api("/settings/download-folder", "POST", { path: folder });
    return { ok: true, download_root: result.downloadRoot };
  }

  throw Object.assign(new Error("Comando não reconhecido. Consulte help."), { code: "unknown_command" });
}

try {
  output(await main(process.argv.slice(2)));
} catch (error) {
  output({
    ok: false,
    code: error?.code || "collector_error",
    status: error?.status,
    error: String(error?.message || error).slice(0, 500)
  }, 1);
}
