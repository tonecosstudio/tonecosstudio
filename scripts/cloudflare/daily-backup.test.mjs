import assert from "node:assert/strict";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { handleDailyBackup, isExpired } from "../../cloudflare/daily-backup.mjs";

const TOKEN = "0f8fad5b-d9cb-469f-a165-70867728950e";
const NOW = Date.parse("2027-02-15T06:40:00Z");

function setup(content = { generated_at: "x", tables: { quotes: [{ id: 1, notes: "ação" }] } }) {
  const files = new Map([["tonart/2027-01-01.json.gz", 1], ["tonart/2027-01-05.json.gz", 1], ["tonart/2027-02-10.json.gz", 1]]);
  const calls = [];
  globalThis.fetch = async (url, { body }) => {
    const name = url.split("/").pop();
    calls.push([name, JSON.parse(body)]);
    if (JSON.parse(body).p_token !== TOKEN) return Response.json({ message: "BACKUP_TOKEN_INVALID" }, { status: 403 });
    return name === "take_daily_backup" ? Response.json(content) : new Response(null, { status: 204 });
  };
  const env = {
    BACKUPS: {
      put: async (key, value) => void files.set(key, value),
      list: async () => ({ objects: [...files.keys()].map((key) => ({ key })) }),
      delete: async (keys) => keys.forEach((key) => files.delete(key)),
    },
  };
  const send = (body, method = "POST") =>
    handleDailyBackup(new Request("https://tonartstudio.com.br/copia-diaria", { method, body }), env, NOW);
  return { files, calls, env, send };
}

test("guarda a cópia, limpa as antigas e confirma", async () => {
  const { files, calls, send } = setup();
  const response = await send(JSON.stringify({ token: TOKEN }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  const saved = files.get("tonart/2027-02-15.json.gz");
  assert.equal(JSON.parse(gunzipSync(Buffer.from(saved))).tables.quotes[0].notes, "ação");
  assert.deepEqual([...files.keys()].sort(), ["tonart/2027-01-01.json.gz", "tonart/2027-02-10.json.gz", "tonart/2027-02-15.json.gz"]);
  assert.deepEqual(calls.map(([name]) => name), ["take_daily_backup", "finish_daily_backup"]);
});

test("sem código válido não guarda nem devolve nada", async () => {
  const { files, calls, send } = setup();
  assert.equal((await send(undefined, "GET")).status, 405);
  assert.equal((await send("lixo")).status, 400);
  assert.equal((await send(JSON.stringify({ token: "x" }))).status, 400);
  assert.equal(calls.length, 0);
  const refused = await send(JSON.stringify({ token: TOKEN.replace("0f", "1f") }));
  assert.equal(refused.status, 403);
  assert.deepEqual(await refused.json(), { ok: false });
  assert.equal(files.size, 3);
});

test("cópia sem os pedidos não conta como guardada", async () => {
  const { files, calls, send } = setup({ tables: {} });
  assert.equal((await send(JSON.stringify({ token: TOKEN }))).status, 502);
  assert.equal(files.size, 3);
  assert.equal(calls.length, 1);
});

test("o primeiro dia de cada mês fica para sempre", () => {
  assert.equal(isExpired("tonart/2026-03-01.json.gz", NOW), false);
  assert.equal(isExpired("tonart/2026-03-02.json.gz", NOW), true);
  assert.equal(isExpired("tonart/outro.txt", NOW), false);
});
