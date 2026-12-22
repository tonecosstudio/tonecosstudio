import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { generateCatalogSitemap } from "./generate-catalog-sitemap.mjs";

const env = {
  VITE_SUPABASE_URL: "https://example.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "publishable-test-key",
};

function pageResponse(rows, total) {
  return new Response(JSON.stringify(rows), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "content-range": `0-${Math.max(rows.length - 1, 0)}/${total}`,
    },
  });
}

// Stub PostgREST: models only exist behind the sitemap slugs RPC (the
// direct table read is revoked); categories still come from the table;
// collections come from the public collections table (RLS public read).
function stubFetcher({
  modelRows,
  modelTotal,
  requested,
  collectionRows = [{ slug: "akatsuki" }],
  collectionTotal = 1,
}) {
  return async (url) => {
    const parsed = new URL(url);
    requested.push(parsed.pathname + parsed.search);
    if (parsed.pathname.endsWith("/rest/v1/rpc/public_catalog_sitemap_slugs")) {
      const offset = Number(parsed.searchParams.get("offset") || "0");
      return pageResponse(offset === 0 ? modelRows : [], modelTotal);
    }
    if (parsed.pathname.endsWith("/rest/v1/public_catalog_categories")) {
      return pageResponse([{ slug: "animes" }], 1);
    }
    if (parsed.pathname.endsWith("/rest/v1/collections")) {
      return pageResponse(collectionRows, collectionTotal);
    }
    return new Response("unexpected resource", { status: 404 });
  };
}

async function withDist(fn) {
  const dir = await mkdtemp(path.join(tmpdir(), "tonart-sitemap-test-"));
  try {
    return await fn(pathToFileURL(dir + "/"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("model slugs are read through the sitemap RPC, never the table", async () => {
  const requested = [];
  const fetcher = stubFetcher({
    modelRows: [{ slug: "modelo-a" }, { slug: "modelo-b" }],
    modelTotal: 2,
    requested,
  });
  await withDist(async (dist) => {
    const result = await generateCatalogSitemap({
      origin: "https://tonartstudio.com.br",
      env,
      dist,
      staticSitemap: "<urlset/>",
      fetcher,
      now: new Date("2026-12-16T00:00:00Z"),
    });
    assert.equal(result.modelCount, 2);
    assert.equal(result.categoryCount, 1);
    assert.equal(result.collectionCount, 1);
    const modelos = await readFile(new URL("sitemap-modelos-0001.xml", dist), "utf8");
    assert.match(modelos, /https:\/\/tonartstudio\.com\.br\/modelos\/modelo-a/);
    assert.match(modelos, /https:\/\/tonartstudio\.com\.br\/modelos\/modelo-b/);
    const colecoes = await readFile(new URL("sitemap-colecoes.xml", dist), "utf8");
    assert.match(colecoes, /https:\/\/tonartstudio\.com\.br\/colecoes\/akatsuki/);
    const index = await readFile(new URL("sitemap.xml", dist), "utf8");
    assert.match(index, /sitemap-colecoes\.xml/);
  });
  assert.ok(
    requested.some((u) => u.includes("/rest/v1/rpc/public_catalog_sitemap_slugs")),
    "expected a read of the sitemap slugs RPC",
  );
  assert.ok(
    requested.every((u) => !u.includes("/rest/v1/public_catalog_models")),
    "the models table must never be read directly",
  );
  assert.ok(
    requested.some((u) => u.includes("/rest/v1/public_catalog_categories")),
    "categories still come from the categories table",
  );
  const collectionsRead = requested.find((u) => u.includes("/rest/v1/collections"));
  assert.ok(collectionsRead, "collections come from the public collections table");
  assert.ok(
    collectionsRead.includes("is_active=eq.true") &&
      collectionsRead.includes("status=eq.active"),
    "the collections read repeats the public-read predicate (is_active AND status = active)",
  );
});

test("zero active collections generates the sitemap without the collections child", async () => {
  const requested = [];
  const fetcher = stubFetcher({
    modelRows: [{ slug: "modelo-a" }],
    modelTotal: 1,
    requested,
    collectionRows: [],
    collectionTotal: 0,
  });
  await withDist(async (dist) => {
    const result = await generateCatalogSitemap({
      origin: "https://tonartstudio.com.br",
      env,
      dist,
      staticSitemap: "<urlset/>",
      fetcher,
      now: new Date("2026-12-21T00:00:00Z"),
    });
    assert.equal(result.modelCount, 1);
    assert.equal(result.categoryCount, 1);
    assert.equal(result.collectionCount, 0);
    assert.ok(!result.files.includes("sitemap-colecoes.xml"));
    await assert.rejects(readFile(new URL("sitemap-colecoes.xml", dist), "utf8"));
    const index = await readFile(new URL("sitemap.xml", dist), "utf8");
    assert.doesNotMatch(index, /sitemap-colecoes\.xml/);
    assert.match(index, /sitemap-modelos-0001\.xml/);
    const modelos = await readFile(new URL("sitemap-modelos-0001.xml", dist), "utf8");
    assert.match(modelos, /https:\/\/tonartstudio\.com\.br\/modelos\/modelo-a/);
  });
});

test("a short read against the reported count fails closed", async () => {
  const requested = [];
  const fetcher = stubFetcher({
    modelRows: [{ slug: "modelo-a" }],
    modelTotal: 2,
    requested,
  });
  await withDist(async (dist) => {
    await assert.rejects(
      () =>
        generateCatalogSitemap({
          origin: "https://tonartstudio.com.br",
          env,
          dist,
          staticSitemap: "<urlset/>",
          fetcher,
          now: new Date("2026-12-16T00:00:00Z"),
        }),
      /stopped at 1 of 2 rows/,
    );
  });
});
