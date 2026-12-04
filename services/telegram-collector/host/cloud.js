import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { safeSegment } from "./core.js";
import { validateWebp } from "./webp.js";

const SUPABASE_URL = String(
  process.env.TG_COLLECTOR_SUPABASE_URL || "https://icmtmaakjucmuzxnofkd.supabase.co"
).replace(/\/$/, "");
const SUPABASE_KEY = String(
  process.env.TG_COLLECTOR_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_h9x4WUMkP0UbYKobAdEmHQ_addApzP6"
);
const BUCKET = "tonart-collector-assets";
const STORAGE_BUDGET_BYTES = Math.max(
  100 * 1024 * 1024,
  Number(process.env.TG_COLLECTOR_CLOUD_BUDGET_BYTES || 800 * 1024 * 1024)
);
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
  constructor({ store, readSecrets, writeSecrets, emitLog }) {
    this.store = store;
    this.readSecrets = readSecrets;
    this.writeSecrets = writeSecrets;
    this.emitLog = emitLog;
    this.machineToken = null;
    this.machineLabel = "OrdaX MCP / TONART";
    this.lastDashboard = null;
    this.lastError = null;
    this.syncRunning = false;
    this.syncEnabled = store.getSetting("cloudSyncEnabled", "0") === "1";
    this.stopRequested = false;
    this.quotaPaused = false;
    this.workerPromise = null;
    this.startedAt = null;
    this.storageBudgetBytes = STORAGE_BUDGET_BYTES;
    this.restoreEnabled = store.getSetting("cloudRestoreEnabled", "0") === "1";
    this.restoreRunning = false;
    this.restoreStopRequested = false;
    this.restorePromise = null;
    this.restoreProgress = parseJson(store.getSetting("cloudRestoreProgress", "")) || { restored: 0, skipped: 0, total: 0, complete: false, cursor_created_at: null, cursor_id: null };
  }

  async ensureMachineIdentity() {
    if (!this.machineToken) {
      const secrets = await this.readSecrets();
      this.machineToken = typeof secrets?.collectorMachineToken === "string"
        ? secrets.collectorMachineToken
        : null;
    }
    if (!this.machineToken) {
      throw new CloudError("Identidade do computador ainda nao foi provisionada pelo OrdaX MCP.", {
        code: "machine_identity_required"
      });
    }
    return this.machineToken;
  }

  async agent(action, payload = {}) {
    const token = await this.ensureMachineIdentity();
    const response = await fetch(SUPABASE_URL + "/functions/v1/tonart-collector-agent", {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        "content-type": "application/json",
        "x-tonart-collector-token": token
      },
      body: JSON.stringify({ ...payload, action }),
      signal: AbortSignal.timeout(120000)
    });
    const raw = await response.text();
    const result = parseJson(raw);
    if (!response.ok) {
      if (response.status === 401) {
        this.lastDashboard = null;
        this.syncEnabled = false;
        this.restoreEnabled = false;
        this.store.setSetting("cloudSyncEnabled", "0");
        this.store.setSetting("cloudRestoreEnabled", "0");
        this.lastError = "Identidade da mÃ¡quina expirada ou revogada.";
      }
      throw new CloudError(
        safeText(result?.message || result?.error || raw || ("Supabase respondeu HTTP " + response.status), 500),
        { status: response.status, code: result?.error || ("supabase_http_" + response.status) }
      );
    }
    if (!result?.ok) throw new CloudError("Resposta invÃ¡lida do endpoint TONART.");
    return result;
  }

  async resumeSavedSession() {
    try {
      await this.ensureMachineIdentity();
      this.lastDashboard = await this.dashboard();
      this.lastError = null;
      if (this.syncEnabled) this.startSync();
      if (this.restoreEnabled) this.startRestore();
    } catch (error) {
      this.lastError = safeText(error.message);
    }
    return this.status();
  }

  async dashboard() {
    const result = await this.agent("dashboard");
    return result.dashboard || {};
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
    this.lastError = null;
    this.emitLog("info", "Envio e restauraÃ§Ã£o pausados neste computador; a identidade gerenciada pelo OrdaX MCP foi preservada.");
    return this.status();
  }

  status() {
    const local = this.store.cloudSummary();
    const used = Number(this.lastDashboard?.stored_bytes || 0);
    return {
      connected: Boolean(this.machineToken && this.lastDashboard),
      identity: this.machineToken ? this.machineLabel : null,
      project: "tonecosstudio-site",
      bucket: BUCKET,
      private_bucket: true,
      sync_enabled: this.syncEnabled,
      sync_running: this.syncRunning,
      sync_paused: this.quotaPaused,
      last_error: this.lastError,
      local_queue: local,
      cloud: this.lastDashboard || null,
      storage_budget_bytes: this.storageBudgetBytes,
      storage_used_bytes: used,
      storage_budget_percent: Math.min(100, Math.round((used / this.storageBudgetBytes) * 1000) / 10),
      restore_enabled: this.restoreEnabled,
      restore_running: this.restoreRunning,
      restore_progress: this.restoreProgress
    };
  }

  async startSync() {
    await this.ensureMachineIdentity();
    this.lastDashboard = await this.dashboard();
    this.store.setSetting("cloudSyncEnabled", "1");
    this.syncEnabled = true;
    this.stopRequested = false;
    this.quotaPaused = false;
    this.store.resumeCloudQueue();
    if (!this.workerPromise) {
      this.workerPromise = this.drain().finally(() => { this.workerPromise = null; });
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
      await this.refreshDashboard();
      while (this.syncEnabled && !this.stopRequested && !this.quotaPaused) {
        const rows = this.store.pendingCloudMedia(1);
        if (!rows.length) {
          const curationRows = this.store.pendingCloudCurations(1);
          if (curationRows.length) {
            try { await this.syncCuration(curationRows[0]); }
            catch (error) {
              this.store.markCloudCurationFailed(curationRows[0].id, error.message);
              this.lastError = safeText(error.message);
              this.emitLog("warning", "Metadados da curadoria aguardam sincroniza??o: " + safeText(error.message, 180));
            }
            continue;
          }
          await new Promise(resolve => setTimeout(resolve, 2200));
          continue;
        }
        const row = rows[0];
        try {
          await this.syncOne(row);
        } catch (error) {
          this.lastError = safeText(error.message);
          if (error.quota) {
            this.store.markCloudFailed(row.id, error.message, 86400, true);
            this.quotaPaused = true;
            this.emitLog("warning", "SincronizaÃ§Ã£o pausada: a cota de armazenamento Supabase foi atingida. Os originais locais foram preservados.");
            break;
          }
          const attempt = Math.max(1, Number(row.cloud_attempts || 0) + 1);
          const retrySeconds = Math.min(3600, 30 * (2 ** Math.min(attempt, 6)));
          this.store.markCloudFailed(row.id, error.message, retrySeconds, false);
          this.emitLog("warning", `SincronizaÃ§Ã£o pendente para ${row.message_id}: ${safeText(error.message, 180)}`);
          if (error.status === 401 || error.status === 403) {
            this.syncEnabled = false;
            this.store.setSetting("cloudSyncEnabled", "0");
            break;
          }
        }
      }
    } catch (error) {
      this.lastError = safeText(error.message);
      this.emitLog("error", `Fila da biblioteca Supabase interrompida: ${safeText(error.message, 250)}`);
    } finally {
      this.syncRunning = false;
    }
  }

  async storageRequest(url, init = {}, uploadToken = null) {
    const headers = new Headers(init.headers || {});
    headers.set("apikey", SUPABASE_KEY);
    if (uploadToken) headers.set("x-signature", uploadToken);
    return await fetch(url, {
      ...init,
      headers,
      signal: init.signal || AbortSignal.timeout(120000)
    });
  }

  async uploadSmall(filePath, storagePath, mime, uploadToken) {
    if (!uploadToken) throw new CloudError("AutorizaÃ§Ã£o temporÃ¡ria de envio ausente.", { code: "signed_upload_required" });
    const stat = fs.statSync(filePath);
    const bytes = fs.readFileSync(filePath);
    const url = new URL(
      `${SUPABASE_URL}/storage/v1/object/upload/sign/${BUCKET}/${encodeObjectPath(storagePath)}`
    );
    url.searchParams.set("token", uploadToken);
    const response = await this.storageRequest(url.toString(), {
      method: "PUT",
      headers: {
        "content-type": mime,
        "cache-control": "31536000",
        "x-upsert": "true",
        "content-length": String(stat.size)
      },
      body: bytes,
      signal: AbortSignal.timeout(120000)
    });
    const raw = await response.text();
    if (!response.ok) throw errorFromResponse(response.status, raw);
  }

  async tusHeaders(uploadToken, extra = {}) {
    if (!uploadToken) throw new CloudError("Assinatura temporÃ¡ria TUS ausente.", { code: "signed_upload_required" });
    return {
      apikey: SUPABASE_KEY,
      "x-signature": uploadToken,
      "Tus-Resumable": TUS_RESUMABLE,
      ...extra
    };
  }

  async tusUpload(row, storagePath, uploadToken) {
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
        throw new CloudError("URL de retomada TUS invÃ¡lida; o upload foi bloqueado.", { code: "invalid_tus_url" });
      }
      const head = await this.storageRequest(uploadUrl, {
        method: "HEAD",
        headers: await this.tusHeaders(uploadToken),
        signal: AbortSignal.timeout(30000)
      }, uploadToken);
      if (!head.ok) {
        uploadUrl = null;
        this.store.setCloudTusUrl(row.id, null);
      }
    }

    if (!uploadUrl) {
      const create = await this.storageRequest(endpoint, {
        method: "POST",
        headers: await this.tusHeaders(uploadToken, {
          "Upload-Length": String(size),
          "Upload-Metadata": metadata,
          "x-upsert": "true"
        }),
        signal: AbortSignal.timeout(30000)
      }, uploadToken);
      if (!create.ok) throw errorFromResponse(create.status, await create.text());
      const location = create.headers.get("Location");
      if (!location) throw new CloudError("O Supabase nÃ£o retornou a URL da sessÃ£o TUS.");
      uploadUrl = new URL(location, storageHost).toString();
      this.store.setCloudTusUrl(row.id, uploadUrl);
    }

    while (true) {
      const head = await this.storageRequest(uploadUrl, {
        method: "HEAD",
        headers: await this.tusHeaders(uploadToken),
        signal: AbortSignal.timeout(30000)
      }, uploadToken);
      if (!head.ok) throw errorFromResponse(head.status, await head.text());
      const offset = Number(head.headers.get("Upload-Offset") || 0);
      if (offset >= size) break;
      const end = Math.min(size, offset + TUS_CHUNK_BYTES) - 1;
      const stream = fs.createReadStream(row.file_path, { start: offset, end });
      const patch = await this.storageRequest(uploadUrl, {
        method: "PATCH",
        headers: await this.tusHeaders(uploadToken, {
          "Upload-Offset": String(offset),
          "Content-Type": "application/offset+octet-stream",
          "Content-Length": String(end - offset + 1)
        }),
        body: stream,
        duplex: "half",
        signal: AbortSignal.timeout(180000)
      }, uploadToken);
      if (!patch.ok) throw errorFromResponse(patch.status, await patch.text());
    }
  }

  async uploadAsset(row, asset, uploadToken) {
    if (asset.storage_status === "stored") return;
    const size = Number(row.file_size);
    if (!Number.isSafeInteger(size) || size <= 0 || size > 50 * 1024 * 1024) {
      throw new CloudError("Arquivo fora do limite de 50 MB configurado no bucket.", {
        code: "file_size_not_allowed",
        quota: true
      });
    }
    if (!uploadToken) throw new CloudError("O backend TONART nÃ£o forneceu uma assinatura de upload.", { code: "signed_upload_required" });
    const currentBytes = Number(this.lastDashboard?.stored_bytes || 0);
    if (currentBytes + size > this.storageBudgetBytes) {
      throw new CloudError("Limite preventivo local da cota Supabase atingido. Os originais locais foram preservados.", {
        code: "collector_storage_budget",
        quota: true
      });
    }
    if (size > TUS_CHUNK_BYTES) await this.tusUpload(row, asset.storage_path, uploadToken);
    else await this.uploadSmall(row.file_path, asset.storage_path, row.mime_type, uploadToken);
  }

  async syncOne(row) {
    this.store.markCloudSyncing(row.id);
    const filePath = String(row.file_path || "");
    if (!filePath || !fs.existsSync(filePath)) {
      throw new CloudError("Arquivo local nÃ£o encontrado; o original nÃ£o serÃ¡ removido nem marcado como sincronizado.", {
        code: "local_asset_missing"
      });
    }

    if (path.extname(filePath).toLowerCase() !== ".webp" || row.mime_type !== "image/webp") {
      throw new CloudError("O Supabase aceita somente o arquivo canÃ´nico WebP apÃ³s a conversÃ£o e validaÃ§Ã£o local.", { code: "webp_required" });
    }
    await validateWebp(filePath);
    const digest = await hashFile(filePath);
    if (digest.sha256 !== row.sha256 || digest.size !== Number(row.file_size)) {
      throw new CloudError("Hash ou tamanho local diverge do ledger. SincronizaÃ§Ã£o bloqueada para preservar a integridade.", {
        code: "local_asset_integrity_mismatch"
      });
    }

    const previous = this.store.findExistingSha(row.sha256, row.id);
    const duplicateState = previous ? "same_asset" : "none";
    if (previous) this.store.markDuplicatesBySha(row.sha256, previous.id);

    const prepared = await this.agent("prepare", {
      source: {
        local_id: row.source_id,
        peer_id: String(row.peer_id),
        peer_ref: String(row.peer_ref || row.peer_id),
        topic_id: String(row.topic_id || ""),
        link: row.link,
        chat_title: row.chat_title,
        topic_title: row.topic_title || "",
        source_type: row.source_type,
        folder_name: row.folder_name
      },
      post: {
        local_id: row.post_id,
        post_key: row.post_key,
        first_message_id: Number(row.first_message_id),
        title: row.post_title || "Postagem",
        folder_path: row.post_folder_path || ""
      },
      asset: {
        sha256: row.sha256,
        file_size: Number(row.file_size),
        mime_type: row.mime_type,
        file_name: path.basename(filePath)
      }
    });
    const remoteSourceId = prepared.prepared?.source_id;
    const remotePostId = prepared.prepared?.post_id;
    const asset = prepared.prepared?.asset;
    if (!remoteSourceId || !remotePostId || !asset?.id) {
      throw new CloudError("Backend TONART nÃ£o preparou o registro de sincronizaÃ§Ã£o.", { code: "invalid_prepare_response" });
    }
    await this.uploadAsset(row, asset, asset.upload_token);

    const completed = await this.agent("complete", {
      source_id: remoteSourceId,
      post_id: remotePostId,
      asset_id: asset.id,
      sha256: row.sha256,
      occurrence: {
        local_id: row.id,
        message_id: Number(row.message_id),
        file_name: path.basename(filePath),
        source_mime_type: row.source_mime_type || null,
        source_sha256: row.source_sha256 || null,
        source_size: Number.isSafeInteger(row.source_size) ? row.source_size : null,
        conversion_version: row.conversion_version || "webp-v1",
        duplicate_state: duplicateState,
        duplicate_of: previous?.cloud_occurrence_id || null
      }
    });
    const occurrenceId = completed.completed?.occurrence_id;
    if (!occurrenceId) throw new CloudError("Backend TONART nÃ£o confirmou a ocorrÃªncia remota.", { code: "invalid_complete_response" });

    this.store.setSourceCloudId(row.source_id, remoteSourceId);
    this.store.setPostCloudId(row.post_id, remotePostId);
    this.store.markCloudSynced(row.id, asset.id, occurrenceId, duplicateState);
    if (this.lastDashboard) this.lastDashboard.occurrences = Number(this.lastDashboard.occurrences || 0) + 1;
    this.emitLog(
      "success",
      duplicateState === "same_asset"
        ? `SincronizaÃ§Ã£o concluÃ­da: ocorrÃªncia duplicada vinculada ao mesmo arquivo (${row.message_id}).`
        : `Imagem sincronizada com Supabase: ${path.basename(filePath)}.`
    );
  }

  async startRestore() {
    await this.ensureMachineIdentity();
    this.lastDashboard = await this.dashboard();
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
        const result = await this.agent("restore-page", {
          p_limit: 24,
          p_cursor_created_at: this.restoreProgress.cursor_created_at || null,
          p_cursor_id: this.restoreProgress.cursor_id || null
        });
        const page = Array.isArray(result.rows) ? result.rows : [];
        if (!page.length) {
          this.restoreProgress.complete = true;
          this.persistRestoreProgress();
          break;
        }
        const signedByPath = new Map(Object.entries(result.signed_urls || {}));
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
            if (!signed) throw new CloudError("Supabase nÃ£o assinou o objeto para restauraÃ§Ã£o: " + row.storage_path);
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
    const result = await this.agent("gallery", {
      limit: boundedLimit,
      cursor_created_at: cursorCreatedAt,
      cursor_id: cursorId,
      classification_status: classificationStatus || null,
      studio: studio || null,
      franchise: franchise || null,
      search: search || null
    });
    return {
      items: Array.isArray(result.items) ? result.items : [],
      has_more: Boolean(result.has_more),
      next_cursor: result.next_cursor || null,
      page_size: boundedLimit
    };
  }

  async syncCuration(row) {
    await this.agent("curate", {
      id: row.cloud_occurrence_id,
      fileName: row.file_name,
      studio: row.studio,
      franchise: row.franchise,
      characterName: row.character_name,
      classificationStatus: row.classification_status,
      curatedFolder: row.curated_folder,
      duplicateState: row.duplicate_state,
      duplicateOf: row.canonical_cloud_occurrence_id || null,
      note: row.curation_note
    });
    this.store.markCloudCurated(row.id);
  }

  async curate(payload) {
    const result = await this.agent("curate", payload);
    this.emitLog("success", `Curadoria registrada para a ocorrÃªncia ${payload.id}.`);
    return result.result;
  }
}
