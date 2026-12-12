import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Store } from "../host/store.js";

test("cloud queue claims unique rows transactionally and respects zero capacity", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tg-cloud-claim-"));
  const store = new Store(dir);
  t.after(() => { store.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const source = store.addSource({
    link: "https://t.me/claim-test", peerId: "-99001", peerRef: "claim-test",
    topicId: null, chatTitle: "Claim Test", topicTitle: "",
    sourceType: "chat", folderName: "Claim Test", backfill: true
  });
  for (let i = 1; i <= 5; i++) {
    const post = store.savePost(source, { postKey: "message:" + i, firstMessageId: i, title: "Post " + i }, path.join(dir, "post-" + i));
    const media = store.saveMediaPending(source, post, { messageId: i, mime: "image/webp" }, path.join(dir, "image-" + i + ".webp"));
    store.markDownloading(media.id);
    store.markDownloaded(media.id, "sha" + i, 100, { filePath: path.join(dir, "image-" + i + ".webp"), mimeType: "image/webp", conversionVersion: "webp-v1" });
    store.db.prepare("UPDATE media SET cloud_status='pending',cloud_curation_status='pending',cloud_occurrence_id=? WHERE id=?").run("occ-" + i, media.id);
  }
  assert.deepEqual(store.claimCloudMedia(0), []);
  const first = store.claimCloudMedia(3);
  const second = store.claimCloudMedia(5);
  assert.equal(first.length, 3);
  assert.equal(second.length, 2);
  assert.equal(new Set([...first, ...second].map(row => row.id)).size, 5);
  assert.equal(store.claimCloudMedia(5).length, 0);
  store.db.prepare("UPDATE media SET cloud_status='synced'").run();
  const curations = store.claimCloudCurations(5);
  assert.equal(curations.length, 5);
  assert.equal(store.claimCloudCurations(5).length, 0);
  assert.deepEqual(store.claimCloudCurations(0), []);
  const attempts = store.db.prepare("SELECT SUM(cloud_attempts) AS total FROM media").get().total;
  assert.equal(Number(attempts), 5);
});