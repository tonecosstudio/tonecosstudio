import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Store } from "./store.js";
import { protect, unprotect } from "./security.js";
import { TelegramService } from "./telegram.js";
import { Downloader } from "./downloader.js";
import { CloudSync } from "./cloud.js";
import { applyLocalCuration, cloudDuplicateReference } from "./curation.js";
import { safeErrorMessage, sourceFolderPath, parseTelegramPostMetadata, commonDirectory } from "./core.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "web");
const APP_DATA = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "TelegramImageCollector");
const PORT = Number(process.env.TG_COLLECTOR_PORT || 17640);
const HOST = "127.0.0.1";
const BASE_URL = `http://${HOST}:${PORT}`;
const APP_TOKEN = randomBytes(32).toString("base64url");
const SECRET_FILE = path.join(APP_DATA, "secrets.dpapi");
const DEFAULT_DOWNLOADS = path.join(os.homedir(), "Pictures", "Telegram Posts");

fs.mkdirSync(APP_DATA, { recursive: true });
const store = new Store(APP_DATA);
if (!store.getSetting("downloadRoot")) store.setSetting("downloadRoot", DEFAULT_DOWNLOADS);

let secretsCache = null;
let secretsReadPromise = null;

async function readSecrets() {
  if (secretsCache) return { ...secretsCache };
  if (secretsReadPromise) return { ...(await secretsReadPromise) };

  secretsReadPromise = (async () => {
    if (!fs.existsSync(SECRET_FILE)) return {};
    const raw = await unprotect(fs.readFileSync(SECRET_FILE));
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Arquivo de credenciais inv\u00e1lido.");
    secretsCache = data;
    return data;
  })();
  try {
    return { ...(await secretsReadPromise) };
  } finally {
    secretsReadPromise = null;
  }
}

async function writeSecrets(data) {
  const encrypted = await protect(JSON.stringify(data));
  const temp = SECRET_FILE + ".tmp";
  fs.writeFileSync(temp, encrypted, { mode: 0o600 });
  fs.renameSync(temp, SECRET_FILE);
  secretsCache = { ...data };
}

function log(level, message) {
  const safe = safeErrorMessage(message);
  store.log(level, safe);
  process.stdout.write(`[${level.toUpperCase()}] ${safe}\n`);
}

const telegram = new TelegramService({ store, readSecrets, writeSecrets, emitLog: log });
const downloader = new Downloader({
  store,
  telegram,
  getDownloadRoot: () => store.getSetting("downloadRoot", DEFAULT_DOWNLOADS),
  emitLog: log,
  concurrency: 5
});

const cloud = new CloudSync({ store, readSecrets, writeSecrets, emitLog: log, getDownloadRoot: () => store.getSetting("downloadRoot", DEFAULT_DOWNLOADS) });

telegram.setMessageHandler((source, messages) => downloader.enqueueMessages(source, messages));

telegram.on("state", state => {
  if (state.authenticated) downloader.start();
});

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml"
};

function sendJson(response, status, data) {
  const body = JSON.stringify(data);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(body);
}

async function readJson(request, maxBytes = 256 * 1024) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > maxBytes) throw new Error("A solicitaÃ§Ã£o excedeu o tamanho permitido.");
    chunks.push(chunk);
  }
  if (!length) return {};
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Corpo JSON invÃ¡lido.");
  }
  return parsed;
}

function authorize(request, response) {
  const host = String(request.headers.host ?? "").toLowerCase();
  if (host !== `${HOST}:${PORT}` && host !== `localhost:${PORT}`) {
    sendJson(response, 403, { ok: false, error: "Origem local invÃ¡lida." });
    return false;
  }

  const origin = request.headers.origin;
  if (origin && origin !== BASE_URL) {
    sendJson(response, 403, { ok: false, error: "RequisiÃ§Ã£o externa bloqueada." });
    return false;
  }

  if (request.headers["x-app-token"] !== APP_TOKEN) {
    sendJson(response, 401, { ok: false, error: "SessÃ£o local expirada. Atualize a pÃ¡gina." });
    return false;
  }
  return true;
}

function statePayload() {
  return {
    ok: true,
    telegram: telegram.status(),
    monitoring: telegram.monitoring,
    sources: store.listSources(),
    summary: store.summary(),
    cloud: cloud.status(),
    downloadRoot: store.getSetting("downloadRoot", DEFAULT_DOWNLOADS),
    runtime: {
      dataDirectory: APP_DATA,
      databasePresent: fs.existsSync(path.join(APP_DATA, "state.sqlite")),
      credentialsPresent: fs.existsSync(SECRET_FILE),
      userProfile: process.env.USERPROFILE || null,
      localAppData: process.env.LOCALAPPDATA || null,
      homeDirectory: os.homedir()
    },
    logs: store.recentLogs(80)
  };
}

function openFolder(folder) {
  if (process.platform !== "win32") throw new Error("Abrir pasta estÃ¡ disponÃ­vel nesta versÃ£o para Windows.");
  const child = spawn("explorer.exe", [folder], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
}

async function api(request, response, url) {
  if (!authorize(request, response)) return;
  const method = request.method;
  const pathname = url.pathname;

  if (method === "GET" && pathname === "/api/heartbeat") {
    sendJson(response, 200, { ok: true, now: Date.now(), uptime_seconds: Math.floor(process.uptime()) });
    return;
  }

  if (method === "GET" && pathname === "/api/state") {
    sendJson(response, 200, statePayload());
    return;
  }

  if (method === "GET" && pathname === "/api/cloud/state") {
    sendJson(response, 200, { ok: true, cloud: cloud.status() });
    return;
  }

  if (method === "POST" && pathname === "/api/cloud/login") {
    const body = await readJson(request, 64 * 1024);
    const result = await cloud.login(body.email, body.password);
    sendJson(response, 200, { ok: true, cloud: result });
    return;
  }

  if (method === "POST" && pathname === "/api/cloud/logout") {
    const result = await cloud.logout();
    sendJson(response, 200, { ok: true, cloud: result });
    return;
  }

  if (method === "POST" && pathname === "/api/cloud/refresh") {
    const dashboard = await cloud.refreshDashboard();
    sendJson(response, 200, { ok: true, dashboard, cloud: cloud.status() });
    return;
  }

  if (method === "POST" && pathname === "/api/cloud/sync/start") {
    const result = await cloud.startSync();
    sendJson(response, 202, result);
    return;
  }

  if (method === "POST" && pathname === "/api/cloud/sync/stop") {
    const result = await cloud.stopSync();
    sendJson(response, 200, result);
    return;
  }

  if (method === "GET" && pathname === "/api/cloud/restore/state") {
    sendJson(response, 200, { ok: true, restore: cloud.restoreStatus() });
    return;
  }

  if (method === "POST" && pathname === "/api/cloud/restore/start") {
    const result = await cloud.startRestore();
    sendJson(response, 202, result);
    return;
  }

  if (method === "POST" && pathname === "/api/cloud/restore/stop") {
    const result = await cloud.stopRestore();
    sendJson(response, 200, result);
    return;
  }

  if (method === "GET" && pathname === "/api/cloud/gallery/taxonomy") {
    const taxonomy = await cloud.galleryTaxonomy({
      classificationStatus: url.searchParams.get("status"),
      search: url.searchParams.get("q")
    });
    sendJson(response, 200, { ok: true, taxonomy });
    return;
  }

  if (method === "GET" && pathname === "/api/cloud/gallery") {
    const cursorCreatedAt = url.searchParams.get("cursor_created_at");
    const cursorId = url.searchParams.get("cursor_id");
    const result = await cloud.gallery({
      limit: Number(url.searchParams.get("limit") || 24),
      cursorCreatedAt,
      cursorId,
      classificationStatus: url.searchParams.get("status"),
      studio: url.searchParams.get("studio"),
      franchise: url.searchParams.get("franchise"),
      search: url.searchParams.get("q")
    });
    result.items = Array.isArray(result.items) ? result.items.map(({ image_url, imageUrl, preview_path, previewPath, storage_path, storagePath, ...item }) => item) : [];
    sendJson(response, 200, { ok: true, ...result });
    return;
  }

  if (method === "POST" && pathname === "/api/cloud/curate-from-telegram") {
    const body = await readJson(request, 16 * 1024);
    const result = await cloud.curateFromTelegram(body.limit ?? 1000);
    log("success", "Merge Telegram concluÃ­do: " + result.organized + " organizado(s), " + result.review + " em revisÃ£o, " + result.failed + " falha(s).");
    sendJson(response, 200, { ok: true, ...result });
    return;
  }
  if (method === "POST" && pathname === "/api/cloud/curate") {
    const body = await readJson(request, 64 * 1024);
    if (!body.localId) throw new Error("A ocorr?ncia local ? necess?ria para organizar o arquivo sem criar uma segunda biblioteca.");
    const local = await applyLocalCuration({
      store,
      downloadRoot: store.getSetting("downloadRoot", DEFAULT_DOWNLOADS),
      localId: body.localId,
      fields: body,
      emitLog: log
    });
    let remote = null;
    let cloudSyncPending = false;
    try {
      remote = await cloud.curate({
        ...body,
        fileName: path.basename(local.file_path),
        curatedFolder: local.curated_folder,
        duplicateState: local.duplicate_state,
        duplicateOf: cloudDuplicateReference(local.duplicate_state, local.canonical_occurrence_id, body.duplicateOf)
      });
      store.markCloudCurated(body.localId);
    } catch (error) {
      store.markCloudCurationFailed(body.localId, error.message);
      cloudSyncPending = true;
      log("warning", "Curadoria local conclu?da; atualiza??o Supabase ficou na fila: " + safeErrorMessage(error));
    }
    sendJson(response, 200, { ok: true, local, remote, cloud_sync_pending: cloudSyncPending });
    return;
  }

  if (method === "POST" && pathname === "/api/telegram/config") {
    const body = await readJson(request);
    await telegram.beginLogin({ apiId: body.apiId, apiHash: body.apiHash });
    sendJson(response, 202, { ok: true, telegram: telegram.status() });
    return;
  }

  if (method === "POST" && pathname === "/api/telegram/login/submit") {
    const body = await readJson(request);
    if (typeof body.value !== "string" || !body.value.trim()) throw new Error("Informe o valor solicitado pelo Telegram.");
    telegram.submitPrompt(body.value);
    sendJson(response, 202, { ok: true, telegram: telegram.status() });
    return;
  }

  if (method === "POST" && pathname === "/api/telegram/login/retry") {
    await telegram.beginLogin();
    sendJson(response, 202, { ok: true, telegram: telegram.status() });
    return;
  }

  if (method === "POST" && pathname === "/api/telegram/logout") {
    await telegram.logout();
    downloader.stop();
    sendJson(response, 200, { ok: true, telegram: telegram.status() });
    return;
  }

  if (method === "POST" && pathname === "/api/sources") {
    const body = await readJson(request);
    const source = await telegram.addSource({
      link: body.link,
      backfill: body.backfill !== false
    });
    if (telegram.monitoring) downloader.start();
    sendJson(response, 201, { ok: true, source });
    return;
  }

  const sourceOpenFolder = pathname.match(/^\/api\/sources\/([0-9a-f-]+)\/open-folder$/i);
  if (method === "POST" && sourceOpenFolder) {
    const source = store.getSource(sourceOpenFolder[1]);
    if (!source) throw new Error("Fonte nÃ£o encontrada.");
    const root = path.resolve(store.getSetting("downloadRoot", DEFAULT_DOWNLOADS));
    const sourcePaths = store.sourceMediaPaths(source.id);
    const folder = sourcePaths.length ? commonDirectory(root, sourcePaths) : sourceFolderPath(root, source.folder_name);
    fs.mkdirSync(folder, { recursive: true });
    openFolder(folder);
    sendJson(response, 200, { ok: true, folder });
    return;
  }
  const sourceActive = pathname.match(/^\/api\/sources\/([0-9a-f-]+)\/active$/i);
  if (method === "POST" && sourceActive) {
    const body = await readJson(request);
    await telegram.setSourceActive(sourceActive[1], Boolean(body.active));
    sendJson(response, 200, { ok: true });
    return;
  }

  const sourceRemove = pathname.match(/^\/api\/sources\/([0-9a-f-]+)\/remove$/i);
  if (method === "POST" && sourceRemove) {
    await telegram.setSourceActive(sourceRemove[1], false);
    sendJson(response, 200, { ok: true, message: "Fonte desativada. HistÃ³rico e arquivos foram preservados." });
    return;
  }

  if (method === "POST" && pathname === "/api/monitor/start") {
    if (!telegram.status().authenticated) throw new Error("Entre na sua conta Telegram primeiro.");
    await telegram.startMonitoring();
    downloader.start();
    sendJson(response, 200, { ok: true });
    return;
  }

  if (method === "POST" && pathname === "/api/monitor/stop") {
    telegram.stopMonitoring();
    sendJson(response, 200, { ok: true });
    return;
  }

  if (method === "POST" && pathname === "/api/settings/download-folder") {
    const body = await readJson(request);
    const folder = path.resolve(String(body.path ?? "").trim());
    if (!path.isAbsolute(folder) || folder.length < 5) throw new Error("Pasta de destino invÃ¡lida.");
    fs.mkdirSync(folder, { recursive: true });
    store.setSetting("downloadRoot", folder);
    log("success", "Pasta de destino atualizada.");
    sendJson(response, 200, { ok: true, downloadRoot: folder });
    return;
  }

  if (method === "POST" && pathname === "/api/settings/open-folder") {
    openFolder(store.getSetting("downloadRoot", DEFAULT_DOWNLOADS));
    sendJson(response, 200, { ok: true });
    return;
  }

  sendJson(response, 404, { ok: false, error: "Rota nÃ£o encontrada." });
}

function isLoopbackRequest(request) {
  const host = String(request.headers.host ?? "").toLowerCase();
  const allowedHost = host === `${HOST}:${PORT}` || host === `localhost:${PORT}`;
  const remote = String(request.socket.remoteAddress ?? "");
  const loopback = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
  return allowedHost && loopback;
}

const MCP_MANIFEST = {
  name: "telegram-image-collector",
  protocol: "ordax.local-command-bridge/1",
  transport: "local-http-bootstrap-and-json-cli",
  cli: "node host/cli.js",
  commands: [
    "host start|stop",
    "startup install|remove|status",
    "manifest",
    "diagnose",
    "status",
    "sources list",
    "source add <telegram-link> [--no-history]",
    "source pause <source-id>",
    "source resume <source-id>",
    "source disable <source-id>",
    "monitor start|stop",
    "logs [limit]",
    "downloads verify [limit]",
    "cloud status",
    "cloud curate-telegram [limit]",
    "cloud sync start|stop",
    "restore start|stop|status",
    "gallery page [limit]",
    "curate <occurrence-id> <json>",
    "cloud refresh",
    "folder set <absolute-path>"
  ],
  guarantees: [
    "json-output",
    "headless-operation",
    "loopback-only",
    "telegram-secrets-remain-dpapi-protected"
  ]
};

async function serve(request, response) {
  const url = new URL(request.url || "/", BASE_URL);

  if (url.pathname === "/mcp/manifest") {
    if (request.method !== "GET") {
      sendJson(response, 405, { ok: false, error: "MÃ©todo nÃ£o permitido." });
      return;
    }
    if (!isLoopbackRequest(request)) {
      sendJson(response, 403, { ok: false, error: "Manifesto disponÃ­vel somente no computador local." });
      return;
    }
    sendJson(response, 200, { ok: true, ...MCP_MANIFEST });
    return;
  }

  if (url.pathname === "/api/mcp/bootstrap") {
    if (request.method !== "GET") {
      sendJson(response, 405, { ok: false, error: "MÃ©todo nÃ£o permitido." });
      return;
    }
    if (!isLoopbackRequest(request) || request.headers.origin) {
      sendJson(response, 403, { ok: false, error: "AutenticaÃ§Ã£o MCP permitida somente a processos locais." });
      return;
    }
    sendJson(response, 200, {
      ok: true,
      protocol: MCP_MANIFEST.protocol,
      token: APP_TOKEN
    });
    return;
  }

  if (url.pathname.startsWith("/api/")) {
    try {
      await api(request, response, url);
    } catch (error) {
      log("error", safeErrorMessage(error));
      sendJson(response, 400, { ok: false, error: safeErrorMessage(error) });
    }
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    sendJson(response, 405, { ok: false, error: "MÃ©todo nÃ£o permitido." });
    return;
  }

  let relative = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  if (!["index.html", "app.js", "styles.css"].includes(relative)) {
    sendJson(response, 404, { ok: false, error: "Arquivo nÃ£o encontrado." });
    return;
  }

  const file = path.join(WEB, relative);
  let body = fs.readFileSync(file);
  if (relative === "index.html") {
    body = Buffer.from(body.toString("utf8").replaceAll("__LOCAL_TOKEN__", APP_TOKEN), "utf8");
  }
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "connect-src 'self'",
    "img-src 'self' data: https://*.supabase.co",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'"
  ].join("; ");

  response.writeHead(200, {
    "content-type": MIME[path.extname(file)] || "application/octet-stream",
    "content-length": body.length,
    "cache-control": "no-store",
    "content-security-policy": csp,
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY"
  });
  response.end(request.method === "HEAD" ? undefined : body);
}

const server = http.createServer((request, response) => {
  serve(request, response).catch(error => {
    if (!response.headersSent) sendJson(response, 500, { ok: false, error: safeErrorMessage(error) });
    else response.destroy();
    log("error", safeErrorMessage(error));
  });
});

server.listen(PORT, HOST, async () => {
  log("success", `Host local iniciado em ${BASE_URL}.`);
  if (process.argv.includes("--open")) {
    const child = spawn("cmd.exe", ["/c", "start", "", BASE_URL], {
      detached: true, stdio: "ignore", windowsHide: true
    });
    child.unref();
  }

  cloud.resumeSavedSession().catch(error => log("warning", "N?o foi poss?vel retomar a biblioteca Supabase: " + safeErrorMessage(error)));

  try {
    await telegram.resumeSavedLogin();
  } catch (error) {
    log("warning", "Nenhuma sessÃ£o Telegram disponÃ­vel. Configure sua API no painel. " + safeErrorMessage(error));
  }
});

async function shutdown() {
  cloud.shutdownWorkers().catch(() => {});
  telegram.stopMonitoring();
  downloader.stop();
  try { await telegram.client?.disconnect(); } catch {}
  server.close(() => {
    store.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);