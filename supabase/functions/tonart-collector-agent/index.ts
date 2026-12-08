import { getServiceClient } from "../_shared/supabase.ts";

type Obj = Record<string, unknown>;
const db = getServiceClient();
const bucket = "tonart-collector-assets";

class AgentError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly code = "collector_error",
  ) {
    super(message);
  }
}
function object(value: unknown): Obj {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new AgentError("Invalid object");
  return value as Obj;
}
function text(value: unknown, max = 500, allowEmpty = false): string {
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (!allowEmpty && !value.trim())
  ) {
    throw new AgentError("Invalid text value");
  }
  return value.trim();
}
function integer(value: unknown, max: number): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > max)
    throw new AgentError("Invalid numeric value");
  return n;
}
function shaValue(value: unknown): string {
  const s = text(value, 64);
  if (!/^[a-f0-9]{64}$/.test(s)) throw new AgentError("Invalid SHA-256");
  return s;
}
async function sha256Bytes(value: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", value));
  return Array.from(digest)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
function json(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
async function authenticate(
  req: Request,
): Promise<{ id: string; scopes: string[] }> {
  const token = req.headers.get("x-tonart-collector-token") ?? "";
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    throw new AgentError("Machine identity required", 401, "unauthorized");
  }
  const { data, error } = await db
    .from("tonart_collector_machine_credentials")
    .select("id,scopes,expires_at,revoked_at")
    .eq("token_hash", await sha256(token))
    .maybeSingle();
  if (error)
    throw new AgentError(
      "Identity registry unavailable",
      503,
      "identity_store_unavailable",
    );
  if (!data || data.revoked_at || Date.parse(data.expires_at) <= Date.now()) {
    throw new AgentError(
      "Machine identity expired or revoked",
      401,
      "unauthorized",
    );
  }
  const { error: touchError } = await db
    .from("tonart_collector_machine_credentials")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id);
  if (touchError)
    throw new AgentError(
      "Identity registry update failed",
      503,
      "identity_store_unavailable",
    );
  return {
    id: data.id,
    scopes: Array.isArray(data.scopes) ? (data.scopes as string[]) : [],
  };
}
function requireScope(who: { scopes: string[] }, scope: string): void {
  if (!who.scopes.includes(scope))
    throw new AgentError("Scope denied", 403, "scope_denied");
}
function canonicalPath(digest: string): string {
  return "originals/" + digest.slice(0, 2) + "/" + digest + ".webp";
}
async function createSignedDownloads(
  paths: string[],
): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  const { data, error } = await db.storage
    .from(bucket)
    .createSignedUrls(unique, 900);
  if (error)
    throw new AgentError("Could not sign private files", 503, "sign_failed");
  const signed: Record<string, string> = {};
  for (const item of data ?? [])
    if (item.path && item.signedUrl) signed[item.path] = item.signedUrl;
  return signed;
}

async function prepare(body: Obj, who: { id: string }): Promise<Obj> {
  const source = object(body.source);
  const postInput = object(body.post);
  const input = object(body.asset);
  const digest = shaValue(input.sha256);
  const size = integer(input.file_size, 50 * 1024 * 1024);
  if (input.mime_type !== "image/webp")
    throw new AgentError("Only WebP assets are accepted", 415, "webp_required");

  const sourceRow = {
    local_id: text(source.local_id, 128),
    peer_id: text(source.peer_id, 128),
    peer_ref: text(source.peer_ref ?? source.peer_id, 128),
    topic_id: text(source.topic_id ?? "", 128, true),
    link: text(source.link, 2048),
    chat_title: text(source.chat_title, 300),
    topic_title: text(source.topic_title ?? "", 300, true),
    source_type: text(source.source_type, 16),
    folder_name: text(source.folder_name, 500),
    active: true,
  };
  if (!["chat", "topic"].includes(sourceRow.source_type))
    throw new AgentError("Invalid source type");
  const { data: remoteSource, error: sourceError } = await db
    .from("tonart_collector_sources")
    .upsert(sourceRow, { onConflict: "peer_id,topic_id" })
    .select("id")
    .single();
  if (sourceError || !remoteSource)
    throw new AgentError("Source sync failed", 503, "source_sync_failed");

  const postRow = {
    local_id: text(postInput.local_id, 128),
    source_id: remoteSource.id,
    post_key: text(postInput.post_key, 240),
    first_message_id: integer(
      postInput.first_message_id,
      Number.MAX_SAFE_INTEGER,
    ),
    title: text(postInput.title || "Postagem", 500),
    folder_path: text(postInput.folder_path ?? "", 1200, true),
  };
  const { data: remotePost, error: postError } = await db
    .from("tonart_collector_posts")
    .upsert(postRow, { onConflict: "source_id,post_key" })
    .select("id")
    .single();
  if (postError || !remotePost)
    throw new AgentError("Post sync failed", 503, "post_sync_failed");

  const path = canonicalPath(digest);
  const { data: found, error: lookupError } = await db
    .from("tonart_collector_assets")
    .select("id,sha256,storage_path,storage_status,original_size,original_mime")
    .eq("sha256", digest)
    .maybeSingle();
  if (lookupError)
    throw new AgentError("Asset lookup failed", 503, "asset_lookup_failed");
  let asset = found;
  if (
    asset &&
    (asset.storage_path !== path ||
      Number(asset.original_size) !== size ||
      asset.original_mime !== "image/webp")
  ) {
    throw new AgentError(
      "Existing asset conflicts with its hash",
      409,
      "asset_conflict",
    );
  }
  if (!asset) {
    const { data, error } = await db
      .from("tonart_collector_assets")
      .insert({
        sha256: digest,
        storage_path: path,
        original_mime: "image/webp",
        original_size: size,
        original_name: text(input.file_name, 240),
        webp_path: path,
        webp_sha256: digest,
        storage_status: "queued",
        conversion_status: "converted",
      })
      .select(
        "id,sha256,storage_path,storage_status,original_size,original_mime",
      )
      .single();
    if (error || !data)
      throw new AgentError(
        "Asset registration failed",
        503,
        "asset_register_failed",
      );
    asset = data;
  }

  let uploadToken: string | null = null;
  if (asset.storage_status !== "stored") {
    const { data, error } = await db.storage
      .from(bucket)
      .createSignedUploadUrl(path, { upsert: true });
    if (error || !data?.token)
      throw new AgentError("Signed upload failed", 503, "signed_upload_failed");
    uploadToken = data.token;
    const { error: statusError } = await db
      .from("tonart_collector_assets")
      .update({
        storage_status: "uploading",
        updated_at: new Date().toISOString(),
      })
      .eq("id", asset.id);
    if (statusError)
      throw new AgentError(
        "Asset state update failed",
        503,
        "asset_state_failed",
      );
  }
  return {
    prepared: {
      source_id: remoteSource.id,
      post_id: remotePost.id,
      asset: {
        id: asset.id,
        sha256: digest,
        storage_path: asset.storage_path,
        storage_status: asset.storage_status,
        upload_token: uploadToken,
      },
      machine_id: who.id,
    },
  };
}

async function complete(body: Obj, who: { id: string }): Promise<Obj> {
  const sourceId = text(body.source_id, 64);
  const postId = text(body.post_id, 64);
  const assetId = text(body.asset_id, 64);
  const digest = shaValue(body.sha256);
  const input = object(body.occurrence);
  const { data: asset, error: assetError } = await db
    .from("tonart_collector_assets")
    .select("id,sha256,storage_path,storage_status,original_size,original_mime")
    .eq("id", assetId)
    .maybeSingle();
  if (
    assetError ||
    !asset ||
    asset.sha256 !== digest ||
    asset.original_mime !== "image/webp"
  ) {
    throw new AgentError("Asset ledger mismatch", 409, "asset_mismatch");
  }
  if (asset.storage_path !== canonicalPath(digest)) {
    throw new AgentError(
      "Asset path does not match its SHA-256",
      409,
      "asset_path_mismatch",
    );
  }
  const parts = String(asset.storage_path).split("/");
  const name = parts.pop() ?? "";
  const { data: files, error: storageError } = await db.storage
    .from(bucket)
    .list(parts.join("/"), { search: name, limit: 10 });
  if (storageError)
    throw new AgentError(
      "Storage verification failed",
      503,
      "storage_verification_failed",
    );
  const metadata = files?.find((file) => file.name === name)?.metadata as
    | Record<string, unknown>
    | undefined;
  if (
    !metadata ||
    Number(metadata.size) !== Number(asset.original_size) ||
    String(metadata.mimetype) !== "image/webp"
  ) {
    throw new AgentError(
      "Uploaded object failed MIME/size validation",
      409,
      "object_integrity_mismatch",
    );
  }

  if (asset.storage_status !== "stored") {
    const { data: storedFile, error: downloadError } = await db.storage
      .from(bucket)
      .download(asset.storage_path);
    if (downloadError || !storedFile)
      throw new AgentError(
        "Could not verify uploaded object bytes",
        503,
        "storage_hash_unavailable",
      );
    if (storedFile.size !== Number(asset.original_size)) {
      throw new AgentError(
        "Uploaded object size does not match the asset ledger",
        409,
        "object_integrity_mismatch",
      );
    }
    const bytes = new Uint8Array(await storedFile.arrayBuffer());
    const riff = String.fromCharCode(...bytes.subarray(0, 4));
    const webp = String.fromCharCode(...bytes.subarray(8, 12));
    if (
      riff !== "RIFF" ||
      webp !== "WEBP" ||
      (await sha256Bytes(bytes)) !== digest
    ) {
      throw new AgentError(
        "Uploaded object SHA-256/WebP signature does not match the asset ledger",
        409,
        "object_integrity_mismatch",
      );
    }
  }
  const { data: post } = await db
    .from("tonart_collector_posts")
    .select("id,source_id")
    .eq("id", postId)
    .maybeSingle();
  if (!post || post.source_id !== sourceId)
    throw new AgentError("Source/post mismatch", 409, "source_post_mismatch");

  const messageId = integer(input.message_id, Number.MAX_SAFE_INTEGER);
  const localId = text(input.local_id, 128);
  const states = ["none", "same_asset", "candidate", "confirmed", "dismissed"];
  const duplicateState = String(input.duplicate_state ?? "none");
  if (!states.includes(duplicateState))
    throw new AgentError("Invalid duplicate state");
  const duplicateOf = input.duplicate_of ? text(input.duplicate_of, 64) : null;
  if (duplicateState === "confirmed" && !duplicateOf)
    throw new AgentError("Confirmed duplicate requires canonical row");
  if (duplicateOf) {
    const { data: canonical } = await db
      .from("tonart_collector_occurrences")
      .select("asset_id")
      .eq("id", duplicateOf)
      .maybeSingle();
    if (!canonical || canonical.asset_id !== assetId)
      throw new AgentError("Duplicate canonical asset mismatch", 409);
  }

  const fields = {
    local_id: localId,
    source_id: sourceId,
    post_id: postId,
    asset_id: assetId,
    telegram_message_id: messageId,
    file_name: text(input.file_name, 240),
    mime_type: "image/webp",
    source_mime_type: text(input.source_mime_type ?? "image/webp", 100),
    source_sha256: input.source_sha256 ? shaValue(input.source_sha256) : null,
    source_size:
      input.source_size == null
        ? null
        : integer(input.source_size, Number.MAX_SAFE_INTEGER),
    conversion_version: text(input.conversion_version ?? "webp-v1", 80),
    download_status: "downloaded",
    duplicate_state: duplicateState,
    duplicate_of: duplicateOf,
    updated_at: new Date().toISOString(),
  };
  const { data: old, error: lookupError } = await db
    .from("tonart_collector_occurrences")
    .select("id")
    .eq("source_id", sourceId)
    .eq("telegram_message_id", messageId)
    .maybeSingle();
  if (lookupError) throw new AgentError("Occurrence lookup failed", 503);
  const saved = old
    ? await db
        .from("tonart_collector_occurrences")
        .update(fields)
        .eq("id", old.id)
        .select("id,local_id")
        .single()
    : await db
        .from("tonart_collector_occurrences")
        .insert({ ...fields, classification_status: "unclassified" })
        .select("id,local_id")
        .single();
  if (saved.error || !saved.data)
    throw new AgentError("Occurrence sync failed", 503);
  const { error: commitError } = await db
    .from("tonart_collector_assets")
    .update({
      storage_status: "stored",
      webp_path: asset.storage_path,
      webp_sha256: digest,
      updated_at: new Date().toISOString(),
    })
    .eq("id", assetId);
  if (commitError) throw new AgentError("Asset commit failed", 503);
  const { error: auditError } = await db
    .from("tonart_collector_audit_events")
    .insert({
      actor_user_id: null,
      entity_type: "occurrence",
      entity_id: saved.data.id,
      action: "machine_sync",
      details: {
        machine_id: who.id,
        local_id: localId,
        sha256: digest,
        message_id: messageId,
      },
    });
  if (auditError)
    throw new AgentError(
      "Occurrence saved but audit recording failed",
      503,
      "sync_audit_failed",
    );
  return {
    completed: {
      occurrence_id: saved.data.id,
      local_id: saved.data.local_id,
      asset_id: assetId,
    },
  };
}

async function dashboard(): Promise<Obj> {
  const { data, error } = await db.rpc("tonart_collector_agent_dashboard");
  if (error)
    throw new AgentError("Dashboard query failed", 503, "dashboard_failed");
  return (data ?? {}) as Obj;
}

async function gallery(body: Obj): Promise<Obj> {
  const limit = integer(body.limit ?? 24, 48);
  let query = db
    .from("tonart_collector_occurrences")
    .select(
      "id,local_id,asset_id,created_at,telegram_message_id,file_name,classification_status,studio,franchise,character_name,curated_folder,duplicate_state,duplicate_of,source:tonart_collector_sources(chat_title,topic_title),post:tonart_collector_posts(title),asset:tonart_collector_assets(storage_path,preview_path,sha256,original_mime,original_size,webp_path)",
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  if (body.cursor_created_at) {
    const cursorCreated = text(body.cursor_created_at, 80);
    const cursorId = text(body.cursor_id, 64);
    if (
      !Number.isFinite(Date.parse(cursorCreated)) ||
      !/^[0-9a-f-]{36}$/i.test(cursorId)
    ) {
      throw new AgentError("Invalid gallery cursor");
    }
    query = query.or(
      `created_at.lt.${cursorCreated},and(created_at.eq.${cursorCreated},id.lt.${cursorId})`,
    );
  }
  if (body.classification_status)
    query = query.eq(
      "classification_status",
      text(body.classification_status, 32),
    );
  if (body.studio) query = query.eq("studio", text(body.studio, 120));
  if (body.franchise) query = query.eq("franchise", text(body.franchise, 160));
  if (body.search)
    query = query.textSearch("search_vector", text(body.search, 180), {
      config: "simple",
      type: "websearch",
    });

  const { data, error } = await query;
  if (error)
    throw new AgentError("Gallery query failed", 503, "gallery_failed");
  const selected = data ?? [];
  const hasMore = selected.length > limit;
  const items = selected.slice(0, limit).map((row: Obj) => {
    const source = object(row.source ?? {});
    const post = object(row.post ?? {});
    const asset = object(row.asset ?? {});
    const storagePath = String(asset.storage_path ?? "");
    const previewPath = String(
      asset.preview_path || asset.webp_path || storagePath,
    );
    return {
      id: row.id,
      local_id: row.local_id,
      asset_id: row.asset_id,
      created_at: row.created_at,
      message_id: row.telegram_message_id,
      file_name: row.file_name,
      source_title: [source.chat_title, source.topic_title]
        .filter(Boolean)
        .join(" / "),
      post_title: post.title ?? null,
      storage_path: storagePath,
      preview_path: previewPath,
      sha256: asset.sha256 ?? null,
      mime_type: asset.original_mime ?? null,
      file_size: asset.original_size ?? null,
      classification_status: row.classification_status,
      studio: row.studio,
      franchise: row.franchise,
      character_name: row.character_name,
      curated_folder: row.curated_folder,
      duplicate_state: row.duplicate_state,
      duplicate_of: row.duplicate_of,
    };
  });
  const signedUrls = await createSignedDownloads(
    items.map((row: Obj) => String(row.preview_path || row.storage_path || "")),
  );
  for (const item of items) {
    const imagePath = String(item.preview_path || item.storage_path || "");
    (item as Obj).image_url = signedUrls[imagePath] ?? null;
  }
  const last = items.at(-1);
  return {
    items,
    has_more: hasMore,
    next_cursor:
      hasMore && last ? { created_at: last.created_at, id: last.id } : null,
    page_size: limit,
  };
}

async function galleryTaxonomy(body: Obj): Promise<Obj> {
  const classificationStatus = body.classification_status ? text(body.classification_status, 32) : null;
  const search = body.search ? text(body.search, 180) : null;
  const { data, error } = await db.rpc("tonart_collector_machine_gallery_taxonomy", {
    p_classification_status: classificationStatus,
    p_search: search,
  });
  if (error) throw new AgentError("Gallery taxonomy query failed", 503, "gallery_taxonomy_failed");
  return {
    taxonomy: data ?? { studios: [], total_models: 0, total_records: 0 },
  };
}
async function restorePage(body: Obj): Promise<Obj> {
  const limit = integer(body.p_limit ?? 24, 48);
  let query = db
    .from("tonart_collector_occurrences")
    .select(
      "id,local_id,created_at,telegram_message_id,file_name,mime_type,download_status,classification_status,studio,franchise,character_name,curated_folder,duplicate_state,duplicate_of,source_mime_type,source_sha256,source_size,conversion_version,source:tonart_collector_sources(id,local_id,link,peer_id,peer_ref,topic_id,chat_title,topic_title,source_type,folder_name,active,created_at),post:tonart_collector_posts(id,local_id,post_key,first_message_id,title,folder_path,created_at),asset:tonart_collector_assets(id,sha256,storage_path,original_mime,original_size,original_name,webp_path,webp_sha256,storage_status)",
    )
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(limit);

  if (body.p_cursor_created_at) {
    const cursorCreated = text(body.p_cursor_created_at, 80);
    const cursorId = text(body.p_cursor_id, 64);
    if (
      !Number.isFinite(Date.parse(cursorCreated)) ||
      !/^[0-9a-f-]{36}$/i.test(cursorId)
    ) {
      throw new AgentError("Invalid restore cursor");
    }
    query = query.or(
      `created_at.gt.${cursorCreated},and(created_at.eq.${cursorCreated},id.gt.${cursorId})`,
    );
  }

  const { data, error } = await query;
  if (error)
    throw new AgentError("Restore query failed", 503, "restore_page_failed");
  const selected = data ?? [];
  if (!selected.length) return { rows: [], signed_urls: {} };

  const canonicalIds = [
    ...new Set(
      selected.map((row: Obj) => row.duplicate_of).filter(Boolean) as string[],
    ),
  ];
  const canonicalById = new Map<string, string>();
  if (canonicalIds.length) {
    const { data: canonical, error: canonicalError } = await db
      .from("tonart_collector_occurrences")
      .select("id,local_id")
      .in("id", canonicalIds);
    if (canonicalError)
      throw new AgentError("Could not resolve duplicate references", 503);
    for (const row of canonical ?? []) canonicalById.set(row.id, row.local_id);
  }

  const rows = selected.map((row: Obj) => {
    const source = object(row.source ?? {});
    const post = object(row.post ?? {});
    const asset = object(row.asset ?? {});
    return {
      occurrence_id: row.id,
      occurrence_local_id: row.local_id,
      occurrence_created_at: row.created_at,
      telegram_message_id: row.telegram_message_id,
      file_name: row.file_name,
      mime_type: row.mime_type,
      download_status: row.download_status,
      classification_status: row.classification_status,
      studio: row.studio,
      franchise: row.franchise,
      character_name: row.character_name,
      curated_folder: row.curated_folder,
      duplicate_state: row.duplicate_state,
      duplicate_of: row.duplicate_of,
      canonical_local_id: row.duplicate_of
        ? (canonicalById.get(String(row.duplicate_of)) ?? null)
        : null,
      source_cloud_id: source.id ?? null,
      source_local_id: source.local_id ?? null,
      source_link: source.link ?? null,
      peer_id: source.peer_id ?? null,
      peer_ref: source.peer_ref ?? null,
      topic_id: source.topic_id ?? null,
      chat_title: source.chat_title ?? null,
      topic_title: source.topic_title ?? null,
      source_type: source.source_type ?? null,
      source_folder_name: source.folder_name ?? null,
      source_active: source.active ?? null,
      source_created_at: source.created_at ?? null,
      post_cloud_id: post.id ?? null,
      post_local_id: post.local_id ?? null,
      post_key: post.post_key ?? null,
      first_message_id: post.first_message_id ?? null,
      post_title: post.title ?? null,
      post_folder_path: post.folder_path ?? null,
      post_created_at: post.created_at ?? null,
      asset_cloud_id: asset.id ?? null,
      asset_sha256: asset.sha256 ?? null,
      storage_path: asset.storage_path ?? null,
      original_mime: asset.original_mime ?? null,
      original_size: asset.original_size ?? null,
      original_name: asset.original_name ?? null,
      webp_path: asset.webp_path ?? null,
      webp_sha256: asset.webp_sha256 ?? null,
      storage_status: asset.storage_status ?? null,
      source_mime_type: row.source_mime_type,
      source_sha256: row.source_sha256,
      source_size: row.source_size,
      conversion_version: row.conversion_version,
    };
  });
  const signedUrls = await createSignedDownloads(
    rows.map((row: Obj) => String(row.storage_path || "")),
  );
  return { rows, signed_urls: signedUrls };
}

async function curate(body: Obj, who: { id: string }): Promise<Obj> {
  const id = text(body.id, 64);
  const { data: before, error: readError } = await db
    .from("tonart_collector_occurrences")
    .select(
      "id,asset_id,file_name,studio,franchise,character_name,classification_status,curated_folder,duplicate_state,duplicate_of",
    )
    .eq("id", id)
    .maybeSingle();
  if (readError)
    throw new AgentError(
      "Could not inspect occurrence",
      503,
      "curation_read_failed",
    );
  if (!before)
    throw new AgentError(
      "Collector occurrence not found",
      404,
      "occurrence_not_found",
    );

  const status = body.classificationStatus ?? "classified";
  const duplicateState = body.duplicateState ?? "none";
  if (
    !["unclassified", "classified", "review", "discarded"].includes(
      String(status),
    )
  ) {
    throw new AgentError("Invalid classification status");
  }
  if (
    !["none", "same_asset", "candidate", "confirmed", "dismissed"].includes(
      String(duplicateState),
    )
  ) {
    throw new AgentError("Invalid duplicate state");
  }
  const duplicateOf = body.duplicateOf ? text(body.duplicateOf, 64) : null;
  if (duplicateOf === id || (duplicateState === "confirmed" && !duplicateOf)) {
    throw new AgentError("Invalid duplicate reference");
  }
  if (duplicateOf) {
    const { data: canonical, error: canonicalError } = await db
      .from("tonart_collector_occurrences")
      .select("id")
      .eq("id", duplicateOf)
      .maybeSingle();
    if (canonicalError || !canonical)
      throw new AgentError("Canonical duplicate occurrence not found", 404);
  }

  const patch: Obj = {
    classification_status: status,
    duplicate_state: duplicateState,
    duplicate_of: duplicateOf,
    updated_at: new Date().toISOString(),
  };
  if (body.fileName != null) patch.file_name = text(body.fileName, 240);
  if (body.studio != null) patch.studio = text(body.studio, 120, true) || null;
  if (body.franchise != null)
    patch.franchise = text(body.franchise, 160, true) || null;
  if (body.characterName != null)
    patch.character_name = text(body.characterName, 160, true) || null;
  if (body.curatedFolder != null)
    patch.curated_folder = text(body.curatedFolder, 500, true) || null;

  const { data: after, error: updateError } = await db
    .from("tonart_collector_occurrences")
    .update(patch)
    .eq("id", id)
    .select(
      "id,file_name,studio,franchise,character_name,classification_status,curated_folder,duplicate_state,duplicate_of",
    )
    .single();
  if (updateError || !after)
    throw new AgentError(
      "Could not save collector curation",
      503,
      "curation_failed",
    );

  const { error: auditError } = await db
    .from("tonart_collector_audit_events")
    .insert({
      actor_user_id: null,
      entity_type: "occurrence",
      entity_id: id,
      action:
        before.file_name !== after.file_name
          ? "machine_rename_and_curate"
          : "machine_curate",
      before_state: {
        fileName: before.file_name,
        studio: before.studio,
        franchise: before.franchise,
        characterName: before.character_name,
        classificationStatus: before.classification_status,
        curatedFolder: before.curated_folder,
        duplicateState: before.duplicate_state,
        duplicateOf: before.duplicate_of,
      },
      after_state: after,
      details: {
        machine_id: who.id,
        note: body.note ? text(body.note, 1200, true) : null,
      },
    });
  if (auditError)
    throw new AgentError(
      "Curation was saved but audit recording failed",
      503,
      "curation_audit_failed",
    );
  return { result: { id, before, after } };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  if (
    req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  ) {
    return json(415, { error: "application_json_required" });
  }
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > 256 * 1024)
      throw new AgentError("Request too large", 413);
    const body = object(raw ? JSON.parse(raw) : {});
    const who = await authenticate(req);
    const action = text(body.action, 40);
    if (action === "dashboard") {
      requireScope(who, "read");
      return json(200, { ok: true, dashboard: await dashboard() });
    }
    if (action === "prepare") {
      requireScope(who, "sync");
      return json(200, { ok: true, ...(await prepare(body, who)) });
    }
    if (action === "complete") {
      requireScope(who, "sync");
      return json(200, { ok: true, ...(await complete(body, who)) });
    }
    if (action === "taxonomy") {
      requireScope(who, "read");
      return json(200, { ok: true, ...(await galleryTaxonomy(body)) });
    }    if (action === "gallery") {
      requireScope(who, "read");
      return json(200, { ok: true, ...(await gallery(body)) });
    }
    if (action === "restore-page") {
      requireScope(who, "restore");
      return json(200, { ok: true, ...(await restorePage(body)) });
    }
    if (action === "curate") {
      requireScope(who, "curate");
      return json(200, { ok: true, ...(await curate(body, who)) });
    }
    throw new AgentError("Unknown action", 404, "unknown_action");
  } catch (error) {
    if (error instanceof AgentError)
      return json(error.status, { error: error.code, message: error.message });
    const message =
      error instanceof Error ? error.message.slice(0, 180) : "Unknown error";
    return json(500, { error: "internal_error", message });
  }
});
