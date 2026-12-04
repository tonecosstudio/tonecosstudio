import test from "node:test";
import assert from "node:assert/strict";
import { CloudSync } from "../host/cloud.js";

test("reiniciar o host pausa workers sem desativar o backup e a restauraÃ§Ã£o persistidos", async () => {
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

test("identidade de mÃ¡quina chama somente a Edge Function TONART, sem Supabase Auth pessoal", async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), headers: new Headers(init.headers || {}), body: init.body });
    return new Response(JSON.stringify({
      ok: true,
      dashboard: { assets: 1, stored_assets: 0, occurrences: 1, stored_bytes: 0 }
    }), { status: 200, headers: { "content-type": "application/json" } });
  };

  const settings = new Map([
    ["cloudSyncEnabled", "0"],
    ["cloudRestoreEnabled", "0"]
  ]);
  const store = {
    getSetting(key, fallback = "") { return settings.has(key) ? settings.get(key) : fallback; },
    setSetting(key, value) { settings.set(key, String(value)); },
    cloudSummary() { return { synced: 0, pending: 0, syncing: 0, failed: 0, quota_paused: 0, queued: 0 }; }
  };
  const token = "M".repeat(43);
  const cloud = new CloudSync({
    store,
    readSecrets: async () => ({ collectorMachineToken: token }),
    writeSecrets: async () => {},
    emitLog: () => {}
  });

  const result = await cloud.resumeSavedSession();

  assert.equal(result.connected, true);
  assert.equal(result.identity, "OrdaX MCP / TONART");
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/functions\/v1\/tonart-collector-agent$/);
  assert.equal(calls[0].headers.get("x-tonart-collector-token"), token);
  assert.equal(calls[0].headers.get("authorization"), null);
  assert.equal(JSON.parse(calls[0].body).action, "dashboard");
  assert.equal(calls.some(call => call.url.includes("/auth/v1/token")), false);
});

test("biblioteca permanece bloqueada quando a identidade de mÃ¡quina nÃ£o foi provisionada", async t => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error("Fetch nÃ£o deveria ser chamado sem identidade.");
  };

  const settings = new Map([["cloudSyncEnabled", "0"], ["cloudRestoreEnabled", "0"]]);
  const store = {
    getSetting(key, fallback = "") { return settings.has(key) ? settings.get(key) : fallback; },
    setSetting(key, value) { settings.set(key, String(value)); },
    cloudSummary() { return { queued: 0 }; }
  };
  const cloud = new CloudSync({
    store,
    readSecrets: async () => ({}),
    writeSecrets: async () => {},
    emitLog: () => {}
  });

  const result = await cloud.resumeSavedSession();

  assert.equal(result.connected, false);
  assert.match(result.last_error, /provisionada/);
  assert.equal(called, false);
});
