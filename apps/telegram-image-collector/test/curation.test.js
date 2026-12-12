import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { Store } from "../host/store.js";
import { applyLocalCuration, cloudDuplicateReference, renameWithRetry } from "../host/curation.js";

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tg-collector-curation-"));
  const store = new Store(dir);
  t.after(() => {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return { dir, store };
}

test("Curadoria organiza a árvore existente e remove somente cópia com SHA-256 idêntico", async t => {
  const { dir, store } = fixture(t);
  const root = path.join(dir, "Telegram Posts");
  const firstPath = path.join(root, "Grupo", "Post A", "01.jpg");
  const secondPath = path.join(root, "Grupo", "Post B", "02.jpg");
  fs.mkdirSync(path.dirname(firstPath), { recursive: true });
  fs.mkdirSync(path.dirname(secondPath), { recursive: true });

  const bytes = Buffer.from("mesmos bytes de uma imagem de teste");
  fs.writeFileSync(firstPath, bytes);
  fs.writeFileSync(secondPath, bytes);
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  const source = store.addSource({
    link: "https://t.me/example",
    peerId: "-10042",
    peerRef: "example",
    topicId: "",
    chatTitle: "Grupo",
    topicTitle: "",
    sourceType: "chat",
    folderName: "Grupo",
    backfill: true
  });

  const postA = store.savePost(source, {
    postKey: "message:1",
    firstMessageId: 1,
    title: "Post A"
  }, path.dirname(firstPath));
  const postB = store.savePost(source, {
    postKey: "message:2",
    firstMessageId: 2,
    title: "Post B"
  }, path.dirname(secondPath));

  const mediaA = store.saveMediaPending(source, postA, { messageId: 1, mime: "image/jpeg" }, firstPath);
  const mediaB = store.saveMediaPending(source, postB, { messageId: 2, mime: "image/jpeg" }, secondPath);

  store.markDownloading(mediaA.id);
  store.markDownloaded(mediaA.id, sha256, bytes.length);
  store.markDownloading(mediaB.id);
  store.markDownloaded(mediaB.id, sha256, bytes.length);

  store.markCloudSynced(mediaA.id, "asset-a", "occurrence-a");
  store.markCloudSynced(mediaB.id, "asset-a", "occurrence-b");

  const result = await applyLocalCuration({
    store,
    downloadRoot: root,
    localId: mediaB.id,
    fields: {
      fileName: "Goku",
      studio: "Studio A",
      franchise: "Dragon Ball",
      characterName: "Goku",
      classificationStatus: "classified"
    }
  });

  const first = store.getMediaForCuration(mediaA.id);
  const second = store.getMediaForCuration(mediaB.id);
  const expectedDirectory = path.join(root, "Studio A", "Dragon Ball", "Goku");

  assert.equal(result.exact_duplicate_files_removed, 1);
  assert.equal(result.linked_occurrences, 2);
  assert.equal(fs.existsSync(result.file_path), true);
  assert.equal(path.dirname(result.file_path), expectedDirectory);
  assert.equal(first.file_path, second.file_path);
  assert.equal(first.file_path, result.file_path);
  assert.equal(first.duplicate_state, "none");
  assert.equal(second.duplicate_state, "same_asset");
  assert.equal(second.duplicate_of, mediaA.id);
  assert.equal(second.cloud_curation_status, "pending");

  const files = [];
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) files.push(entry.name);
  }
  assert.equal(files.length, 1);

  const audit = store.recentAuditEvents(20);
  assert.ok(audit.some(event => event.action === "curated_and_organized"));
  assert.ok(audit.some(event => event.action === "duplicate_linked_to_canonical_asset"));
  assert.ok(audit.some(event => event.action === "exact_duplicate_file_removed"));
});

test("Curadoria sanitiza ':' em segmentos lógicos do Telegram", async t => {
  const { dir, store } = fixture(t);
  const root = path.join(dir, "Telegram Posts");
  const originalPath = path.join(root, "Inbox", "Boraks [9001].webp");
  fs.mkdirSync(path.dirname(originalPath), { recursive: true });
  const bytes = Buffer.from("verified test image bytes");
  fs.writeFileSync(originalPath, bytes);
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  const source = store.addSource({
    link: "https://t.me/example",
    peerId: "-10042",
    peerRef: "example",
    topicId: "",
    chatTitle: "Grupo",
    topicTitle: "Clay Cyanide Miniatures",
    sourceType: "topic",
    folderName: "Clay Cyanide Miniatures",
    backfill: true
  });
  const post = store.savePost(source, {
    postKey: "message:9001",
    firstMessageId: 9001,
    title: "Boraks - Clay Cyanide Tribes: Gator Tribe"
  }, path.dirname(originalPath));
  const media = store.saveMediaPending(source, post, { messageId: 9001, mime: "image/webp" }, originalPath);
  store.markDownloading(media.id);
  store.markDownloaded(media.id, sha256, bytes.length);
  store.markCloudSynced(media.id, "asset-9001", "occurrence-9001");

  const result = await applyLocalCuration({
    store,
    downloadRoot: root,
    localId: media.id,
    fields: {
      fileName: "Boraks [9001].webp",
      studio: "Studio",
      franchise: "Clay Cyanide Tribes: Gator Tribe",
      characterName: "Boraks",
      classificationStatus: "classified",
      curatedFolder: "Studio/Clay Cyanide Tribes: Gator Tribe/Boraks"
    }
  });

  assert.equal(path.dirname(result.file_path), path.join(root, "Studio", "Clay Cyanide Tribes Gator Tribe", "Boraks"));
  assert.equal(fs.existsSync(result.file_path), true);
});

test("Restauração importa fontes, postagens e ocorrências de forma idempotente", t => {
  const { dir, store } = fixture(t);
  const filePath = path.join(dir, "Studio", "Franchise", "Hero.jpg");
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const bytes = Buffer.from("restored image bytes");
  fs.writeFileSync(filePath, bytes);
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  const row = {
    occurrence_id: "00000000-0000-4000-8000-000000000101",
    occurrence_local_id: "00000000-0000-4000-8000-000000000201",
    occurrence_created_at: new Date().toISOString(),
    telegram_message_id: 101,
    file_name: "Hero.jpg",
    mime_type: "image/webp",
    source_mime_type: "image/jpeg",
    source_sha256: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    source_size: 2048,
    conversion_version: "webp-v1",
    classification_status: "classified",
    studio: "Studio",
    franchise: "Franchise",
    character_name: "Hero",
    curated_folder: "Studio/Franchise/Hero",
    duplicate_state: "none",
    source_cloud_id: "00000000-0000-4000-8000-000000000301",
    source_local_id: "00000000-0000-4000-8000-000000000401",
    source_link: "https://t.me/example",
    peer_id: "-10042",
    peer_ref: "example",
    topic_id: "",
    chat_title: "Group",
    topic_title: "",
    source_type: "chat",
    source_folder_name: "Group",
    source_active: true,
    source_created_at: new Date().toISOString(),
    post_cloud_id: "00000000-0000-4000-8000-000000000501",
    post_local_id: "00000000-0000-4000-8000-000000000601",
    post_key: "message:101",
    first_message_id: 101,
    post_title: "Hero",
    post_folder_path: "Group/Hero",
    post_created_at: new Date().toISOString(),
    asset_cloud_id: "00000000-0000-4000-8000-000000000701",
    asset_sha256: sha256,
    storage_path: "originals/aa/asset.jpg",
    original_mime: "image/jpeg",
    original_size: bytes.length,
    original_name: "Hero.jpg",
    storage_status: "stored"
  };

  const first = store.restoreOccurrence(row, filePath);
  const second = store.restoreOccurrence(row, filePath);
  assert.equal(first.id, row.occurrence_local_id);
  assert.equal(second.id, row.occurrence_local_id);
  assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM sources").get().count, 1);
  assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM posts").get().count, 1);
  assert.equal(store.db.prepare("SELECT COUNT(*) AS count FROM media").get().count, 1);
  assert.equal(second.cloud_status, "synced");
  assert.equal(second.cloud_occurrence_id, row.occurrence_id);
  assert.equal(second.classification_status, "classified");
  assert.equal(second.file_path, filePath);
  assert.equal(second.mime_type, "image/webp");
  assert.equal(second.source_mime_type, "image/jpeg");
  assert.equal(second.source_sha256, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  assert.equal(second.source_size, 2048);
  assert.equal(second.conversion_version, "webp-v1");
  assert.equal(store.getSource(row.source_local_id).peer_ref, "example");
});

test("falhas da curadoria remota recebem intervalo de retry e podem ser retomadas", t => {
  const { dir, store } = fixture(t);
  const source = store.addSource({
    link: "https://t.me/example",
    peerId: "-10042",
    peerRef: "example",
    topicId: "",
    chatTitle: "Grupo",
    topicTitle: "",
    sourceType: "chat",
    folderName: "Grupo",
    backfill: true
  });
  const post = store.savePost(source, {
    postKey: "message:77",
    firstMessageId: 77,
    title: "Post"
  }, path.join(dir, "Grupo", "Post"));
  const media = store.saveMediaPending(source, post, { messageId: 77, mime: "image/jpeg" }, path.join(dir, "77.jpg"));
  store.markCloudSynced(media.id, "asset-77", "occurrence-77");
  store.saveLocalCuration(media.id, {
    fileName: "77.jpg",
    studio: "Studio",
    franchise: "Franchise",
    characterName: "Hero",
    classificationStatus: "classified",
    curatedFolder: "Studio/Franchise/Hero",
    duplicateState: "none",
    note: "retry"
  });
  store.markCloudCurationFailed(media.id, "temporary network outage");

  assert.equal(store.pendingCloudCurations(1).length, 0);
  assert.equal(store.getMediaForCuration(media.id).cloud_curation_status, "failed");

  store.resumeCloudQueue();
  const resumed = store.pendingCloudCurations(1);
  assert.equal(resumed.length, 1);
  assert.equal(resumed[0].id, media.id);
  assert.equal(resumed[0].cloud_occurrence_id, "occurrence-77");
});

test("Windows transient rename locks are retried, without hiding permanent errors", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tg-collector-rename-retry-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const source = path.join(dir, "source.webp");
  const target = path.join(dir, "target.webp");
  fs.writeFileSync(source, "verified bytes");
  let calls = 0;
  await renameWithRetry(source, target, { attempts: 5, baseDelayMs: 1, sleep: async () => {}, rename: (from, to) => {
    calls += 1;
    if (calls < 3) { const error = new Error("file temporarily locked"); error.code = "EBUSY"; throw error; }
    fs.renameSync(from, to);
  }});
  assert.equal(calls, 3);
  assert.equal(fs.readFileSync(target, "utf8"), "verified bytes");
  let permanentCalls = 0;
  await assert.rejects(renameWithRetry(source, target, { attempts: 5, sleep: async () => {}, rename: () => { permanentCalls += 1; const error = new Error("invalid"); error.code = "EINVAL"; throw error; }}), { code: "EINVAL" });
  assert.equal(permanentCalls, 1);
});

test("Cloud duplicate reference is only sent for same_asset occurrences", () => {
  assert.equal(cloudDuplicateReference("none", "self-occurrence", null), null);
  assert.equal(cloudDuplicateReference("none", "self-occurrence", "provided-reference"), null);
  assert.equal(cloudDuplicateReference("same_asset", "canonical-occurrence", null), "canonical-occurrence");
  assert.equal(cloudDuplicateReference("same_asset", null, "provided-reference"), "provided-reference");
});
