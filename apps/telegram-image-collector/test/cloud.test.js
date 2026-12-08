import test from "node:test";
import assert from "node:assert/strict";
import { CloudSync } from "../host/cloud.js";

test("reiniciar o host pausa workers sem desativar o backup e a restauração persistidos", async () => {
  const settings = new Map([
    ["cloudSyncEnabled", "1"],
    ["cloudRestoreEnabled", "1"],
    ["cloudRestoreProgress", JSON.stringify({ restored: 12, total: 100, complete: false })]
  ]);
  const store = {
    getSetting(key, fallback = "") { return settings.has(key) ? settings.get(key) : fallback; },
    setSetting(key, value) { settings.set(key, String(value)); }
  };
  const cloud = new CloudSync({
    store,
    readSecrets: async () => ({}),
    writeSecrets: async () => {},
    emitLog: () => {}
  });
  cloud.syncEnabled = true;
  cloud.restoreEnabled = true;

  await cloud.shutdownWorkers();

  assert.equal(cloud.stopRequested, true);
  assert.equal(cloud.restoreStopRequested, true);
  assert.equal(settings.get("cloudSyncEnabled"), "1");
  assert.equal(settings.get("cloudRestoreEnabled"), "1");
  assert.equal(cloud.restoreProgress.restored, 12);
});
