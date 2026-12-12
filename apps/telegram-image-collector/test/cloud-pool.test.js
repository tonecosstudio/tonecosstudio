import test from "node:test";
import assert from "node:assert/strict";
import { CloudSync } from "../host/cloud.js";

test("cloud drain runs five uploads and five curations as independent bounded pools", async () => {
  const settings = new Map([["cloudSyncEnabled", "1"], ["cloudSyncConcurrency", "5"], ["cloudCurationConcurrency", "5"]]);
  let mediaClaimed = false;
  let curationClaimed = false;
  const store = {
    getSetting(key, fallback = "") { return settings.has(key) ? settings.get(key) : fallback; },
    setSetting(key, value) { settings.set(key, String(value)); },
    claimCloudMedia(limit) { assert.equal(limit, 5); if (mediaClaimed) return []; mediaClaimed = true; return Array.from({ length: 5 }, (_, i) => ({ id: "m" + i, message_id: i + 1 })); },
    claimCloudCurations(limit) { assert.equal(limit, 5); if (curationClaimed) return []; curationClaimed = true; return Array.from({ length: 5 }, (_, i) => ({ id: "c" + i })); },
    markCloudCurated() {},
    markCloudCurationFailed() {},
    markCloudFailed() {}
  };
  const cloud = new CloudSync({ store, readSecrets: async () => ({}), writeSecrets: async () => {}, emitLog: () => {}, getDownloadRoot: () => "" });
  cloud.syncEnabled = true;
  cloud.refreshDashboard = async () => {};
  let mediaActive = 0, mediaMax = 0, curationActive = 0, curationMax = 0, completed = 0;
  cloud.syncOne = async () => {
    mediaActive++; mediaMax = Math.max(mediaMax, mediaActive);
    await new Promise(resolve => setTimeout(resolve, 15));
    mediaActive--; completed++;
    if (completed === 10) cloud.syncEnabled = false;
  };
  cloud.syncCuration = async () => {
    curationActive++; curationMax = Math.max(curationMax, curationActive);
    await new Promise(resolve => setTimeout(resolve, 15));
    curationActive--; completed++;
    if (completed === 10) cloud.syncEnabled = false;
  };
  await cloud.drain();
  assert.equal(mediaMax, 5);
  assert.equal(curationMax, 5);
  assert.equal(completed, 10);
  assert.equal(cloud.syncRunning, false);
});