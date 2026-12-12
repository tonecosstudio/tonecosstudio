import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

export class Store {
  constructor(dataDir) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.db = new DatabaseSync(path.join(dataDir, "state.sqlite"));
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sources (
        id TEXT PRIMARY KEY,
        link TEXT NOT NULL,
        peer_id TEXT NOT NULL,
        peer_ref TEXT NOT NULL,
        topic_id TEXT NOT NULL DEFAULT '',
        chat_title TEXT NOT NULL,
        topic_title TEXT NOT NULL DEFAULT '',
        source_type TEXT NOT NULL CHECK(source_type IN ('chat','topic')),
        folder_name TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        backfill INTEGER NOT NULL DEFAULT 1,
        backfill_complete INTEGER NOT NULL DEFAULT 0,
        last_message_id INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(peer_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL REFERENCES sources(id),
        post_key TEXT NOT NULL,
        first_message_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        folder_path TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE(source_id, post_key)
      );

      CREATE TABLE IF NOT EXISTS media (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL REFERENCES sources(id),
        post_id TEXT NOT NULL REFERENCES posts(id),
        message_id INTEGER NOT NULL,
        file_path TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK(status IN ('pending','downloading','downloaded','failed')),
        sha256 TEXT,
        file_size INTEGER,
        attempts INTEGER NOT NULL DEFAULT 0,
        retry_after TEXT,
        last_error TEXT,
        updated_at TEXT NOT NULL,
        UNIQUE(source_id, message_id)
      );

      CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL,
        level TEXT NOT NULL,
        message TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_media_status ON media(status, retry_after);
      CREATE INDEX IF NOT EXISTS idx_media_source ON media(source_id);
      CREATE INDEX IF NOT EXISTS idx_posts_source ON posts(source_id);
    `);

    this.ensureColumn("sources", "cloud_id", "TEXT");
    this.ensureColumn("posts", "cloud_id", "TEXT");
    this.ensureColumn("media", "cloud_status", "TEXT NOT NULL DEFAULT 'pending'");
    this.ensureColumn("media", "cloud_asset_id", "TEXT");
    this.ensureColumn("media", "cloud_occurrence_id", "TEXT");
    this.ensureColumn("media", "cloud_attempts", "INTEGER NOT NULL DEFAULT 0");
    this.ensureColumn("media", "cloud_retry_after", "TEXT");
    this.ensureColumn("media", "cloud_last_error", "TEXT");
    this.ensureColumn("media", "cloud_synced_at", "TEXT");
    this.ensureColumn("media", "cloud_tus_url", "TEXT");
    this.ensureColumn("media", "cloud_duplicate_state", "TEXT NOT NULL DEFAULT 'none'");
    this.ensureColumn("media", "cloud_curation_status", "TEXT NOT NULL DEFAULT 'idle'");
    this.ensureColumn("media", "cloud_curation_error", "TEXT");
    this.ensureColumn("media", "cloud_curation_retry_after", "TEXT");
    this.ensureColumn("media", "file_name", "TEXT");
    this.ensureColumn("media", "studio", "TEXT");
    this.ensureColumn("media", "franchise", "TEXT");
    this.ensureColumn("media", "character_name", "TEXT");
    this.ensureColumn("media", "classification_status", "TEXT NOT NULL DEFAULT 'unclassified'");
    this.ensureColumn("media", "curated_folder", "TEXT");
    this.ensureColumn("media", "duplicate_state", "TEXT NOT NULL DEFAULT 'none'");
    this.ensureColumn("media", "duplicate_of", "TEXT");
    this.ensureColumn("media", "curation_note", "TEXT");
    this.ensureColumn("media", "source_mime_type", "TEXT");
    this.ensureColumn("media", "source_sha256", "TEXT");
    this.ensureColumn("media", "source_size", "INTEGER");
    this.ensureColumn("media", "conversion_version", "TEXT");
    this.db.exec("CREATE TABLE IF NOT EXISTS audit_events (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, action TEXT NOT NULL, before_state TEXT, after_state TEXT, details TEXT NOT NULL DEFAULT '{}')");

    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_media_cloud_queue
        ON media(cloud_status, cloud_retry_after, message_id);
      CREATE INDEX IF NOT EXISTS idx_media_sha256 ON media(sha256);
      UPDATE media SET status='pending', updated_at=datetime('now') WHERE status='downloading';
      UPDATE media SET cloud_status='pending' WHERE cloud_status='syncing';
      UPDATE media SET cloud_curation_status='pending' WHERE cloud_curation_status='syncing';
    `);
  }

  ensureColumn(table, column, definition) {
    const columns = this.db.prepare(`PRAGMA table_info(${table})`).all();
    if (!columns.some(item => item.name === column)) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  close() {
    try { this.db.close(); } catch {}
  }

  getSetting(key, fallback = "") {
    const row = this.db.prepare("SELECT value FROM settings WHERE key=?").get(key);
    return row?.value ?? fallback;
  }

  setSetting(key, value) {
    this.db.prepare(
      "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value"
    ).run(key, String(value));
  }

  addSource(data) {
    const now = new Date().toISOString();
    const topicId = data.topicId ? String(data.topicId) : "";
    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO sources (
        id,link,peer_id,peer_ref,topic_id,chat_title,topic_title,source_type,
        folder_name,active,backfill,backfill_complete,created_at,updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,1,?,?,?,?)
      ON CONFLICT(peer_id,topic_id) DO UPDATE SET
        link=excluded.link, peer_ref=excluded.peer_ref,
        chat_title=excluded.chat_title, topic_title=excluded.topic_title,
        source_type=excluded.source_type, folder_name=excluded.folder_name,
        active=1, backfill=excluded.backfill,
        backfill_complete=CASE WHEN sources.backfill_complete=1
          THEN 1 ELSE excluded.backfill_complete END,
        updated_at=excluded.updated_at
    `).run(
      id, data.link, String(data.peerId), String(data.peerRef), topicId,
      data.chatTitle, data.topicTitle ?? "", data.sourceType, data.folderName,
      data.backfill ? 1 : 0, data.backfill ? 0 : 1, now, now
    );
    return this.db.prepare(
      "SELECT * FROM sources WHERE peer_id=? AND topic_id=?"
    ).get(String(data.peerId), topicId);
  }

  sourceMediaPaths(sourceId) {
    return this.db.prepare("SELECT file_path FROM media WHERE source_id=? AND status=? AND file_path IS NOT NULL ORDER BY rowid").all(sourceId, "downloaded").map(row => row.file_path);
  }
  getSource(id) {
    return this.db.prepare("SELECT * FROM sources WHERE id=?").get(id);
  }

  setSourceCloudId(id, cloudId) {
    this.db.prepare("UPDATE sources SET cloud_id=?, updated_at=? WHERE id=?")
      .run(cloudId, new Date().toISOString(), id);
  }

  listSources() {
    return this.db.prepare(`
      SELECT s.*,
        (SELECT COUNT(*) FROM media m WHERE m.source_id=s.id AND m.status='downloaded') AS downloaded_count,
        (SELECT COUNT(*) FROM media m WHERE m.source_id=s.id AND m.status IN ('pending','failed')) AS pending_count
      FROM sources s ORDER BY s.created_at DESC
    `).all().map(row => ({
      ...row,
      active: Boolean(row.active),
      backfill: Boolean(row.backfill),
      backfill_complete: Boolean(row.backfill_complete)
    }));
  }

  setSourceActive(id, active) {
    this.db.prepare(
      "UPDATE sources SET active=?, updated_at=? WHERE id=?"
    ).run(active ? 1 : 0, new Date().toISOString(), id);
  }

  removeSource(id) {
    // Soft-disable only: keep the deduplication ledger and downloaded files.
    this.setSourceActive(id, false);
  }

  savePost(source, post, folderPath) {
    const existing = this.db.prepare(
      "SELECT * FROM posts WHERE source_id=? AND post_key=?"
    ).get(source.id, post.postKey);
    if (existing) return existing;

    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO posts(id,source_id,post_key,first_message_id,title,folder_path,created_at)
      VALUES(?,?,?,?,?,?,?)
    `).run(
      id, source.id, post.postKey, post.firstMessageId,
      post.title, folderPath, new Date().toISOString()
    );
    return this.db.prepare("SELECT * FROM posts WHERE id=?").get(id);
  }

  setPostCloudId(id, cloudId) {
    this.db.prepare("UPDATE posts SET cloud_id=? WHERE id=?").run(cloudId, id);
  }

  saveMediaPending(source, post, media, filePath) {
    const now = new Date().toISOString();
    const existing = this.db.prepare(
      "SELECT * FROM media WHERE source_id=? AND message_id=?"
    ).get(source.id, Number(media.messageId));

    if (existing) {
      if (existing.status === "failed" && (!existing.retry_after || existing.retry_after <= now)) {
        this.db.prepare(
          "UPDATE media SET status='pending',last_error=NULL,retry_after=NULL,updated_at=? WHERE id=?"
        ).run(now, existing.id);
      }
      return this.db.prepare("SELECT * FROM media WHERE id=?").get(existing.id);
    }

    const id = randomUUID();
    this.db.prepare(`
      INSERT INTO media(
        id,source_id,post_id,message_id,file_path,mime_type,source_mime_type,status,updated_at
      ) VALUES(?,?,?,?,?,?,?,'pending',?)
    `).run(id, source.id, post.id, Number(media.messageId), filePath, media.mime, media.sourceMime || media.mime, now);

    return this.db.prepare("SELECT * FROM media WHERE id=?").get(id);
  }

  pendingMedia(sourceId = null, limit = 100) {
    if (sourceId) {
      return this.db.prepare(`
        SELECT m.*, s.folder_name AS source_folder
        FROM media m JOIN sources s ON s.id=m.source_id
        WHERE m.source_id=? AND s.active=1 AND m.status IN ('pending','failed')
          AND (m.retry_after IS NULL OR m.retry_after<=?)
        ORDER BY m.message_id LIMIT ?
      `).all(sourceId, new Date().toISOString(), limit);
    }
    return this.db.prepare(`
      SELECT m.*, s.folder_name AS source_folder
      FROM media m JOIN sources s ON s.id=m.source_id
      WHERE s.active=1 AND m.status IN ('pending','failed')
        AND (m.retry_after IS NULL OR m.retry_after<=?)
      ORDER BY m.message_id LIMIT ?
    `).all(new Date().toISOString(), limit);
  }

  markDownloading(id) {
    this.db.prepare(`
      UPDATE media SET status='downloading', attempts=attempts+1,
        last_error=NULL, retry_after=NULL, updated_at=? WHERE id=?
    `).run(new Date().toISOString(), id);
  }

  markDownloaded(id, sha256, fileSize, details = {}) {
    this.db.prepare("UPDATE media SET status='downloaded',file_path=coalesce(?,file_path),mime_type=coalesce(?,mime_type),sha256=?,file_size=?,source_mime_type=coalesce(source_mime_type,?),source_sha256=coalesce(?,source_sha256),source_size=coalesce(?,source_size),conversion_version=coalesce(?,conversion_version),last_error=NULL,retry_after=NULL,updated_at=? WHERE id=?").run(
      details.filePath || null, details.mimeType || null, sha256, fileSize,
      details.sourceMimeType || null, details.sourceSha256 || null,
      Number.isSafeInteger(details.sourceSize) ? details.sourceSize : null,
      details.conversionVersion || null, new Date().toISOString(), id
    );
  }

  setMediaFilePath(id, filePath) {
    this.db.prepare("UPDATE media SET file_path=?,updated_at=? WHERE id=?").run(filePath,new Date().toISOString(),id);
  }

  listUnconvertedMedia(limit = 50, afterRowId = 0) {
    const safeLimit = Math.max(1,Math.min(500,Number(limit)||50));
    return this.db.prepare("SELECT rowid AS internal_rowid,* FROM media WHERE status='downloaded' AND rowid>? AND (lower(file_path) NOT LIKE '%.webp' OR coalesce(mime_type,'')<>'image/webp' OR conversion_version IS NULL) ORDER BY rowid LIMIT ?").all(Number(afterRowId)||0,safeLimit);
  }

  updateMediaConversion(id, details) {
    this.db.prepare("UPDATE media SET file_path=?,mime_type='image/webp',sha256=?,file_size=?,source_mime_type=coalesce(source_mime_type,?),source_sha256=?,source_size=?,conversion_version=?,cloud_status=CASE WHEN cloud_status='synced' THEN cloud_status ELSE 'pending' END,cloud_asset_id=CASE WHEN cloud_status='synced' THEN cloud_asset_id ELSE NULL END,cloud_occurrence_id=CASE WHEN cloud_status='synced' THEN cloud_occurrence_id ELSE NULL END,cloud_tus_url=CASE WHEN cloud_status='synced' THEN cloud_tus_url ELSE NULL END,cloud_synced_at=CASE WHEN cloud_status='synced' THEN cloud_synced_at ELSE NULL END,updated_at=? WHERE id=? AND status='downloaded'").run(
      details.filePath,details.sha256,details.fileSize,details.sourceMimeType||null,
      details.sourceSha256,details.sourceSize,details.conversionVersion,new Date().toISOString(),id
    );
  }

  markFailed(id, message, retrySeconds = 60) {
    const retryAfter = new Date(Date.now() + retrySeconds * 1000).toISOString();
    this.db.prepare(`
      UPDATE media SET status='failed',last_error=?,retry_after=?,updated_at=? WHERE id=?
    `).run(String(message).slice(0, 400), retryAfter, new Date().toISOString(), id);
  }

  pendingCloudMedia(limit = 1) {
    const safeLimit = Math.max(1, Math.min(20, Number(limit) || 1));
    let priority = [];
    try { priority = JSON.parse(this.getSetting("cloudBatchPriority", "[]")); } catch {}
    if (!Array.isArray(priority)) priority = [];
    priority = priority.filter(value => typeof value === "string" && value.length > 0).slice(0, 5);
    const base = "SELECT m.*, s.cloud_id AS source_cloud_id, s.peer_id, s.topic_id, s.link, s.peer_ref, s.chat_title, s.topic_title, s.source_type, s.folder_name, p.cloud_id AS post_cloud_id, p.post_key, p.first_message_id, p.title AS post_title, p.folder_path AS post_folder_path FROM media m JOIN sources s ON s.id=m.source_id JOIN posts p ON p.id=m.post_id WHERE m.status='downloaded' AND m.cloud_status IN ('pending','failed') AND (m.cloud_retry_after IS NULL OR m.cloud_retry_after<=?)";
    const now = new Date().toISOString();
    if (priority.length) {
      const slots = priority.map(() => "?").join(",");
      const sql = base + " ORDER BY CASE WHEN m.source_id IN (" + slots + ") THEN 0 ELSE 1 END, m.message_id, m.id LIMIT ?";
      return this.db.prepare(sql).all(now, ...priority, safeLimit);
    }
    return this.db.prepare(base + " ORDER BY m.message_id, m.id LIMIT ?").all(now, safeLimit);
  }

  claimCloudMedia(limit = 1) {
    if (Number(limit) <= 0) return [];
    const safeLimit = Math.max(1, Math.min(5, Number(limit) || 1));
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const rows = this.pendingCloudMedia(safeLimit);
      const claimed = [];
      const update = this.db.prepare("UPDATE media SET cloud_status='syncing',cloud_attempts=cloud_attempts+1,cloud_last_error=NULL,cloud_retry_after=NULL,updated_at=? WHERE id=? AND cloud_status IN ('pending','failed') AND (cloud_retry_after IS NULL OR cloud_retry_after<=?)");
      const now = new Date().toISOString();
      for (const row of rows) {
        const result = update.run(now, row.id, now);
        if (Number(result.changes || 0) === 1) claimed.push(row.id);
      }
      const full = [];
      const query = this.db.prepare("SELECT m.*,s.cloud_id AS source_cloud_id,s.peer_id,s.topic_id,s.link,s.peer_ref,s.chat_title,s.topic_title,s.source_type,s.folder_name,p.cloud_id AS post_cloud_id,p.post_key,p.first_message_id,p.title AS post_title,p.folder_path AS post_folder_path FROM media m JOIN sources s ON s.id=m.source_id JOIN posts p ON p.id=m.post_id WHERE m.id=?");
      for (const id of claimed) {
        const row = query.get(id);
        if (row) full.push(row);
      }
      this.db.exec("COMMIT");
      return full;
    } catch (error) {
      try { this.db.exec("ROLLBACK"); } catch {}
      throw error;
    }
  }

  claimCloudCurations(limit = 1) {
    if (Number(limit) <= 0) return [];
    const safeLimit = Math.max(1, Math.min(5, Number(limit) || 1));
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const rows = this.pendingCloudCurations(safeLimit);
      const claimed = [];
      const update = this.db.prepare("UPDATE media SET cloud_curation_status='syncing',cloud_curation_error=NULL,cloud_curation_retry_after=NULL,updated_at=? WHERE id=? AND cloud_curation_status IN ('pending','failed') AND (cloud_curation_retry_after IS NULL OR cloud_curation_retry_after<=?)");
      const now = new Date().toISOString();
      for (const row of rows) {
        const result = update.run(now, row.id, now);
        if (Number(result.changes || 0) === 1) claimed.push(row.id);
      }
      const query = this.db.prepare("SELECT m.*,c.cloud_occurrence_id AS canonical_cloud_occurrence_id FROM media m LEFT JOIN media c ON c.id=m.duplicate_of WHERE m.id=?");
      const full = claimed.map(id => query.get(id)).filter(Boolean);
      this.db.exec("COMMIT");
      return full;
    } catch (error) {
      try { this.db.exec("ROLLBACK"); } catch {}
      throw error;
    }
  }
  markCloudSyncing(id) {
    this.db.prepare(`
      UPDATE media SET cloud_status='syncing', cloud_attempts=cloud_attempts+1,
        cloud_last_error=NULL, cloud_retry_after=NULL, updated_at=? WHERE id=?
    `).run(new Date().toISOString(), id);
  }

  setCloudTusUrl(id, url) {
    this.db.prepare("UPDATE media SET cloud_tus_url=?, updated_at=? WHERE id=?")
      .run(url || null, new Date().toISOString(), id);
  }

  listMediaForTelegramMetadataCuration(limit = 1000, sourceIds = null) {
    const bounded = Math.max(1, Math.min(5000, Number(limit) || 1000));
    const ids = Array.isArray(sourceIds)
      ? [...new Set(sourceIds.filter(value => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value)))].slice(0, 5)
      : null;
    if (Array.isArray(sourceIds) && ids.length === 0) return [];
    const sourceFilter = ids ? " AND m.source_id IN (" + ids.map(() => "?").join(",") + ")" : "";
    const sql = "SELECT m.id,m.message_id,m.file_path,m.sha256,m.file_name,m.studio,m.franchise,m.character_name,m.classification_status,m.curated_folder,m.duplicate_state,m.duplicate_of,m.curation_note,m.cloud_occurrence_id,s.chat_title,s.topic_title,s.folder_name,p.title AS post_title FROM media m JOIN sources s ON s.id=m.source_id JOIN posts p ON p.id=m.post_id WHERE m.status=? AND m.cloud_occurrence_id IS NOT NULL AND (m.classification_status=? OR m.franchise IN ('Yugioh','Yu Gi Oh','Yu-Gi-Oh','Pokemon'))" + sourceFilter + " ORDER BY m.rowid LIMIT ?";
    return this.db.prepare(sql).all("downloaded","unclassified",...(ids || []),bounded);
  }
  pendingCloudCurations(limit = 1) {
    const safeLimit = Math.max(1, Math.min(10, Number(limit) || 1));
    let priority = [];
    try { priority = JSON.parse(this.getSetting("cloudBatchPriority", "[]")); } catch {}
    if (!Array.isArray(priority)) priority = [];
    priority = priority.filter(value => typeof value === "string" && value.length > 0).slice(0, 5);
    const base = "SELECT m.*,c.cloud_occurrence_id AS canonical_cloud_occurrence_id FROM media m LEFT JOIN media c ON c.id=m.duplicate_of WHERE m.cloud_occurrence_id IS NOT NULL AND m.cloud_status='synced' AND m.cloud_curation_status IN ('pending','failed') AND (m.cloud_curation_retry_after IS NULL OR m.cloud_curation_retry_after<=?)";
    const now = new Date().toISOString();
    if (priority.length) {
      const slots = priority.map(() => "?").join(",");
      const sql = base + " ORDER BY CASE WHEN m.source_id IN (" + slots + ") THEN 0 ELSE 1 END, m.updated_at, m.rowid LIMIT ?";
      return this.db.prepare(sql).all(now, ...priority, safeLimit);
    }
    return this.db.prepare(base + " ORDER BY m.updated_at,m.rowid LIMIT ?").all(now, safeLimit);
  }

  markCloudCurated(id) {
    this.db.prepare("UPDATE media SET cloud_curation_status='synced',cloud_curation_error=NULL,cloud_curation_retry_after=NULL,updated_at=? WHERE id=?").run(new Date().toISOString(), id);
  }

  markCloudCurationFailed(id, message) {
    this.db.prepare("UPDATE media SET cloud_curation_status='failed',cloud_curation_error=?,cloud_curation_retry_after=?,updated_at=? WHERE id=?").run(String(message).slice(0,500),new Date(Date.now()+60000).toISOString(),new Date().toISOString(),id);
  }

  markCloudSynced(id, assetId, occurrenceId, duplicateState = "none") {
    this.db.prepare(`
      UPDATE media SET cloud_status='synced', cloud_asset_id=?, cloud_occurrence_id=?,
        cloud_duplicate_state=?, cloud_synced_at=?, cloud_last_error=NULL,
        cloud_retry_after=NULL, cloud_tus_url=NULL, updated_at=? WHERE id=?
    `).run(
      assetId, occurrenceId, duplicateState, new Date().toISOString(),
      new Date().toISOString(), id
    );
  }

  markCloudFailed(id, message, retrySeconds = 180, paused = false) {
    const retryAfter = new Date(Date.now() + retrySeconds * 1000).toISOString();
    this.db.prepare(`
      UPDATE media SET cloud_status=?, cloud_last_error=?, cloud_retry_after=?,
        updated_at=? WHERE id=?
    `).run(
      paused ? "quota_paused" : "failed",
      String(message).slice(0, 500), retryAfter, new Date().toISOString(), id
    );
  }

  resumeCloudQueue() {
    this.db.prepare("UPDATE media SET cloud_status='pending',cloud_retry_after=NULL,cloud_last_error=NULL,updated_at=? WHERE cloud_status='quota_paused'").run(new Date().toISOString());
    this.db.prepare("UPDATE media SET cloud_curation_status='pending',cloud_curation_error=NULL,cloud_curation_retry_after=NULL WHERE cloud_curation_status='failed'").run();
  }

  findExistingSha(sha256, excludeId = null) {
    return this.db.prepare(`
      SELECT id, file_path, message_id, cloud_asset_id, cloud_occurrence_id
      FROM media
      WHERE sha256=? AND status='downloaded' AND id<>coalesce(?, '')
      ORDER BY rowid ASC LIMIT 1
    `).get(sha256, excludeId);
  }

  cloudSummary() {
    const rows = this.db.prepare(
      "SELECT cloud_status,COUNT(*) AS count FROM media GROUP BY cloud_status"
    ).all();
    const counts = Object.fromEntries(rows.map(row => [row.cloud_status, Number(row.count)]));
    return {
      synced: counts.synced ?? 0,
      pending: counts.pending ?? 0,
      syncing: counts.syncing ?? 0,
      failed: counts.failed ?? 0,
      quota_paused: counts.quota_paused ?? 0,
      queued: (counts.pending ?? 0) + (counts.failed ?? 0) + (counts.quota_paused ?? 0)
    };
  }

  getMediaForCuration(localId) {
    return this.db.prepare("SELECT m.*, s.chat_title, s.topic_title, s.folder_name, p.title AS post_title, p.post_key, p.first_message_id, p.folder_path AS post_folder_path FROM media m JOIN sources s ON s.id=m.source_id JOIN posts p ON p.id=m.post_id WHERE m.id=? LIMIT 1").get(localId);
  }

  listMediaBySha(sha256) {
    return this.db.prepare("SELECT id,file_path,message_id,cloud_asset_id,cloud_occurrence_id FROM media WHERE sha256=? AND status='downloaded' ORDER BY rowid ASC").all(sha256);
  }

  markDuplicatesBySha(sha256, canonicalId) {
    return this.db.prepare("UPDATE media SET duplicate_state=CASE WHEN id=? THEN 'none' ELSE 'same_asset' END, duplicate_of=CASE WHEN id=? THEN NULL ELSE ? END, updated_at=? WHERE sha256=? AND status='downloaded'").run(canonicalId, canonicalId, canonicalId, new Date().toISOString(), sha256).changes;
  }

  updateMediaPathsBySha(sha256, filePath) {
    return this.db.prepare("UPDATE media SET file_path=?,updated_at=? WHERE sha256=? AND status='downloaded'").run(filePath, new Date().toISOString(), sha256).changes;
  }

  saveLocalCuration(id, fields) {
    const now = new Date().toISOString();
    this.db.prepare("UPDATE media SET file_name=coalesce(?,file_name),studio=?,franchise=?,character_name=?,classification_status=?,curated_folder=?,duplicate_state=?,duplicate_of=?,curation_note=?,updated_at=? WHERE id=?").run(fields.fileName || null, fields.studio || null, fields.franchise || null, fields.characterName || null, fields.classificationStatus || 'classified', fields.curatedFolder || null, fields.duplicateState || 'none', fields.duplicateOf || null, fields.note || null, now, id);
    this.db.prepare("UPDATE media SET cloud_curation_status='pending',cloud_curation_error=NULL,cloud_curation_retry_after=NULL WHERE id=? AND cloud_occurrence_id IS NOT NULL").run(id);
  }

  recordAuditEvent({ entityType, entityId, action, beforeState = null, afterState = null, details = {} }) {
    const id = randomUUID();
    this.db.prepare("INSERT INTO audit_events(id,created_at,entity_type,entity_id,action,before_state,after_state,details) VALUES(?,?,?,?,?,?,?,?)").run(id, new Date().toISOString(), entityType, String(entityId), action, beforeState === null ? null : JSON.stringify(beforeState), afterState === null ? null : JSON.stringify(afterState), JSON.stringify(details));
    return id;
  }

  recentAuditEvents(limit = 100) {
    return this.db.prepare("SELECT * FROM audit_events ORDER BY created_at DESC,id DESC LIMIT ?").all(limit).map(row => ({ ...row, before_state: row.before_state ? JSON.parse(row.before_state) : null, after_state: row.after_state ? JSON.parse(row.after_state) : null, details: JSON.parse(row.details || '{}') }));
  }

  restoreOccurrence(row, filePath, canonicalLocalId = null) {
    const now = new Date().toISOString();
    const sourceId = String(row.source_local_id || row.source_cloud_id);
    const postId = String(row.post_local_id || row.post_cloud_id);
    const mediaId = String(row.occurrence_local_id || row.occurrence_id);
    const sourceMime = row.source_mime_type || row.mime_type || "image/webp";
    const sourceSize = row.source_size === null || row.source_size === undefined ? null : Number(row.source_size);

    this.db.prepare("INSERT INTO sources(id,link,peer_id,peer_ref,topic_id,chat_title,topic_title,source_type,folder_name,active,backfill,backfill_complete,last_message_id,created_at,updated_at,cloud_id) VALUES(?,?,?,?,?,?,?,?,?,?,0,1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET cloud_id=excluded.cloud_id,link=excluded.link,chat_title=excluded.chat_title,topic_title=excluded.topic_title,folder_name=excluded.folder_name,active=excluded.active,last_message_id=MAX(sources.last_message_id,excluded.last_message_id),updated_at=excluded.updated_at").run(
      sourceId,row.source_link,String(row.peer_id),String(row.peer_ref||row.peer_id),String(row.topic_id||""),
      row.chat_title,row.topic_title||"",row.source_type,row.source_folder_name,row.source_active===false?0:1,
      Number(row.telegram_message_id),row.source_created_at||now,now,row.source_cloud_id
    );
    this.db.prepare("INSERT INTO posts(id,source_id,post_key,first_message_id,title,folder_path,created_at,cloud_id) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,folder_path=excluded.folder_path,cloud_id=excluded.cloud_id").run(
      postId,sourceId,row.post_key,Number(row.first_message_id),row.post_title,row.post_folder_path||"",row.post_created_at||now,row.post_cloud_id
    );

    const duplicateState = canonicalLocalId ? "same_asset" : (row.duplicate_state||"none");
    this.db.prepare("INSERT INTO media(id,source_id,post_id,message_id,file_path,mime_type,status,sha256,file_size,attempts,updated_at,cloud_status,cloud_asset_id,cloud_occurrence_id,cloud_duplicate_state,cloud_curation_status,file_name,studio,franchise,character_name,classification_status,curated_folder,duplicate_state,duplicate_of,source_mime_type,source_sha256,source_size,conversion_version) VALUES(?,?,?,?,?,?,'downloaded',?,?,0,?,'synced',?,?,'none','synced',?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET file_path=excluded.file_path,status='downloaded',mime_type=excluded.mime_type,sha256=excluded.sha256,file_size=excluded.file_size,cloud_status='synced',cloud_asset_id=excluded.cloud_asset_id,cloud_occurrence_id=excluded.cloud_occurrence_id,cloud_curation_status='synced',file_name=excluded.file_name,studio=excluded.studio,franchise=excluded.franchise,character_name=excluded.character_name,classification_status=excluded.classification_status,curated_folder=excluded.curated_folder,duplicate_state=excluded.duplicate_state,duplicate_of=excluded.duplicate_of,source_mime_type=excluded.source_mime_type,source_sha256=excluded.source_sha256,source_size=excluded.source_size,conversion_version=excluded.conversion_version,updated_at=excluded.updated_at").run(
      mediaId,sourceId,postId,Number(row.telegram_message_id),filePath,row.mime_type,
      row.asset_sha256,Number(row.original_size),now,row.asset_cloud_id,row.occurrence_id,
      path.basename(filePath),row.studio,row.franchise,row.character_name,row.classification_status,
      row.curated_folder,duplicateState,canonicalLocalId,sourceMime,row.source_sha256||null,
      Number.isSafeInteger(sourceSize) ? sourceSize : null,row.conversion_version||"webp-v1"
    );
    return this.db.prepare("SELECT * FROM media WHERE id=?").get(mediaId);
  }

  updateLastMessage(sourceId, messageId, backfillComplete = false) {
    this.db.prepare(`
      UPDATE sources SET
        last_message_id=MAX(last_message_id, ?),
        backfill_complete=CASE WHEN ?=1 THEN 1 ELSE backfill_complete END,
        updated_at=?
      WHERE id=?
    `).run(Number(messageId) || 0, backfillComplete ? 1 : 0, new Date().toISOString(), sourceId);
  }

  setBackfillComplete(sourceId, complete) {
    this.db.prepare("UPDATE sources SET backfill_complete=?,updated_at=? WHERE id=?")
      .run(complete ? 1 : 0, new Date().toISOString(), sourceId);
  }

  recentLogs(limit = 80) {
    return this.db.prepare(
      "SELECT id,created_at,level,message FROM logs ORDER BY id DESC LIMIT ?"
    ).all(limit).reverse();
  }

  log(level, message) {
    this.db.prepare(
      "INSERT INTO logs(created_at,level,message) VALUES(?,?,?)"
    ).run(new Date().toISOString(), level, String(message).slice(0, 700));
    this.db.prepare(
      "DELETE FROM logs WHERE id NOT IN (SELECT id FROM logs ORDER BY id DESC LIMIT 1000)"
    ).run();
  }

  summary() {
    const rows = this.db.prepare(
      "SELECT status,COUNT(*) AS count FROM media GROUP BY status"
    ).all();
    const counts = Object.fromEntries(rows.map(row => [row.status, Number(row.count)]));
    const webp = this.db.prepare("SELECT SUM(CASE WHEN lower(file_path) LIKE '%.webp' AND mime_type='image/webp' AND conversion_version IS NOT NULL THEN 1 ELSE 0 END) AS converted, SUM(CASE WHEN lower(file_path) NOT LIKE '%.webp' OR mime_type<>'image/webp' OR conversion_version IS NULL THEN 1 ELSE 0 END) AS pending FROM media WHERE status='downloaded'").get();
    return {
      sources: this.db.prepare("SELECT COUNT(*) AS count FROM sources WHERE active=1").get().count,
      downloaded: counts.downloaded ?? 0,
      webp: { converted: Number(webp.converted || 0), pending: Number(webp.pending || 0) },
      downloading: counts.downloading ?? 0,
      pending: (counts.pending ?? 0) + (counts.failed ?? 0),
      failed: counts.failed ?? 0,
      total: Object.values(counts).reduce((sum, value) => sum + value, 0),
      cloud: this.cloudSummary()
    };
  }
}
