import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { safeSegment, parseTelegramPostMetadata } from "./core.js";
import { applyLocalCuration } from "./curation.js";
import { validateWebp } from "./webp.js";
import { CollectorAgentClient } from "./collector-agent.js";

const SUPABASE_URL = String(
  process.env.TG_COLLECTOR_SUPABASE_URL || "https://icmtmaakjucmuzxnofkd.supabase.co"
).replace(/\/$/, "");
const SUPABASE_KEY = String(
  process.env.TG_COLLECTOR_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_h9x4WUMkP0UbYKobAdEmHQ_addApzP6"
);
const BUCKET = "tonart-collector-assets";
const TUS_CHUNK_BYTES = 6 * 1024 * 1024;
const TUS_RESUMABLE = "1.0.0";

class CloudError extends Error {
  constructor(message, { status = 0, code = "cloud_error", quota = false } = {}) {
    super(message);
    this.name = "CloudError";
    this.status = status;
    this.code = code;
    this.quota = quota;
  }
}

function encodeObjectPath(value) {
  return String(value).split("/").map(part => encodeURIComponent(part)).join("/");
}

function safeText(value, max = 500) {
  return String(value ?? "").replace(/[\r\n\t]+/g, " ").slice(0, max);
}

function parseJson(text) {
  try { return text ? JSON.parse(text) : null; } catch { return null; }
}

function mimeExtension(filePath, mime) {
  const ext = path.extname(filePath).toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"].includes(ext)) return ext === ".jpeg" ? ".jpg" : ext;
  const byMime = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/bmp": ".bmp"
  };
  return byMime[mime] || ".img";
}

async function hashFile(filePath) {
  return await new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = fs.createReadStream(filePath);
    let size = 0;
    stream.on("data", chunk => { size += chunk.length; hash.update(chunk); });
    stream.once("error", reject);
    stream.once("end", () => resolve({ size, sha256: hash.digest("hex") }));
  });
}

function errorFromResponse(status, raw) {
  const payload = parseJson(raw);
  const message = safeText(
    payload?.message || payload?.msg || payload?.error_description ||
    payload?.error || raw || `Supabase respondeu HTTP ${status}.`,
    500
  );
  const lower = message.toLowerCase();
  const quota = status === 413 || status === 507 ||
    /quota|storage limit|maximum storage|exceed.*storage|not enough storage|file size limit/.test(lower);
  return new CloudError(message, {
    status,
    quota,
    code: quota ? "storage_quota_exceeded" : `supabase_http_${status}`
  });
}

export class CloudSync {
  constructor({ store, readSecrets, writeSecrets, emitLog, getDownloadRoot }) {
    this.store = store;
    this.readSecrets = readSecrets;
    this.writeSecrets = writeSecrets;
    this.emitLog = emitLog;
    this.getDownloadRoot = getDownloadRoot;
    this.agent = new CollectorAgentClient({ supabaseUrl: SUPABASE_URL, publishableKey: SUPABASE_KEY, bucket: BUCKET, readSecrets, store });
    this.machineConnected = false;
    this.session = null;
    this.user = null;
    this.lastDashboard = null;
    this.lastError = null;
    this.syncRunning = false;
    this.syncConcurrency = Math.max(1, Math.min(5, Number(store.getSetting("cloudSyncConcurrency", "5")) || 5));
    this.curationConcurrency = Math.max(1, Math.min(5, Number(store.getSetting("cloudCurationConcurrency", "5")) || 5));
    this.syncEnabled = store.getSetting("cloudSyncEnabled", "0") === "1";
    this.stopRequested = false;
    this.quotaPaused = false;
    this.workerPromise = null;
    this.localCurationSweepPromise = null;
    this.startedAt = null;
    this.storageBudgetBytes = 0;
    this.restoreEnabled = store.getSetting("cloudRestoreEnabled", "0") === "1";
    this.restoreRunning = false;
    this.restoreStopRequested = false;
    this.restorePromise = null;
    this.restoreProgress = parseJson(store.getSetting("cloudRestoreProgress", "")) || { restored: 0, skipped: 0, total: 0, complete: false, cursor_created_at: null, cursor_id: null };
  }

  async saveSession(session) {
    const secrets = await this.readSecrets();
    const next = { ...secrets, supabaseSession: session };
    await this.writeSecrets(next);
    this.session = session;
    this.user = session.user || null;
  }

  async clearSession() {
    const secrets = await this.readSecrets();
    const { supabaseSession, ...rest } = secrets;
    await this.writeSecrets(rest);
    this.session = null;
    this.user = null;
  }

  async authRequest(grantType, body) {
    const response = await fetch(
      `${SUPABASE_URL}/auth/v1/token?grant_type=${encodeURIComponent(grantType)}`,
      {
        method: "POST",
        headers: {
          apikey: SUPABASE_KEY,
          "content-type": "application/json",
          accept: "application/json"
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30000)
      }
    );
    const raw = await response.text();
    if (!response.ok) throw errorFromResponse(response.status, raw);
    const payload = parseJson(raw);
    if (!payload?.access_token || !payload?.refresh_token || !payload?.user?.id) {
      throw new CloudError("Supabase Auth retornou uma sessÃƒÂ£o incompleta.");
    }
    return {
      access_token: payload.access_token,
      refresh_token: payload.refresh_token,
      token_type: payload.token_type || "bearer",
      expires_in: Number(payload.expires_in || 3600),
      expires_at: Number(payload.expires_at || (Math.floor(Date.now() / 1000) + Number(payload.expires_in || 3600))),
      user: { id: payload.user.id, email: payload.user.email || null }
    };
  }

  async login(email, password) {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || typeof password !== "string" || !password) {
      throw new CloudError("Informe e-mail e senha vÃƒÂ¡lidos da conta administrativa TONART.", { code: "invalid_credentials_input" });
    }

    const session = await this.authRequest("password", {
      email: normalizedEmail,
      password
    });

    try {
      await this.rpcWithSession(session, "tonart_collector_dashboard", {});
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        throw new CloudError("A conta autenticou, mas nÃƒÂ£o estÃƒÂ¡ autorizada como administradora da biblioteca TONART.", {
          status: error.status,
          code: "collector_admin_required"
        });
      }
      throw error;
    }

    await this.saveSession(session);
    this.lastError = null;
    this.store.setSetting("cloudSyncEnabled", "1");
    this.syncEnabled = true;
    this.refreshDashboard().catch(() => {});
    this.startSync();
    this.emitLog("success", `Biblioteca TONART conectada para ${normalizedEmail}.`);
    return this.status();
  }

  async resumeSavedSession() {
    const machineToken = await this.agent.getToken().catch(() => null);
    if (machineToken) {
      try {
        this.lastDashboard = await this.agent.dashboard();
        this.machineConnected = true;
        this.lastError = null;
        if (this.syncEnabled) this.startSync();
        if (this.restoreEnabled) this.startRestore();
        this.emitLog("success", "Biblioteca TONART conectada pela identidade de mÃƒÂ¡quina.");
        return this.status();
      } catch (error) {
        this.lastError = safeText(error.message);
        if (error.status === 401 || error.status === 403) {
          this.machineConnected = false;
          this.agent.tokenCache = null;
        } else {
          // Preserve machine authentication and start the durable local queue even when dashboard telemetry is unavailable.
          this.machineConnected = true;
          if (this.syncEnabled) {
            this.startSync().catch(startError => {
              this.lastError = safeText(startError.message);
              this.emitLog("error", "Cloud queue could not start: " + safeText(startError.message, 180));
            });
          }
          this.emitLog("warning", "Machine dashboard unavailable; local cloud queue will continue: " + safeText(error.message, 180));
          return this.status();
        }
      }
    }

    const secrets = await this.readSecrets();
    if (!secrets?.supabaseSession?.refresh_token) return this.status();
    this.session = secrets.supabaseSession;
    this.user = this.session.user || null;

    try {
      await this.ensureFreshSession();
      const dashboard = await this.dashboard();
      this.lastDashboard = dashboard;
      this.machineConnected = false;
      this.lastError = null;
      if (this.syncEnabled) this.startSync();
      if (this.restoreEnabled) this.startRestore();
    } catch (error) {
      this.lastError = safeText(error.message);
      if (error.status === 401 || error.status === 403) {
        this.session = null;
        this.user = null;
      }
    }
    return this.status();
  }

  async refreshSession() {
    const current = this.session || (await this.readSecrets()).supabaseSession;
    if (!current?.refresh_token) {
      throw new CloudError("Conecte a conta Supabase no painel para continuar.", { code: "cloud_auth_required" });
    }
    const refreshed = await this.authRequest("refresh_token", { refresh_token: current.refresh_token });
    await this.saveSession(refreshed);
    return refreshed;
  }

  async ensureFreshSession(force = false) {
    if (!this.session?.refresh_token) {
      const secrets = await this.readSecrets();
      this.session = secrets?.supabaseSession || null;
      this.user = this.session?.user || null;
    }
    if (!this.session?.refresh_token) {
      throw new CloudError("Biblioteca na nuvem desconectada.", { code: "cloud_auth_required" });
    }
    const expiresAt = Number(this.session.expires_at || 0) * 1000;
    if (force || !expiresAt || expiresAt <= Date.now() + 90_000) {
      return await this.refreshSession();
    }
    return this.session;
  }

  async requestWithSession(url, init = {}, session) {
    const activeSession = session || await this.ensureFreshSession();
    const headers = new Headers(init.headers || {});
    headers.set("apikey", SUPABASE_KEY);
    headers.set("authorization", `Bearer ${activeSession.access_token}`);
    if (init.body && !(init.body instanceof ReadableStream) && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    const response = await fetch(url, {
      ...init,
      headers,
      signal: init.signal || AbortSignal.timeout(60000)
    });
    return response;
  }

  async request(url, init = {}) {
    let session = await this.ensureFreshSession();
    let response = await this.requestWithSession(url, init, session);
    if (response.status === 401) {
      session = await this.refreshSession();
      response = await this.requestWithSession(url, init, session);
    }
    return response;
  }

  async requestJson(url, { method = "GET", body, prefer, headers = {} } = {}) {
    const requestHeaders = { accept: "application/json", ...headers };
    if (prefer) requestHeaders.prefer = prefer;
    const response = await this.request(url, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(60000)
    });
    const raw = await response.text();
    if (!response.ok) throw errorFromResponse(response.status, raw);
    return parseJson(raw);
  }

  async rpcWithSession(session, name, args = {}) {
    const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        authorization: "Bearer " + session.access_token,
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(30000)
    });
    const raw = await response.text();
    if (!response.ok) throw errorFromResponse(response.status, raw);
    return parseJson(raw);
  }
  async rpc(name, args = {}) {
    return await this.requestJson(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: "POST",
      body: args,
      headers: { "content-type": "application/json" }
    });
  }

  async dashboard() {
    if (await this.agent.getToken()) {
      this.machineConnected = true;
      return await this.agent.dashboard();
    }
    this.machineConnected = false;
    return await this.rpc("tonart_collector_dashboard", {});
  }

  async refreshDashboard() {
    this.lastDashboard = await this.dashboard();
    return this.lastDashboard;
  }

  async logout() {
    this.stopRequested = true;
    this.syncEnabled = false;
    this.store.setSetting("cloudSyncEnabled", "0");
    this.store.setSetting("cloudRestoreEnabled", "0");
    this.restoreEnabled = false;
    this.restoreStopRequested = true;
    await this.clearSession();
    this.lastDashboard = null;
    this.lastError = null;
    this.emitLog("info", "Biblioteca Supabase desconectada neste computador.");
    return this.status();
  }

  status() {
    const local = this.store.cloudSummary();
    const used = Number(this.lastDashboard?.stored_bytes || 0);
    return {
      connected: Boolean(this.machineConnected || (this.session?.access_token && this.user?.id)),
      email: this.user?.email || (this.machineConnected ? "Identidade de mÃƒÂ¡quina TONART" : null),
      connection_type: this.machineConnected ? "machine" : (this.user?.id ? "user" : null),
      project: "tonecosstudio-site",
      bucket: BUCKET,
      private_bucket: true,
      sync_enabled: this.syncEnabled,
      sync_running: this.syncRunning,
      sync_paused: this.quotaPaused,
      last_error: this.lastError,
      local_queue: local,
      cloud: this.lastDashboard || null,
      storage_budget_bytes: this.storageBudgetBytes || null,
      storage_used_bytes: used,
      storage_budget_percent: this.storageBudgetBytes > 0 ? Math.min(100, Math.round((used / this.storageBudgetBytes) * 1000) / 10) : null,
      restore_enabled: this.restoreEnabled,
      restore_running: this.restoreRunning,
      restore_progress: this.restoreProgress
    };
  }

  async startSync() {
    if (await this.agent.getToken()) {
      this.machineConnected = true;
      try {
        this.lastDashboard = await this.agent.dashboard();
        this.lastError = null;
      } catch (error) {
        // Dashboard is telemetry; a temporary dashboard failure must not block asset sync.
        this.lastError = safeText(error.message);
        this.emitLog("warning", "Painel cloud indisponÃƒÂ­vel; a sincronizaÃƒÂ§ÃƒÂ£o continuarÃƒÂ¡ usando a fila local: " + safeText(error.message, 180));
      }
    } else {
      await this.ensureFreshSession();
      this.machineConnected = false;
    }
    this.store.setSetting("cloudSyncEnabled", "1");
    this.syncEnabled = true;
    this.stopRequested = false;
    this.quotaPaused = false;
    this.store.resumeCloudQueue();
    if (!this.workerPromise) {
      this.workerPromise = this.drain().finally(() => { this.workerPromise = null; });
    }
    if (!this.localCurationSweepPromise) {
      let sourceIds = null;
      try { const configured = JSON.parse(this.store.getSetting("localCurationSourceIds", "null")); if (Array.isArray(configured)) sourceIds = configured.slice(0, 5); } catch {}
      this.localCurationSweepPromise = this.curateFromTelegram(5000, sourceIds)
        .then(result => this.emitLog("info", "Local curation sweep completed: organized=" + result.organized + " review=" + result.review + " failed=" + result.failed))
        .catch(error => this.emitLog("warning", "Local curation sweep paused: " + safeText(error.message, 180)))
        .finally(() => { this.localCurationSweepPromise = null; });
    }
    return { ok: true, sync_enabled: true };
  }

  async stopSync() {
    this.syncEnabled = false;
    this.stopRequested = true;
    this.store.setSetting("cloudSyncEnabled", "0");
    return { ok: true, stopping: this.syncRunning };
  }

  async shutdownWorkers() {
    // Stop only in-memory workers; keep persisted flags for the next host start.
    this.stopRequested = true;
    this.restoreStopRequested = true;
    return { ok: true, sync_running: this.syncRunning, restore_running: this.restoreRunning };
  }

  async drain() {
    if (this.syncRunning) return;
    this.syncRunning = true;
    this.startedAt = new Date().toISOString();
    this.lastError = null;
    try {
      try {
        await this.refreshDashboard();
      } catch (error) {
        // Cloud queue must remain independent from dashboard/RPC availability.
        this.lastError = safeText(error.message);
        this.emitLog("warning", "Painel cloud indisponÃƒÂ­vel; mantendo sincronizaÃƒÂ§ÃƒÂ£o da fila: " + safeText(error.message, 180));
      }
      let lastDashboardRefresh = Date.now();
      while (this.syncEnabled && !this.stopRequested && !this.quotaPaused) {
        const mediaRows = this.store.claimCloudMedia(this.syncConcurrency);
        const curationRows = this.store.claimCloudCurations(this.curationConcurrency);
        const tasks = [];
        for (const row of mediaRows) {
          tasks.push((async () => {
            try {
              await this.syncOne(row);
            } catch (error) {
              this.lastError = safeText(error.message);
              if (error.quota) {
                this.store.markCloudFailed(row.id, error.message, 86400, true);
                this.quotaPaused = true;
                this.emitLog("warning", "SincronizaÃƒÂ§ÃƒÂ£o pausada: a cota Supabase foi atingida. Os arquivos locais foram preservados.");
              } else {
                const attempt = Math.max(1, Number(row.cloud_attempts || 0) + 1);
                const retrySeconds = Math.min(3600, 30 * (2 ** Math.min(attempt, 6)));
                this.store.markCloudFailed(row.id, error.message, retrySeconds, false);
                this.emitLog("warning", "SincronizaÃƒÂ§ÃƒÂ£o pendente para " + row.message_id + ": " + safeText(error.message, 180));
                if (error.status === 401 || error.status === 403) {
                  this.syncEnabled = false;
                  this.stopRequested = true;
                  this.store.setSetting("cloudSyncEnabled", "0");
                }
              }
            }
          })());
        }
        for (const row of curationRows) {
          tasks.push((async () => {
            try {
              await this.syncCuration(row);
              this.store.markCloudCurated(row.id);
            } catch (error) {
              this.store.markCloudCurationFailed(row.id, error.message);
              this.lastError = safeText(error.message);
              this.emitLog("warning", "Metadados da curadoria aguardam sincronizaÃƒÂ§ÃƒÂ£o: " + safeText(error.message, 180));
              if (error.status === 401 || error.status === 403) {
                this.syncEnabled = false;
                this.stopRequested = true;
                this.store.setSetting("cloudSyncEnabled", "0");
              }
            }
          })());
        }
        if (tasks.length) {
          await Promise.all(tasks);
          if (Date.now() - lastDashboardRefresh >= 30000) {
            try {
              await this.refreshDashboard();
            } catch (error) {
              // Do not terminate active uploads just because a dashboard refresh failed.
              this.lastError = safeText(error.message);
              this.emitLog("warning", "Dashboard refresh failed; uploads remain active: " + safeText(error.message, 180));
            } finally {
              lastDashboardRefresh = Date.now();
            }
          }
          continue;
        }
        await new Promise(resolve => setTimeout(resolve, 2200));
      }
    } catch (error) {
      this.lastError = safeText(error.message);
      this.emitLog("error", "Fila da biblioteca Supabase interrompida: " + safeText(error.message, 250));
    } finally {
      this.syncRunning = false;
    }
  }
  async restRows(table, query) {
    const url = `${SUPABASE_URL}/rest/v1/${table}?${query}`;
    const rows = await this.requestJson(url);
    return Array.isArray(rows) ? rows : [];
  }

  async upsert(table, conflict, row) {
    const url = `${SUPABASE_URL}/rest/v1/${table}?on_conflict=${encodeURIComponent(conflict)}`;
    const rows = await this.requestJson(url, {
      method: "POST",
      body: [row],
      prefer: "resolution=merge-duplicates,return=representation"
    });
    if (!Array.isArray(rows) || !rows[0]?.id) {
      throw new CloudError(`O Supabase nÃƒÂ£o confirmou o registro em ${table}.`);
    }
    return rows[0];
  }

  async syncSource(row) {
    if (row.source_cloud_id) return row.source_cloud_id;
    const remote = await this.upsert("tonart_collector_sources", "peer_id,topic_id", {
      local_id: row.source_id,
      peer_id: String(row.peer_id),
      peer_ref: String(row.peer_ref || row.peer_id),
      topic_id: String(row.topic_id || ""),
      link: row.link,
      chat_title: row.chat_title,
      topic_title: row.topic_title || "",
      source_type: row.source_type,
      folder_name: row.folder_name,
      active: true
    });
    this.store.setSourceCloudId(row.source_id, remote.id);
    return remote.id;
  }

  async syncPost(row, remoteSourceId) {
    if (row.post_cloud_id) return row.post_cloud_id;
    const remote = await this.upsert("tonart_collector_posts", "source_id,post_key", {
      local_id: row.post_id,
      source_id: remoteSourceId,
      post_key: row.post_key,
      first_message_id: Number(row.first_message_id),
      title: row.post_title || "Postagem",
      folder_path: row.post_folder_path || ""
    });
    this.store.setPostCloudId(row.post_id, remote.id);
    return remote.id;
  }

  async findAsset(sha256) {
    const rows = await this.restRows(
      "tonart_collector_assets",
      `select=id,storage_path,storage_status,original_size,preview_path,webp_path&sha256=eq.${encodeURIComponent(sha256)}&limit=1`
    );
    return rows[0] || null;
  }

  async ensureAsset(row, storagePath) {
    let asset = await this.findAsset(row.sha256);
    if (asset) return asset;
    asset = await this.upsert("tonart_collector_assets", "sha256", {
      sha256: row.sha256,
      storage_path: storagePath,
      original_mime: row.mime_type,
      original_size: Number(row.file_size),
      original_name: path.basename(row.file_path),
      webp_path: storagePath,
      webp_sha256: row.sha256,
      storage_status: "queued",
      conversion_status: "converted"
    });
    return asset;
  }

  async updateAsset(assetId, patch) {
    const rows = await this.requestJson(
      `${SUPABASE_URL}/rest/v1/tonart_collector_assets?id=eq.${encodeURIComponent(assetId)}`,
      { method: "PATCH", body: patch, prefer: "return=representation" }
    );
    if (!Array.isArray(rows) || !rows.length) {
      throw new CloudError("O Supabase nÃƒÂ£o confirmou a atualizaÃƒÂ§ÃƒÂ£o do arquivo.");
    }
    return rows[0];
  }

  async audit(action, entityType, entityId, details = {}) {
    if (!this.user?.id) return;
    await this.requestJson(`${SUPABASE_URL}/rest/v1/tonart_collector_audit_events`, {
      method: "POST",
      body: [{
        actor_user_id: this.user.id,
        entity_type: entityType,
        entity_id: String(entityId),
        action,
        details
      }],
      prefer: "return=minimal"
    });
  }

  async uploadSmall(filePath, storagePath, mime) {
    const stat = fs.statSync(filePath);
    const bytes = fs.readFileSync(filePath);
    const response = await this.request(
      `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodeObjectPath(storagePath)}`,
      {
        method: "POST",
        headers: {
          "content-type": mime,
          "cache-control": "31536000",
          "x-upsert": "true",
          "content-length": String(stat.size)
        },
        body: bytes,
        signal: AbortSignal.timeout(120000)
      }
    );
    const raw = await response.text();
    if (!response.ok) throw errorFromResponse(response.status, raw);
  }

  async tusHeaders(extra = {}) {
    const session = await this.ensureFreshSession();
    return {
      apikey: SUPABASE_KEY,
      authorization: `Bearer ${session.access_token}`,
      "Tus-Resumable": TUS_RESUMABLE,
      ...extra
    };
  }

  async tusUpload(row, storagePath) {
    const storageHost = `https://${new URL(SUPABASE_URL).hostname.split(".")[0]}.storage.supabase.co`;
    const endpoint = `${storageHost}/storage/v1/upload/resumable`;
    const size = Number(row.file_size);
    const metadata = [
      ["bucketName", BUCKET],
      ["objectName", storagePath],
      ["contentType", row.mime_type],
      ["cacheControl", "31536000"]
    ].map(([key, value]) => `${key} ${Buffer.from(value).toString("base64")}`).join(",");

    let uploadUrl = row.cloud_tus_url || null;
    if (uploadUrl) {
      const parsed = new URL(uploadUrl);
      if (parsed.origin !== storageHost) {
        throw new CloudError("URL de retomada TUS invÃƒÂ¡lida; o upload foi bloqueado.", { code: "invalid_tus_url" });
      }
      const head = await this.request(uploadUrl, {
        method: "HEAD",
        headers: await this.tusHeaders(),
        signal: AbortSignal.timeout(30000)
      });
      if (!head.ok) {
        uploadUrl = null;
        this.store.setCloudTusUrl(row.id, null);
      }
    }

    if (!uploadUrl) {
      const create = await this.request(endpoint, {
        method: "POST",
        headers: await this.tusHeaders({
          "Upload-Length": String(size),
          "Upload-Metadata": metadata,
          "x-upsert": "true"
        }),
        signal: AbortSignal.timeout(30000)
      });
      if (!create.ok) throw errorFromResponse(create.status, await create.text());
      const location = create.headers.get("Location");
      if (!location) throw new CloudError("O Supabase nÃƒÂ£o retornou a URL da sessÃƒÂ£o TUS.");
      uploadUrl = new URL(location, storageHost).toString();
      this.store.setCloudTusUrl(row.id, uploadUrl);
    }

    while (true) {
      const head = await this.request(uploadUrl, {
        method: "HEAD",
        headers: await this.tusHeaders(),
        signal: AbortSignal.timeout(30000)
      });
      if (!head.ok) throw errorFromResponse(head.status, await head.text());
      const offset = Number(head.headers.get("Upload-Offset") || 0);
      if (offset >= size) break;
      const end = Math.min(size, offset + TUS_CHUNK_BYTES) - 1;
      const stream = fs.createReadStream(row.file_path, { start: offset, end });
      const patch = await this.request(uploadUrl, {
        method: "PATCH",
        headers: await this.tusHeaders({
          "Upload-Offset": String(offset),
          "Content-Type": "application/offset+octet-stream",
          "Content-Length": String(end - offset + 1)
        }),
        body: stream,
        duplex: "half",
        signal: AbortSignal.timeout(180000)
      });
      if (!patch.ok) throw errorFromResponse(patch.status, await patch.text());
    }
  }

  async uploadAsset(row, asset) {
    if (asset.storage_status === "stored") return;
    const size = Number(row.file_size);
    if (!Number.isSafeInteger(size) || size <= 0) {
      throw new CloudError("Tamanho de arquivo invÃƒÂ¡lido.", { code: "invalid_file_size" });
    }

    await this.updateAsset(asset.id, { storage_status: "uploading" });
    if (size > TUS_CHUNK_BYTES) await this.tusUpload(row, asset.storage_path);
    else await this.uploadSmall(row.file_path, asset.storage_path, row.mime_type);
    await this.updateAsset(asset.id, { storage_status: "stored", updated_at: new Date().toISOString() });

    this.lastDashboard = {
      ...(this.lastDashboard || {}),
      assets: Number(this.lastDashboard?.assets || 0) + 1,
      stored_assets: Number(this.lastDashboard?.stored_assets || 0) + 1,
      stored_bytes: currentBytes + size
    };
    await this.audit("asset_uploaded", "asset", asset.id, {
      sha256: row.sha256,
      bytes: size,
      storagePath: asset.storage_path
    });
  }

  async upsertOccurrence(row, remoteSourceId, remotePostId, asset, duplicateState, duplicateOf = null) {
    const metadata = parseTelegramPostMetadata({ topicTitle: row.topic_title, chatTitle: row.chat_title, postTitle: row.post_title });
    const occurrence = await this.upsert("tonart_collector_occurrences", "source_id,telegram_message_id", {
      local_id: row.id,
      source_id: remoteSourceId,
      post_id: remotePostId,
      asset_id: asset.id,
      telegram_message_id: Number(row.message_id),
      file_name: path.basename(row.file_path),
      mime_type: row.mime_type,
      source_mime_type: row.source_mime_type || null,
      source_sha256: row.source_sha256 || null,
      source_size: Number.isSafeInteger(row.source_size) ? row.source_size : null,
      conversion_version: row.conversion_version || null,
      download_status: "downloaded",
      classification_status: metadata.classificationStatus,
      studio: metadata.studio,
      franchise: metadata.franchise,
      character_name: metadata.characterName,
      curated_folder: metadata.curatedFolder,
      duplicate_state: duplicateState,
      duplicate_of: duplicateOf
    });

    if (duplicateState === "same_asset") {
      await this.audit("duplicate_detected", "occurrence", occurrence.id, {
        sha256: row.sha256,
        canonicalAssetId: asset.id,
        messageId: Number(row.message_id)
      });
    }
    return occurrence;
  }

  async curateDownloadedRow(row, duplicateState = "none", duplicateOf = null) {
    const metadata = parseTelegramPostMetadata({ topicTitle: row.topic_title, chatTitle: row.chat_title, postTitle: row.post_title });
    if (metadata.classificationStatus !== "classified") {
      this.store.saveLocalCuration(row.id, { fileName: path.basename(row.file_path || ""), ...metadata, classificationStatus: "review", duplicateState, duplicateOf, note: "Metadados Telegram insuficientes; revisÃƒÂ£o necessÃƒÂ¡ria." });
      return { review: true };
    }
    const fileName = metadata.characterName + " [" + row.message_id + "].webp";
    return await applyLocalCuration({
      store: this.store,
      downloadRoot: this.getDownloadRoot(),
      localId: row.id,
      fields: { ...metadata, fileName, duplicateState, duplicateOf, note: "Metadados explÃƒÂ­citos da legenda Telegram; sem inferÃƒÂªncia visual." },
      emitLog: this.emitLog
    });
  }

  async curateFromTelegram(limit = 1000, sourceIds = null) {
    const rows = this.store.listMediaForTelegramMetadataCuration(limit, sourceIds);
    let organized = 0;
    let review = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        const result = await this.curateDownloadedRow(row, row.duplicate_state || "none", row.duplicate_of || null);
        if (result?.review) review += 1; else organized += 1;
      } catch (error) {
        failed += 1;
        this.emitLog("warning", "Curadoria Telegram falhou para mensagem " + row.message_id + ": " + safeText(error.message, 180));
      }
    }
    return { queued: organized + review, organized, review, failed, remaining: this.store.listMediaForTelegramMetadataCuration(5000, sourceIds).length };
  }
  async syncOne(row) {
    const filePath = String(row.file_path || "");
    if (!filePath || !fs.existsSync(filePath)) {
      throw new CloudError("Arquivo local nÃƒÂ£o encontrado; o original nÃƒÂ£o serÃƒÂ¡ removido nem marcado como sincronizado.", {
        code: "local_asset_missing"
      });
    }

    if (path.extname(filePath).toLowerCase() !== ".webp" || row.mime_type !== "image/webp") {
      throw new CloudError("O Supabase aceita somente o arquivo canÃƒÂ´nico WebP apÃƒÂ³s a conversÃƒÂ£o e validaÃƒÂ§ÃƒÂ£o local.", { code: "webp_required" });
    }
    await validateWebp(filePath);
    const digest = await hashFile(filePath);
    if (digest.sha256 !== row.sha256 || digest.size !== Number(row.file_size)) {
      throw new CloudError("Hash ou tamanho local diverge do ledger. SincronizaÃƒÂ§ÃƒÂ£o bloqueada para preservar a integridade.", {
        code: "local_asset_integrity_mismatch"
      });
    }

    if (await this.agent.getToken()) {
      this.machineConnected = true;
      const previous = this.store.findExistingSha(row.sha256, row.id);
      if (previous) this.store.markDuplicatesBySha(row.sha256, previous.id);
      const synced = await this.agent.syncOne(row, filePath, digest, previous);
      this.store.markCloudSynced(row.id, synced.asset_id, synced.occurrence_id, synced.duplicate_state);
      if (synced.curation_pending) this.emitLog("warning", "Nuvem sincronizada; curadoria remota pendente para " + row.message_id + ": " + safeText(synced.curation_error || "erro de curadoria", 180));
      this.curateDownloadedRow(row, synced.duplicate_state, previous?.id || null).catch(error => this.emitLog("warning", "Upload confirmed; local curation pending for " + row.message_id + ": " + safeText(error.message, 180)));

      if (this.lastDashboard) this.lastDashboard.occurrences = Number(this.lastDashboard.occurrences || 0) + 1;
      this.emitLog(
        "success",
        synced.duplicate_state === "same_asset"
          ? `SincronizaÃƒÂ§ÃƒÂ£o concluÃƒÂ­da: ocorrÃƒÂªncia duplicada vinculada ao mesmo arquivo (${row.message_id}).`
          : `Imagem sincronizada com Supabase: ${path.basename(filePath)}.`
      );
      return;
    }

    const extension = mimeExtension(filePath, row.mime_type);
    const objectPath = `originals/${row.sha256.slice(0, 2)}/${row.sha256}${extension}`;
    const remoteSourceId = await this.syncSource(row);
    const remotePostId = await this.syncPost(row, remoteSourceId);
    const asset = await this.ensureAsset(row, objectPath);
    await this.uploadAsset(row, asset);

    const previous = this.store.findExistingSha(row.sha256, row.id);
    const duplicateState = previous ? "same_asset" : "none";
    if (previous) this.store.markDuplicatesBySha(row.sha256, previous.id);
    const occurrence = await this.upsertOccurrence(
      row, remoteSourceId, remotePostId, asset, duplicateState, previous?.cloud_occurrence_id || null
    );

    this.store.markCloudSynced(row.id, asset.id, occurrence.id, duplicateState);
    this.curateDownloadedRow(row, duplicateState, previous?.id || null).catch(error => this.emitLog("warning", "Upload confirmed; local curation pending for " + row.message_id + ": " + safeText(error.message, 180)));
    if (this.lastDashboard) this.lastDashboard.occurrences = Number(this.lastDashboard.occurrences || 0) + 1;
    this.emitLog(
      "success",
      duplicateState === "same_asset"
        ? `SincronizaÃƒÂ§ÃƒÂ£o concluÃƒÂ­da: ocorrÃƒÂªncia duplicada vinculada ao mesmo arquivo (${row.message_id}).`
        : `Imagem sincronizada com Supabase: ${path.basename(filePath)}.`
    );
  }

  async startRestore() {
    if (await this.agent.getToken()) {
      this.lastDashboard = await this.agent.dashboard();
      this.machineConnected = true;
    } else {
      await this.ensureFreshSession();
      this.machineConnected = false;
    }
    this.restoreEnabled = true;
    this.restoreStopRequested = false;
    this.restoreProgress.complete = false;
    this.persistRestoreProgress();
    this.store.setSetting("cloudRestoreEnabled", "1");
    if (!this.restorePromise) this.restorePromise = this.restoreAll().finally(() => { this.restorePromise = null; });
    return { ok: true, restore_enabled: true };
  }

  async stopRestore() {
    this.restoreEnabled = false;
    this.restoreStopRequested = true;
    this.store.setSetting("cloudRestoreEnabled", "0");
    return { ok: true, stopping: this.restoreRunning };
  }

  restoreStatus() {
    return { enabled: this.restoreEnabled, running: this.restoreRunning, progress: this.restoreProgress };
  }

  async restoreAll() {
    if (this.restoreRunning) return;
    this.restoreRunning = true;
    const root = path.resolve(this.store.getSetting("downloadRoot", path.join(process.env.USERPROFILE || process.cwd(), "Pictures", "Telegram Posts")));
    fs.mkdirSync(root, { recursive: true });
    try {
      await this.refreshDashboard();
      this.restoreProgress = parseJson(this.store.getSetting("cloudRestoreProgress", "")) || this.restoreProgress;
      this.restoreProgress.total = Number(this.lastDashboard?.occurrences || 0);
      while (this.restoreEnabled && !this.restoreStopRequested && !this.restoreProgress.complete) {
        let page;
        let signedByPath;
        if (await this.agent.getToken()) {
          this.machineConnected = true;
          const cloudPage = await this.agent.restorePage({
            limit: 24,
            cursorCreatedAt: this.restoreProgress.cursor_created_at || null,
            cursorId: this.restoreProgress.cursor_id || null,
          });
          page = Array.isArray(cloudPage.rows) ? cloudPage.rows : [];
          signedByPath = new Map(Object.entries(cloudPage.signed_urls || {}));
        } else {
          this.machineConnected = false;
          page = await this.rpc("tonart_collector_restore_page", {
            p_limit: 24,
            p_cursor_created_at: this.restoreProgress.cursor_created_at || null,
            p_cursor_id: this.restoreProgress.cursor_id || null
          });
          const uniquePaths = [...new Set(page.map(row => row.storage_path).filter(Boolean))];
          const signedResponse = uniquePaths.length ? await this.requestJson(SUPABASE_URL + "/storage/v1/object/sign/" + BUCKET, {
            method: "POST", body: { expiresIn: 900, paths: uniquePaths }
          }) : [];
          const signedRows = Array.isArray(signedResponse) ? signedResponse : (signedResponse?.data || []);
          signedByPath = new Map(signedRows.map(item => [item.path, item.signedURL || item.signedUrl || item.signed_url || null]));
        }
        if (!Array.isArray(page) || !page.length) {
          this.restoreProgress.complete = true;
          this.persistRestoreProgress();
          break;
        }
        for (const row of page) {
          if (!this.restoreEnabled || this.restoreStopRequested) break;
          const existingRows = this.store.listMediaBySha(row.asset_sha256);
          let existing = existingRows.find(item => item.id !== row.occurrence_local_id && item.file_path && fs.existsSync(item.file_path));
          let filePath = existing?.file_path || null;
          if (filePath) {
            const digest = await hashFile(filePath);
            if (digest.sha256 !== row.asset_sha256 || digest.size !== Number(row.original_size)) filePath = null;
          }
          if (!filePath) {
            const signed = signedByPath.get(row.storage_path);
            if (!signed) throw new CloudError("Supabase n?o assinou o objeto para restaura??o: " + row.storage_path);
            const signedUrl = signed.startsWith("http") ? signed : SUPABASE_URL + "/storage/v1" + signed;
            const response = await fetch(signedUrl, { signal: AbortSignal.timeout(180000) });
            if (!response.ok) throw errorFromResponse(response.status, await response.text());
            const bytes = Buffer.from(await response.arrayBuffer());
            const digest = createHash("sha256").update(bytes).digest("hex");
            if (digest !== row.asset_sha256 || bytes.length !== Number(row.original_size)) {
              throw new CloudError("O SHA-256/tamanho do objeto remoto n?o confere; restaura??o bloqueada.", { code: "restore_integrity_mismatch" });
            }
            const segments = row.curated_folder
              ? String(row.curated_folder).split(/[\\/]+/).filter(Boolean).map(part => safeSegment(part, "A classificar", 80))
              : [safeSegment(row.source_folder_name, "Origem", 80), safeSegment(row.post_title, "Postagem", 80)];
            const directory = path.resolve(root, ...segments);
            const relative = path.relative(root, directory);
            if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new CloudError("Caminho de restaura??o fora da pasta principal.");
            fs.mkdirSync(directory, { recursive: true });
            const fileName = safeSegment(path.basename(row.file_name || row.original_name || row.asset_sha256), "Imagem", 180);
            let target = path.join(directory, fileName);
            if (fs.existsSync(target)) {
              const targetDigest = await hashFile(target);
              if (targetDigest.sha256 === row.asset_sha256 && targetDigest.size === Number(row.original_size)) {
                filePath = target;
              } else {
                const extension = path.extname(fileName);
                const base = path.basename(fileName, extension);
                target = path.join(directory, base + " [" + row.asset_sha256.slice(0, 8) + "]" + extension);
              }
            }
            if (!filePath) {
              const temp = target + ".restore.part";
              fs.writeFileSync(temp, bytes, { flag: "w" });
              fs.renameSync(temp, target);
              filePath = target;
            }
          }
          const canonicalLocalId = existing?.id || null;
          this.store.restoreOccurrence(row, filePath, canonicalLocalId);
          this.restoreProgress.restored = Number(this.restoreProgress.restored || 0) + 1;
          if (existing) this.restoreProgress.skipped = Number(this.restoreProgress.skipped || 0) + 1;
          this.restoreProgress.cursor_created_at = row.occurrence_created_at;
          this.restoreProgress.cursor_id = row.occurrence_id;
          this.restoreProgress.complete = false;
          this.persistRestoreProgress();
        }
        if (page.length < 24 && this.restoreEnabled && !this.restoreStopRequested) {
          this.restoreProgress.complete = true;
          this.persistRestoreProgress();
        }
      }
    } catch (error) {
      this.lastError = safeText(error.message);
      this.restoreEnabled = false;
      this.store.setSetting("cloudRestoreEnabled", "0");
      this.emitLog("warning", "Restaura??o pausada e recuper?vel: " + safeText(error.message, 220));
    } finally {
      this.restoreRunning = false;
      if (this.restoreProgress.complete) {
        this.restoreEnabled = false;
        this.store.setSetting("cloudRestoreEnabled", "0");
      }
    }
  }

  persistRestoreProgress() {
    this.store.setSetting("cloudRestoreProgress", JSON.stringify(this.restoreProgress));
  }

  async galleryTaxonomy({ classificationStatus = null, search = null } = {}) {
    if (await this.agent.getToken()) {
      this.machineConnected = true;
      const result = await this.agent.taxonomy({ classificationStatus, search });
      return result.taxonomy || result;
    }
    return await this.rpc("tonart_collector_gallery_taxonomy", {
      p_classification_status: classificationStatus || null,
      p_search: search || null
    });
  }
  async attachGalleryPreviews(rows) {
    const items = rows.map(row => {
      const item = { ...row };
      if (item.image_url && !item.preview_url) item.preview_url = item.image_url;
      delete item.image_url;
      delete item.imageUrl;
      return item;
    });
    const paths = [...new Set(items.filter(item => !item.preview_url).map(item => item.preview_path || item.storage_path).filter(Boolean))];
    if (!paths.length) {
      return items.map(item => {
        delete item.preview_path; delete item.storage_path;
        return item;
      });
    }
    const result = await this.requestJson(SUPABASE_URL + "/storage/v1/object/sign/" + BUCKET, {
      method: "POST", body: { expiresIn: 900, paths }
    });
    const list = Array.isArray(result) ? result : (result?.data || []);
    const signed = new Map(list.map(row => [row.path, row.signedURL || row.signedUrl || row.signed_url || null]));
    return items.map(item => {
      const path = item.preview_path || item.storage_path;
      const url = !item.preview_url && path ? signed.get(path) : null;
      if (url) item.preview_url = url.startsWith("http") ? url : SUPABASE_URL + "/storage/v1" + url;
      delete item.preview_path; delete item.storage_path;
      return item;
    });
  }
  async gallery({
    limit = 24,
    cursorCreatedAt = null,
    cursorId = null,
    classificationStatus = null,
    studio = null,
    franchise = null,
    search = null
  } = {}) {
    const boundedLimit = Math.max(1, Math.min(48, Number(limit) || 24));
    if (await this.agent.getToken()) {
      this.machineConnected = true;
      const result = await this.agent.gallery({
        limit: boundedLimit,
        cursorCreatedAt,
        cursorId,
        classificationStatus,
        studio,
        franchise,
        search,
      });
      const items = await this.attachGalleryPreviews(Array.isArray(result.items) ? result.items : []);
      return {
        items,
        has_more: Boolean(result.has_more),
        next_cursor: result.next_cursor || null,
        page_size: Number(result.page_size || boundedLimit),
      };
    }
    const rows = await this.rpc("tonart_collector_gallery_page", {
      p_limit: boundedLimit + 1,
      p_cursor_created_at: cursorCreatedAt,
      p_cursor_id: cursorId,
      p_classification_status: classificationStatus || null,
      p_studio: studio || null,
      p_franchise: franchise || null,
      p_search: search || null
    });
    const pageRows = Array.isArray(rows) ? rows.slice(0, boundedLimit) : [];
    const hasMore = Array.isArray(rows) && rows.length > boundedLimit;

    const items = await this.attachGalleryPreviews(pageRows);

    const last = items.at(-1);
    return {
      items,
      has_more: hasMore,
      next_cursor: hasMore && last ? { created_at: last.created_at, id: last.id } : null,
      page_size: boundedLimit
    };
  }

  async syncCuration(row) {
    if (await this.agent.getToken()) {
      this.machineConnected = true;
      await this.agent.curate({
        id: row.cloud_occurrence_id,
        fileName: row.file_name,
        studio: row.studio,
        franchise: row.franchise,
        characterName: row.character_name,
        classificationStatus: row.classification_status,
        curatedFolder: row.curated_folder,
        duplicateState: row.duplicate_state,
        duplicateOf: row.canonical_cloud_occurrence_id || null,
        note: row.curation_note,
      });
      this.store.markCloudCurated(row.id);
      return;
    }
    await this.rpc("tonart_collector_curate_occurrence", {
      p_id: row.cloud_occurrence_id,
      p_file_name: row.file_name,
      p_studio: row.studio,
      p_franchise: row.franchise,
      p_character_name: row.character_name,
      p_classification_status: row.classification_status,
      p_curated_folder: row.curated_folder,
      p_duplicate_state: row.duplicate_state,
      p_duplicate_of: row.canonical_cloud_occurrence_id || null,
      p_note: row.curation_note
    });
    this.store.markCloudCurated(row.id);
    await this.audit("curation_synced", "occurrence", row.cloud_occurrence_id, { localId: row.id });
  }

  async curate(payload) {
    if (await this.agent.getToken()) {
      this.machineConnected = true;
      const result = await this.agent.curate(payload);
      this.emitLog("success", `Curadoria registrada para a ocorrÃƒÂªncia ${payload.id} via identidade de mÃƒÂ¡quina.`);
      return result.result || result;
    }
    const result = await this.rpc("tonart_collector_curate_occurrence", {
      p_id: payload.id,
      p_file_name: payload.fileName ?? null,
      p_studio: payload.studio ?? null,
      p_franchise: payload.franchise ?? null,
      p_character_name: payload.characterName ?? null,
      p_classification_status: payload.classificationStatus ?? "classified",
      p_curated_folder: payload.curatedFolder ?? null,
      p_duplicate_state: payload.duplicateState ?? "none",
      p_duplicate_of: payload.duplicateOf ?? null,
      p_note: payload.note ?? null
    });
    this.emitLog("success", `Curadoria registrada para a ocorrÃƒÂªncia ${payload.id}.`);
    return result;
  }
}