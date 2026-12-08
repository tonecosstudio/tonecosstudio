import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CollectorAgentClient, tokenFromObject } from "../host/collector-agent.js";

const machineToken = "M".repeat(48);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("machine token lookup ignores user access tokens and finds collector identity", () => {
  assert.equal(
    tokenFromObject({
      supabaseSession: { access_token: "A".repeat(48) },
      tonartCollectorMachineToken: machineToken,
    }),
    machineToken,
  );
  assert.equal(tokenFromObject({ supabaseSession: { access_token: "A".repeat(48) } }), null);
});

test("agent dashboard uses the machine identity header", async () => {
  let request;
  const client = new CollectorAgentClient({
    supabaseUrl: "https://icmtmaakjucmuzxnofkd.supabase.co/",
    publishableKey: "sb_publishable_test",
    bucket: "tonart-collector-assets",
    readSecrets: async () => ({ tonartCollectorMachineToken: machineToken }),
    store: {},
    fetchImpl: async (url, init) => {
      request = { url, init };
      return jsonResponse({ ok: true, dashboard: { occurrences: 256, stored_assets: 251 } });
    },
  });

  const dashboard = await client.dashboard();
  assert.deepEqual(dashboard, { occurrences: 256, stored_assets: 251 });
  assert.equal(request.url, "https://icmtmaakjucmuzxnofkd.supabase.co/functions/v1/tonart-collector-agent");
  assert.equal(request.init.headers["x-tonart-collector-token"], machineToken);
  assert.equal(request.init.headers.authorization, undefined);
  assert.equal(JSON.parse(request.init.body).action, "dashboard");
});

test("slow machine actions get a 120s client timeout below Supabase Edge request ceiling", async () => {
  const originalTimeout = AbortSignal.timeout;
  const observed = [];
  AbortSignal.timeout = milliseconds => { observed.push(milliseconds); return originalTimeout(milliseconds); };
  const client = new CollectorAgentClient({
    supabaseUrl: "https://icmtmaakjucmuzxnofkd.supabase.co",
    publishableKey: "sb_publishable_test",
    bucket: "tonart-collector-assets",
    readSecrets: async () => ({ tonartCollectorMachineToken: machineToken }),
    store: {},
    fetchImpl: async () => jsonResponse({ ok: true }),
  });
  try {
    await client.request("dashboard");
    await client.request("complete");
    await client.request("curate");
    await client.request("taxonomy");
    await client.request("prepare");
  } finally {
    AbortSignal.timeout = originalTimeout;
  }
  assert.deepEqual(observed, [120000, 120000, 120000, 120000, 60000]);
});

test("machine sync prepares and commits a WebP occurrence without user login", async () => {
  const calls = [];
  const client = new CollectorAgentClient({
    supabaseUrl: "https://icmtmaakjucmuzxnofkd.supabase.co",
    publishableKey: "sb_publishable_test",
    bucket: "tonart-collector-assets",
    readSecrets: async () => ({ collectorMachineToken: machineToken }),
    store: {},
    fetchImpl: async (url, init) => {
      if (init.method === "PUT") {
        await new Promise((resolve, reject) => {
          init.body.on("data", () => {});
          init.body.on("end", resolve);
          init.body.on("error", reject);
        });
        calls.push({ upload: true, url, headers: init.headers });
        return new Response(null, { status: 200 });
      }
      const body = JSON.parse(init.body);
      calls.push(body);
      if (body.action === "prepare") {
        return jsonResponse({
          ok: true,
          prepared: {
            source_id: "source-cloud-id",
            post_id: "post-cloud-id",
            asset: {
              id: "asset-cloud-id",
              storage_path: "originals/aa/" + "a".repeat(64) + ".webp",
              storage_status: "queued",
              upload_token: "U".repeat(48),
            },
          },
        });
      }
      if (body.action === "curate") return jsonResponse({ ok: true, result: { occurrence_id: body.id } });
      if (body.action === "complete") {
        return jsonResponse({
          ok: true,
          completed: { occurrence_id: "occurrence-cloud-id", asset_id: "asset-cloud-id" },
        });
      }
      throw new Error("unexpected agent action");
    },
  });

  const row = {
    id: "local-occurrence",
    source_id: "local-source",
    peer_id: "peer-1",
    peer_ref: "peer-ref-1",
    topic_id: "topic-2",
    link: "https://t.me/example/123",
    chat_title: "TONART",
    topic_title: "Models",
    source_type: "topic",
    folder_name: "TONART / Models",
    post_id: "local-post",
    post_key: "post-key",
    first_message_id: 123,
    post_title: "Post 123",
    post_folder_path: "TONART/Models/Post 123",
    message_id: 123,
    source_mime_type: "image/jpeg",
    source_sha256: "b".repeat(64),
    source_size: 987,
    conversion_version: "webp-v1",
  };

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "tonart-agent-test-"));
  const filePath = path.join(tempDir, "123.webp");
  fs.writeFileSync(filePath, Buffer.alloc(456));
  let result;
  try {
    result = await client.syncOne(
      row,
      filePath,
      { sha256: "a".repeat(64), size: 456 },
      null,
    );
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  assert.deepEqual(result, {
    asset_id: "asset-cloud-id",
    occurrence_id: "occurrence-cloud-id",
    duplicate_state: "none",
  });
  assert.equal(calls.length, 4);
  assert.equal(calls[0].action, "prepare");
  assert.equal(calls[0].asset.mime_type, "image/webp");
  assert.equal(calls[1].upload, true);
  assert.ok(calls[1].url.includes("/storage/v1/object/upload/sign/tonart-collector-assets/"));
  assert.match(calls[1].url, /[?&]token=U{48}/);
  assert.equal(calls[1].headers.apikey, "sb_publishable_test");
  assert.equal(calls[1].headers.authorization, undefined);
  assert.equal(calls[1].headers["x-signature"], undefined);
  assert.equal(calls[2].action, "complete");
  assert.equal(calls[2].occurrence.source_sha256, "b".repeat(64));
  assert.equal(calls[2].occurrence.message_id, 123);
});

test("agent refuses requests when no machine identity is configured", async () => {
  const client = new CollectorAgentClient({
    supabaseUrl: "https://icmtmaakjucmuzxnofkd.supabase.co",
    publishableKey: "sb_publishable_test",
    bucket: "tonart-collector-assets",
    readSecrets: async () => ({}),
    store: {},
    fetchImpl: async () => { throw new Error("network should not be called"); },
  });

  await assert.rejects(client.request("dashboard"), error => {
    assert.equal(error.status, 401);
    assert.equal(error.code, "cloud_machine_auth_required");
    return true;
  });
});
test("agent taxonomy uses machine identity and sends filter parameters", async () => {
  let request;
  const client = new CollectorAgentClient({
    supabaseUrl: "https://icmtmaakjucmuzxnofkd.supabase.co",
    publishableKey: "sb_publishable_test",
    bucket: "tonart-collector-assets",
    readSecrets: async () => ({ tonartCollectorMachineToken: machineToken }),
    store: {},
    fetchImpl: async (url, init) => {
      request = { url, init };
      return jsonResponse({
        ok: true,
        taxonomy: { studios: [{ name: "Studio A", models: 3, records: 4, franchise_count: 1, franchises: [] }], total_models: 3, total_records: 4 },
      });
    },
  });

  const result = await client.taxonomy({ classificationStatus: "classified", search: "Gwen" });
  assert.equal(request.init.headers["x-tonart-collector-token"], machineToken);
  assert.equal(request.init.headers.authorization, undefined);
  assert.deepEqual(JSON.parse(request.init.body), {
    action: "taxonomy",
    classification_status: "classified",
    search: "Gwen",
  });
  assert.equal(result.taxonomy.total_records, 4);
});
