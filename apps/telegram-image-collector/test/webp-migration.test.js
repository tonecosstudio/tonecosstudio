import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { Store } from "../host/store.js";
import { migrateDownloadedMediaToWebp } from "../host/webp-migration.js";
import { hashFile, validateWebp } from "../host/webp.js";

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tg-collector-webp-migration-"));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }); } catch (error) { if (!["EPERM","EBUSY","EACCES"].includes(error.code)) throw error; } });
  return dir;
}

function addSourceAndMedia(store, dir, label, messageId, postTitle) {
  const source = store.addSource({
    link: "https://t.me/example", peerId: "-100100", peerRef: "example",
    topicId: "", chatTitle: "Grupo", topicTitle: "", sourceType: "chat",
    folderName: "Grupo", backfill: true
  });
  const folder = path.join(dir, label);
  const post = store.savePost(source, { postKey: "message:" + messageId, firstMessageId: messageId, title: postTitle }, folder);
  const file = path.join(folder, String(messageId).padStart(9, "0") + ".jpg");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return { source, post, file };
}

test("migra imagens antigas, apaga origem somente após confirmar WebP e registra origem", async t => {
  const dir = fixture(t);
  const store = new Store(path.join(dir, "state"));
  t.after(() => store.close());
  const { source, post, file } = addSourceAndMedia(store, dir, "Grupo/Post", 1, "Post");
  await sharp({ create: { width: 90, height: 60, channels: 3, background: "#c45a33" } }).jpeg().toFile(file);

  const media = store.saveMediaPending(source, post, { messageId: 1, mime: "image/jpeg" }, file);
  store.markDownloading(media.id);
  const oldDigest = await hashFile(file);
  store.markDownloaded(media.id, oldDigest.sha256, oldDigest.size);

  const result = await migrateDownloadedMediaToWebp(store);
  const updated = store.getMediaForCuration(media.id);
  const newDigest = await hashFile(updated.file_path);

  assert.equal(result.ok, true, JSON.stringify({result,audit:store.recentAuditEvents(10),row:updated}));
  assert.equal(result.converted, 1);
  assert.equal(path.extname(updated.file_path), ".webp");
  assert.equal(updated.mime_type, "image/webp");
  assert.equal(updated.source_mime_type, "image/jpeg");
  assert.equal(updated.source_sha256, oldDigest.sha256);
  assert.equal(updated.sha256, newDigest.sha256);
  assert.equal(fs.existsSync(file), false);
  assert.equal((await validateWebp(updated.file_path)).metadata.format, "webp");
});

test("imagens com o mesmo resultado WebP compartilham um único arquivo", async t => {
  const dir = fixture(t);
  const store = new Store(path.join(dir, "state"));
  t.after(() => store.close());
  const a = addSourceAndMedia(store, dir, "A", 1, "A");
  const b = addSourceAndMedia(store, dir, "B", 2, "B");
  for (const item of [a, b]) {
    await sharp({ create: { width: 32, height: 32, channels: 3, background: "#145a8d" } }).jpeg().toFile(item.file);
  }
  const mediaA = store.saveMediaPending(a.source, a.post, { messageId: 1, mime: "image/jpeg" }, a.file);
  const mediaB = store.saveMediaPending(b.source, b.post, { messageId: 2, mime: "image/jpeg" }, b.file);
  for (const [media, file] of [[mediaA, a.file], [mediaB, b.file]]) {
    store.markDownloading(media.id);
    const digest = await hashFile(file);
    store.markDownloaded(media.id, digest.sha256, digest.size);
  }

  const result = await migrateDownloadedMediaToWebp(store);
  const rows = [store.getMediaForCuration(mediaA.id), store.getMediaForCuration(mediaB.id)];
  assert.equal(result.converted, 2);
  assert.equal(result.deduplicated, 1);
  assert.equal(rows[0].file_path, rows[1].file_path);
  assert.equal(fs.existsSync(a.file), false);
  assert.equal(fs.existsSync(b.file), false);
  assert.equal(fs.existsSync(rows[0].file_path), true);
  assert.equal(store.listMediaBySha(rows[0].sha256).length, 2);
});