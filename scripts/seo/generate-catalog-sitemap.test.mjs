import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { fetchWithRetry, generateCatalogSitemap } from "./generate-catalog-sitemap.mjs";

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
// collections come from the public collections table (RLS public read);
// character groups come from the grouped RPC (POST, cursor pages), each
// model row standing as its own group's representative by default.
function stubFetcher({
  modelRows,
  modelTotal,
  requested,
  collectionRows = [{ slug: "akatsuki" }],
  collectionTotal = 1,
  groupedItems = null,
  groupedTotalGroups = null,
  groupedTotalModels = null,
}) {
  const items =
    groupedItems ??
    modelRows.map((row) => ({
      name: row.slug,
      franchise_slug: "franquia",
      representative: { slug: row.slug },
    }));
  return async (url, options) => {
    const parsed = new URL(url);
    requested.push(parsed.pathname + parsed.search);
    if (parsed.pathname.endsWith("/rest/v1/rpc/public_catalog_sitemap_slugs")) {
      const offset = Number(parsed.searchParams.get("offset") || "0");
      return pageResponse(offset === 0 ? modelRows : [], modelTotal);
    }
    if (parsed.pathname.endsWith("/rest/v1/rpc/public_catalog_grouped_page")) {
      assert.equal(options?.method, "POST");
      return new Response(
        JSON.stringify({
          items,
          nextCursor: null,
          totalGroups: groupedTotalGroups ?? items.length,
          totalModels: groupedTotalModels ?? modelTotal,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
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

test("character groups are swept through the grouped RPC into sitemap-personagens", async () => {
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
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(result.characterCount, 2);
    assert.ok(result.files.includes("sitemap-personagens-0001.xml"));
    const personagens = await readFile(
      new URL("sitemap-personagens-0001.xml", dist),
      "utf8",
    );
    assert.match(
      personagens,
      /https:\/\/tonartstudio\.com\.br\/modelos\/personagem\/modelo-a/,
    );
    assert.match(
      personagens,
      /https:\/\/tonartstudio\.com\.br\/modelos\/personagem\/modelo-b/,
    );
    const index = await readFile(new URL("sitemap.xml", dist), "utf8");
    assert.match(index, /sitemap-personagens-0001\.xml/);
  });
  assert.ok(
    requested.some((u) => u.includes("/rest/v1/rpc/public_catalog_grouped_page")),
    "expected a sweep of the grouped RPC",
  );
});

test("the grouped sweep follows cursors until the reported total is collected", async () => {
  const requested = [];
  const base = stubFetcher({
    modelRows: [{ slug: "modelo-a" }, { slug: "modelo-b" }, { slug: "modelo-c" }],
    modelTotal: 3,
    requested,
    groupedItems: [],
  });
  const pages = {
    "": {
      items: [
        { representative: { slug: "rep-a" } },
        { representative: { slug: "rep-b" } },
      ],
      nextCursor: "cursor-1",
      totalGroups: 3,
      totalModels: 3,
    },
    "cursor-1": {
      items: [{ representative: { slug: "rep-c" } }],
      nextCursor: null,
      totalGroups: 3,
      totalModels: 3,
    },
  };
  const fetcher = async (url, options) => {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith("/rest/v1/rpc/public_catalog_grouped_page")) {
      requested.push(parsed.pathname);
      const body = JSON.parse(options.body);
      assert.equal(body.p_limit, 60);
      const page = pages[body.p_cursor ?? ""];
      assert.ok(page, "unexpected cursor: " + body.p_cursor);
      return new Response(JSON.stringify(page), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return base(url, options);
  };
  await withDist(async (dist) => {
    const result = await generateCatalogSitemap({
      origin: "https://tonartstudio.com.br",
      env,
      dist,
      staticSitemap: "<urlset/>",
      fetcher,
      now: new Date("2026-12-22T00:00:00Z"),
    });
    assert.equal(result.characterCount, 3);
    const personagens = await readFile(
      new URL("sitemap-personagens-0001.xml", dist),
      "utf8",
    );
    for (const slug of ["rep-a", "rep-b", "rep-c"]) {
      assert.match(personagens, new RegExp("/modelos/personagem/" + slug));
    }
  });
});

test("a grouped total above the collected groups fails closed", async () => {
  const requested = [];
  const fetcher = stubFetcher({
    modelRows: [{ slug: "modelo-a" }, { slug: "modelo-b" }],
    modelTotal: 2,
    requested,
    groupedTotalGroups: 5,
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
          now: new Date("2026-12-22T00:00:00Z"),
        }),
      /collected 2 character groups but the grouped read reports 5/,
    );
  });
});

test("a grouped totalModels that disagrees with the models leg fails closed", async () => {
  const requested = [];
  const fetcher = stubFetcher({
    modelRows: [{ slug: "modelo-a" }, { slug: "modelo-b" }],
    modelTotal: 2,
    requested,
    groupedTotalModels: 3,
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
          now: new Date("2026-12-22T00:00:00Z"),
        }),
      /grouped read reports 3 published models but the models leg collected 2/,
    );
  });
});

test("a duplicate representative slug in the grouped read fails closed", async () => {
  const requested = [];
  const fetcher = stubFetcher({
    modelRows: [{ slug: "modelo-a" }, { slug: "modelo-b" }],
    modelTotal: 2,
    requested,
    groupedItems: [
      { representative: { slug: "rep-a" } },
      { representative: { slug: "rep-a" } },
    ],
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
          now: new Date("2026-12-22T00:00:00Z"),
        }),
      /duplicate representative slug rep-a/,
    );
  });
});

test("zero character groups fails closed", async () => {
  const requested = [];
  const fetcher = stubFetcher({
    modelRows: [{ slug: "modelo-a" }],
    modelTotal: 1,
    requested,
    groupedItems: [],
    groupedTotalGroups: 0,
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
          now: new Date("2026-12-22T00:00:00Z"),
        }),
      /returned no characters/,
    );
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

test("leitura que passa do tempo é repetida; recusa de verdade, não", async () => {
  let calls = 0;
  const slow = async () => new Response("", { status: (calls += 1) < 3 ? 500 : 200 });
  assert.equal((await fetchWithRetry(slow, "x", {}, [0, 0, 0])).status, 200);
  assert.equal(calls, 3);
  calls = 0;
  const denied = async () => new Response("", { status: ((calls += 1), 403) });
  assert.equal((await fetchWithRetry(denied, "x", {}, [0, 0])).status, 403);
  assert.equal(calls, 1);
  calls = 0;
  const down = async () => new Response("", { status: ((calls += 1), 503) });
  assert.equal((await fetchWithRetry(down, "x", {}, [0, 0])).status, 503);
  assert.equal(calls, 3);
});
