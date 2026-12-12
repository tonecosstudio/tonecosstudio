import fs from "node:fs";
import path from "node:path";
import { parseTelegramPostMetadata } from "./core.js";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,64}$/;
const ACTION_TIMEOUT_MS = Object.freeze({ dashboard: 120000, complete: 120000, curate: 120000, taxonomy: 120000 });
const TOKEN_KEY_PATTERN = /(?:tonart|collector|telegram).*(?:machine|agent|token|credential)|(?:machine|agent).*(?:tonart|collector|token|credential)/i;

function safeText(value, max = 500) {
  return String(value ?? "").replace(/[\\r\\n\\t]+/g, " ").slice(0, max);
}

function parseJson(value) {
  try { return value ? JSON.parse(value) : null; } catch { return null; }
}

function tokenFromObject(value, parentKey = "", depth = 0) {
  if (depth > 5 || !value || typeof value !== "object") return null;
  for (const [key, child] of Object.entries(value)) {
    const fullKey = parentKey ? parentKey + "." + key : key;
    if (typeof child === "string" && TOKEN_KEY_PATTERN.test(fullKey) && TOKEN_PATTERN.test(child)) {
      return child;
    }
    if (child && typeof child === "object") {
      const nested = tokenFromObject(child, fullKey, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

function makeError(message, status = 0, code = "collector_agent_error") {
  const error = new Error(safeText(message));
  error.status = status;
  error.code = code;
  error.quota = status === 413 || status === 507 || /quota|storage limit|file size limit/i.test(error.message);
  return error;
}

export class CollectorAgentClient {
  constructor({ supabaseUrl, publishableKey, bucket, readSecrets, store, fetchImpl = fetch }) {
    this.supabaseUrl = String(supabaseUrl || "").replace(/\/$/, "");
    this.publishableKey = String(publishableKey || "");
    this.bucket = String(bucket || "");
    this.readSecrets = readSecrets;
    this.store = store;
    this.fetchImpl = fetchImpl;
    this.tokenCache = null;
  }

  async getToken() {
    const envToken = String(process.env.TG_COLLECTOR_MACHINE_TOKEN || "").trim();
    if (TOKEN_PATTERN.test(envToken)) {
      this.tokenCache = envToken;
      return envToken;
    }
    if (this.tokenCache && TOKEN_PATTERN.test(this.tokenCache)) return this.tokenCache;
    const secrets = await this.readSecrets();
    const token = tokenFromObject(secrets);
    this.tokenCache = token;
    return token;
  }

  async request(action, body = {}) {
    const token = await this.getToken();
    if (!token) throw makeError("Identidade de máquina TONART não configurada.", 401, "cloud_machine_auth_required");
    const timeoutMs = ACTION_TIMEOUT_MS[action] ?? 60000;
    const response = await this.fetchImpl(this.supabaseUrl + "/functions/v1/tonart-collector-agent", {
      method: "POST",
      headers: {
        apikey: this.publishableKey,
        "x-tonart-collector-token": token,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ action, ...body }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = await response.text();
    const payload = parseJson(raw);
    if (!response.ok || payload?.ok === false) {
      throw makeError(payload?.message || payload?.error || raw || `Supabase respondeu HTTP ${response.status}.`, response.status, payload?.error || `supabase_http_${response.status}`);
    }
    return payload || {};
  }

  async dashboard() {
    const payload = await this.request("dashboard");
    if (!payload.dashboard || typeof payload.dashboard !== "object") {
      throw makeError("O agente TONART não retornou o painel da biblioteca.", 502, "invalid_agent_dashboard");
    }
    return payload.dashboard;
  }

  async syncOne(row, filePath, digest, previous) {
    const source = {
      local_id: String(row.source_id),
      peer_id: String(row.peer_id),
      peer_ref: String(row.peer_ref || row.peer_id),
      topic_id: String(row.topic_id || ""),
      link: String(row.link || ""),
      chat_title: String(row.chat_title || ""),
      topic_title: String(row.topic_title || ""),
      source_type: String(row.source_type || ""),
      folder_name: String(row.folder_name || ""),
    };
    const post = {
      local_id: String(row.post_id),
      post_key: String(row.post_key),
      first_message_id: Number(row.first_message_id),
      title: String(row.post_title || "Postagem").slice(0, 500),
      folder_path: String(row.post_folder_path || ""),
    };
    const asset = {
      sha256: digest.sha256,
      file_size: digest.size,
      mime_type: "image/webp",
      file_name: path.basename(filePath),
    };
    const preparedPayload = await this.request("prepare", { source, post, asset });
    const prepared = preparedPayload.prepared;
    if (!prepared?.source_id || !prepared?.post_id || !prepared?.asset?.id || !prepared?.asset?.storage_path) {
      throw makeError("O agente TONART retornou uma preparação incompleta.", 502, "invalid_agent_prepare");
    }
    if (prepared.asset.upload_token) {
      await this.uploadSigned(filePath, prepared.asset.storage_path, prepared.asset.upload_token, digest.size);
    }
    const duplicateState = previous ? "same_asset" : "none";
    const completedPayload = await this.request("complete", {
      source_id: prepared.source_id,
      post_id: prepared.post_id,
      asset_id: prepared.asset.id,
      sha256: digest.sha256,
      occurrence: {
        local_id: String(row.id),
        message_id: Number(row.message_id),
        file_name: path.basename(filePath),
        source_mime_type: String(row.source_mime_type || "image/webp"),
        source_sha256: row.source_sha256 || null,
        source_size: Number.isSafeInteger(Number(row.source_size)) && row.source_size !== null ? Number(row.source_size) : null,
        conversion_version: String(row.conversion_version || "webp-v1"),
        duplicate_state: duplicateState,
        duplicate_of: previous?.cloud_occurrence_id || null,
      },
    });
    const completed = completedPayload.completed;
    if (!completed?.occurrence_id || !completed?.asset_id) {
      throw makeError("O agente TONART não confirmou a ocorrência sincronizada.", 502, "invalid_agent_complete");
    }
    const metadata = parseTelegramPostMetadata({ topicTitle: row.topic_title, chatTitle: row.chat_title, postTitle: row.post_title });
    const requiresReview = metadata.studio.length > 120 ||
      (metadata.franchise?.length || 0) > 160 ||
      (metadata.characterName?.length || 0) > 160 ||
      (metadata.curatedFolder?.length || 0) > 500;
    let curationPending = false;
    let curationError = null;
    try {
      await this.curate({
        id: completed.occurrence_id,
        fileName: path.basename(filePath),
        studio: metadata.studio,
        franchise: requiresReview ? null : metadata.franchise,
        characterName: requiresReview ? null : metadata.characterName,
        classificationStatus: requiresReview ? "review" : metadata.classificationStatus,
        curatedFolder: requiresReview ? null : metadata.curatedFolder,
        duplicateState,
        duplicateOf: previous?.cloud_occurrence_id || null,
        note: requiresReview
          ? "Telegram post contains multiple/long metadata names beyond cloud field limits; retained for manual curation."
          : "Canonical Telegram topic/studio and post-title metadata; no visual inference."
      });
    } catch (error) {
      curationPending = true;
      curationError = safeText(error.message, 180);
    }
    return {
      asset_id: prepared.asset.id,
      occurrence_id: completed.occurrence_id,
      duplicate_state: duplicateState,
      ...(curationPending ? { curation_pending: true, curation_error: curationError } : {}),
    };
  }

  async uploadSigned(filePath, storagePath, token, size) {
    const maxBytes = 50 * 1024 * 1024;
    if (!Number.isSafeInteger(size) || size < 1 || size > maxBytes) {
      throw makeError("O WebP excede o limite permitido para upload assinado.", 413, "signed_upload_size_limit");
    }
    const encodedPath = [this.bucket, ...storagePath.split("/")].map(encodeURIComponent).join("/");
    const url = new URL(`${this.supabaseUrl}/storage/v1/object/upload/sign/${encodedPath}`);
    url.searchParams.set("token", token);
    const stream = fs.createReadStream(filePath);
    const response = await this.fetchImpl(url.toString(), {
      method: "PUT",
      headers: {
        apikey: this.publishableKey,
        "x-upsert": "true",
        "cache-control": "max-age=31536000",
        "content-type": "image/webp",
        "content-length": String(size),
      },
      body: stream,
      duplex: "half",
      signal: AbortSignal.timeout(180000),
    });
    if (!response.ok) {
      throw makeError(await response.text(), response.status, "signed_upload_failed");
    }
  }
  async restorePage({ limit = 24, cursorCreatedAt = null, cursorId = null } = {}) {
    return await this.request("restore-page", {
      p_limit: limit,
      p_cursor_created_at: cursorCreatedAt,
      p_cursor_id: cursorId,
    });
  }

  async gallery({ limit = 24, cursorCreatedAt = null, cursorId = null, classificationStatus = null, studio = null, franchise = null, search = null } = {}) {
    return await this.request("gallery", {
      limit,
      cursor_created_at: cursorCreatedAt,
      cursor_id: cursorId,
      classification_status: classificationStatus,
      studio,
      franchise,
      search,
    });
  }

  async taxonomy({ classificationStatus = null, search = null } = {}) {
    return await this.request("taxonomy", {
      classification_status: classificationStatus,
      search,
    });
  }
  async curate(payload) {
    return await this.request("curate", {
      id: payload.id,
      fileName: payload.fileName ?? null,
      studio: payload.studio ?? null,
      franchise: payload.franchise ?? null,
      characterName: payload.characterName ?? null,
      classificationStatus: payload.classificationStatus ?? "classified",
      curatedFolder: payload.curatedFolder ?? null,
      duplicateState: payload.duplicateState ?? "none",
      duplicateOf: payload.duplicateOf ?? null,
      note: payload.note ?? null,
    });
  }
}

export { tokenFromObject };
