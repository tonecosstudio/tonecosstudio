/**
 * Catalog sitemap generation for the TONART public SEO release.
 *
 * Called ONLY by generate-public-index.mjs, and only in release mode:
 * the release gate (approved Vercel production + commercial face flags +
 * exact canonical origin) lives there and nowhere else. This module has
 * no standalone entry point on purpose.
 *
 * Source of the URLs is the same public catalog the site serves, read
 * over Supabase PostgREST with the publishable (anon) key — never a
 * service key. The public catalog was created by the 2026-12-13 cutover
 * migration (supabase/migrations/20261213090000_public_catalog_supabase_cutover.sql):
 *
 *   RPC public_catalog_sitemap_slugs  slug of every published model
 *   RPC public_catalog_grouped_page    one page of character groups
 *                                      (bridge key: normalized name +
 *                                      franchise), each with its
 *                                      representative model — the
 *                                      character sitemap leg reads the
 *                                      representative slugs
 *   public.public_catalog_categories  slug, position (table read)
 *   public.collections                slug (table read, public rows only)
 *
 * Collections are read from the site's own public surface, not from the
 * catalog tables: the `tonart_collections_public_read` RLS policy is the
 * visibility predicate (anon reads only `is_active AND status = 'active'`
 * rows — the same rows the public showcase in
 * src/services/collections/public-collections-service.ts renders), and
 * the read repeats both filters explicitly so the emitted URLs never
 * depend on the policy alone. Owner decision of 2026-12-17: /colecoes is
 * a public storefront section and is indexable (see the governing doc,
 * docs/CATALOGO-PUBLICO-ARQUITETURA-E-CARGA.md §7).
 *
 * Model slugs come from the RPC, not the table: since the 2026-12-16
 * hardening migration (20261216193000_public_catalog_preview_leak_hardening)
 * the direct read on public_catalog_models is revoked for anon and
 * authenticated, because the public policy exposed every column of the
 * Telegram preview rows. The RPC returns only the slugs of published
 * rows, with the preview exclusion (`telegram_preview is null`) enforced
 * at the source — the same visibility predicate the
 * public_catalog_page / public_catalog_model RPCs apply.
 *
 * Visibility predicate = the site's own. The catalog load only writes
 * publishable rows to these tables (the 1,019 invisible models — sealed
 * media or no media — are never written). No URL is emitted from any
 * other source: no internal tables, no sealed/quarantine list, no export
 * manifest. What is quarantined cannot leak, not even as a URL.
 *
 * Outputs, written into dist/ next to robots.txt:
 *
 *   sitemap.xml                index of the children below, with
 *                              <lastmod> = the generation date
 *   sitemap-static.xml         the 8 static routes (rendered by
 *                              generate-public-index.mjs, passed in
 *                              verbatim — its tested contract is static
 *                              and stays untouched)
 *   sitemap-categorias.xml     /universo/<category slug>, read from the
 *                              categories table in `position` order
 *                              (the count is data-driven, never
 *                              hardcoded)
 *   sitemap-colecoes.xml       /colecoes/<collection slug>, read from
 *                              the public collections surface in slug
 *                              order (data-driven count, never hardcoded);
 *                              omitted entirely when the public read
 *                              returns zero active collections (the
 *                              dormant state — see the exception below)
 *   sitemap-modelos-0001.xml   /modelos/<slug> in chunks of 20,000
 *   sitemap-modelos-0002.xml   (23,039 models at the 2026-12-21 launch
 *                              => 2 files; the count is data-driven)
 *   sitemap-personagens-0001.xml
 *                              /modelos/personagem/<representative
 *                              slug> in chunks of 20,000 (12,528
 *                              character groups at the 2026-12-21
 *                              launch => 1 file; data-driven). The
 *                              character route is anchored on the
 *                              representative model's slug — the same
 *                              anchor the SPA page itself uses — so the
 *                              emitted URL is the representative's slug
 *                              read from the grouped RPC, never a
 *                              fabricated character slug.
 *
 * The models table has NO updated_at column (verified against the
 * cutover migration), so model entries carry no <lastmod>: freshness is
 * never fabricated. Only the index carries <lastmod> (generation date).
 * changefreq/priority are omitted (Google ignores them).
 *
 * Fail closed: any read failure, an empty catalog, a missing/short page
 * or a collected-vs-reported count mismatch throws and fails the whole
 * release build — an indexing release with an empty or stale sitemap is
 * worse than a postponed release. The previous deployment stays live.
 *
 * Single exception: zero active collections does NOT fail the build.
 * Collections are the subscription product and stay dormant until the
 * first one is activated, so an empty public collections read is a
 * legitimate state, not a broken catalog: the sitemap is generated
 * without the collections child and a warning is logged. (This exception
 * exists because the 2026-12-21 launch build failed on exactly this
 * throw with N = 0 as the correct state of the database.) Empty models
 * or categories reads still fail closed — the catalog itself is never
 * legitimately empty.
 */
import { writeFile } from "node:fs/promises";

const PAGE_SIZE = 1000;
const CHUNK_SIZE = 20000;
// The grouped RPC clamps p_limit to [1, 60] (see the migration that
// created public_catalog_grouped_page), so the character sweep pages
// at the clamp.
const GROUPED_PAGE_SIZE = 60;

// O banco grátis às vezes corta uma leitura pesada por tempo. Só esse tipo de
// falha passageira é repetido; resposta errada continua derrubando o build.
const RETRY_WAITS_MS = [2000, 5000, 10000, 20000, 30000];
const isTransient = (status) => status === 429 || status >= 500;

export async function fetchWithRetry(fetcher, url, init, waits = RETRY_WAITS_MS) {
  for (let attempt = 0; ; attempt += 1) {
    const last = attempt >= waits.length;
    try {
      const response = await fetcher(url, init);
      if (last || !isTransient(response.status)) return response;
    } catch (error) {
      if (last) throw error;
    }
    console.warn(`Catalog sitemap: leitura demorou, tentando de novo (${attempt + 1} de ${waits.length})`);
    await new Promise((resolve) => setTimeout(resolve, waits[attempt]));
  }
}

export function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function renderUrlset(urls) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((url) => "  <url><loc>" + escapeXml(url) + "</loc></url>"),
    "</urlset>",
    "",
  ].join("\n");
}

export function renderSitemapIndex(origin, fileNames, generatedOn) {
  const lastmod = generatedOn.toISOString().slice(0, 10);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...fileNames.map(
      (name) =>
        "  <sitemap><loc>" +
        escapeXml(origin + "/" + name) +
        "</loc><lastmod>" +
        lastmod +
        "</lastmod></sitemap>",
    ),
    "</sitemapindex>",
    "",
  ].join("\n");
}

function resolvePublicCatalogRead(env) {
  const url = (env.TONECOS_SUPABASE_URL || env.VITE_SUPABASE_URL || "").trim();
  const publishableKey = (
    env.TONECOS_SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(
      "Catalog sitemap: missing or invalid Supabase URL (VITE_SUPABASE_URL)",
    );
  }
  if (parsed.protocol !== "https:" || !publishableKey) {
    throw new Error(
      "Catalog sitemap: public read requires the Supabase URL and the publishable key (VITE_SUPABASE_PUBLISHABLE_KEY)",
    );
  }
  return { base: url.replace(/\/+$/, ""), publishableKey };
}

async function readPublicPage(read, fetcher, resource, params) {
  const response = await fetchWithRetry(fetcher, read.base + "/rest/v1/" + resource + "?" + params, {
    method: "GET",
    headers: {
      Accept: "application/json",
      apikey: read.publishableKey,
      Authorization: `Bearer ${read.publishableKey}`,
      Prefer: "count=exact",
    },
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      "Catalog sitemap: public read of " +
        resource +
        " failed with HTTP " +
        response.status +
        (body ? " — " + body.slice(0, 200) : ""),
    );
  }
  const rows = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("Catalog sitemap: public read of " + resource + " did not return a row array");
  }
  const contentRange = response.headers.get("content-range") || "";
  const total = Number(contentRange.split("/").pop());
  if (!Number.isInteger(total) || total < 0) {
    throw new Error(
      "Catalog sitemap: public read of " + resource + " returned no exact count (content-range: " + contentRange + ")",
    );
  }
  return { rows, total };
}

/**
 * Reads the slug column of a public PostgREST resource (a table or an
 * `rpc/<fn>` path) in slug-stable pages of PAGE_SIZE until the exact
 * PostgREST count is collected. Any gap between the reported total and
 * the collected rows is a hard error.
 */
async function readAllValues(read, fetcher, resource, extraParams, order) {
  const values = [];
  const seen = new Set();
  let total = null;
  for (let offset = 0; total === null || values.length < total; offset += PAGE_SIZE) {
    const params = new URLSearchParams({
      select: "slug",
      order,
      limit: String(PAGE_SIZE),
      offset: String(offset),
      ...extraParams,
    });
    const page = await readPublicPage(read, fetcher, resource, params.toString());
    if (total === null) {
      total = page.total;
    } else if (page.total !== total) {
      throw new Error(
        "Catalog sitemap: count of " + resource + " changed during the read (" + total + " -> " + page.total + ")",
      );
    }
    if (page.rows.length === 0 && values.length < total) {
      throw new Error(
        "Catalog sitemap: public read of " + resource + " stopped at " + values.length + " of " + total + " rows",
      );
    }
    for (const row of page.rows) {
      const value = row?.slug;
      if (typeof value !== "string" || value === "") {
        throw new Error("Catalog sitemap: row of " + resource + " without a slug");
      }
      if (seen.has(value)) {
        throw new Error("Catalog sitemap: duplicate slug " + value + " in " + resource);
      }
      seen.add(value);
      values.push(value);
    }
  }
  if (values.length !== total) {
    throw new Error(
      "Catalog sitemap: collected " + values.length + " slugs from " + resource + " but the public count is " + total,
    );
  }
  return values;
}

async function readGroupedPage(read, fetcher, cursor) {
  const body = { p_limit: GROUPED_PAGE_SIZE };
  if (cursor !== null) body.p_cursor = cursor;
  const response = await fetchWithRetry(fetcher, read.base + "/rest/v1/rpc/public_catalog_grouped_page", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      apikey: read.publishableKey,
      Authorization: `Bearer ${read.publishableKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      "Catalog sitemap: public read of rpc/public_catalog_grouped_page failed with HTTP " +
        response.status +
        (text ? " — " + text.slice(0, 200) : ""),
    );
  }
  const data = await response.json();
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    "__status" in data ||
    !Array.isArray(data.items)
  ) {
    throw new Error(
      "Catalog sitemap: public read of rpc/public_catalog_grouped_page returned an unexpected payload",
    );
  }
  return data;
}

/**
 * Sweeps every character group through the grouped RPC (cursor pages
 * of GROUPED_PAGE_SIZE, the RPC's own clamp) and collects each group's
 * representative slug — the anchor of the /modelos/personagem/<slug>
 * route. Same fail-closed discipline as the table legs: the RPC's
 * reported totalGroups is the exact count and any gap, drift, repeat
 * or duplicate throws. The reported totalModels is returned with the
 * slugs so the caller can cross-check it against the models leg: both
 * describe the same published universe, so a disagreement means one of
 * the reads is inconsistent and the build must fail rather than emit a
 * sitemap that contradicts itself.
 */
async function readAllCharacterSlugs(read, fetcher) {
  const slugs = [];
  const seen = new Set();
  const seenCursors = new Set();
  let totalGroups = null;
  let totalModels = null;
  let cursor = null;
  for (;;) {
    const page = await readGroupedPage(read, fetcher, cursor);
    if (
      !Number.isInteger(page.totalGroups) ||
      page.totalGroups < 0 ||
      !Number.isInteger(page.totalModels) ||
      page.totalModels < 0
    ) {
      throw new Error(
        "Catalog sitemap: grouped read returned no exact totals (totalGroups: " +
          page.totalGroups +
          ", totalModels: " +
          page.totalModels +
          ")",
      );
    }
    if (totalGroups === null) {
      totalGroups = page.totalGroups;
      totalModels = page.totalModels;
    } else if (page.totalGroups !== totalGroups || page.totalModels !== totalModels) {
      throw new Error(
        "Catalog sitemap: grouped totals changed during the read (" +
          totalGroups +
          "/" +
          totalModels +
          " -> " +
          page.totalGroups +
          "/" +
          page.totalModels +
          ")",
      );
    }
    for (const item of page.items) {
      const value = item?.representative?.slug;
      if (typeof value !== "string" || value === "") {
        throw new Error("Catalog sitemap: character group without a representative slug");
      }
      if (seen.has(value)) {
        throw new Error("Catalog sitemap: duplicate representative slug " + value + " in the grouped read");
      }
      seen.add(value);
      slugs.push(value);
    }
    if (page.nextCursor === null || page.nextCursor === undefined) break;
    if (typeof page.nextCursor !== "string" || page.nextCursor === "") {
      throw new Error("Catalog sitemap: grouped read returned an invalid next cursor");
    }
    if (page.items.length === 0) {
      throw new Error(
        "Catalog sitemap: grouped read stopped at " + slugs.length + " of " + totalGroups + " groups",
      );
    }
    if (slugs.length >= totalGroups) {
      throw new Error(
        "Catalog sitemap: grouped read promised more pages after the reported total of " +
          totalGroups +
          " groups was collected",
      );
    }
    if (seenCursors.has(page.nextCursor)) {
      throw new Error("Catalog sitemap: grouped read repeated a cursor");
    }
    seenCursors.add(page.nextCursor);
    cursor = page.nextCursor;
  }
  if (slugs.length !== totalGroups) {
    throw new Error(
      "Catalog sitemap: collected " +
        slugs.length +
        " character groups but the grouped read reports " +
        totalGroups,
    );
  }
  return { slugs, totalGroups, totalModels };
}

export async function generateCatalogSitemap({
  origin,
  env = process.env,
  dist,
  staticSitemap,
  fetcher = fetch,
  now = new Date(),
}) {
  const read = resolvePublicCatalogRead(env);

  // Published models only, through the source-side RPC: the direct table
  // read is revoked (see the header) and the preview exclusion lives in
  // public_catalog_sitemap_slugs, not in a query parameter here.
  const modelSlugs = await readAllValues(
    read,
    fetcher,
    "rpc/public_catalog_sitemap_slugs",
    {},
    "slug.asc",
  );
  if (modelSlugs.length === 0) {
    throw new Error("Catalog sitemap: the public catalog read returned no models");
  }
  // Character groups, through the grouped RPC: the character pages are
  // public, linked from /modelos and carry their own canonical, so they
  // belong in the sitemap with the same exactness as the models. The
  // grouped read's totalModels must agree with the models leg — both
  // count the same published universe.
  const characters = await readAllCharacterSlugs(read, fetcher);
  if (characters.slugs.length === 0) {
    throw new Error("Catalog sitemap: the public catalog read returned no characters");
  }
  if (characters.totalModels !== modelSlugs.length) {
    throw new Error(
      "Catalog sitemap: grouped read reports " +
        characters.totalModels +
        " published models but the models leg collected " +
        modelSlugs.length,
    );
  }
  const categorySlugs = await readAllValues(
    read,
    fetcher,
    "public_catalog_categories",
    {},
    "position.asc,slug.asc",
  );
  if (categorySlugs.length === 0) {
    throw new Error("Catalog sitemap: the public catalog read returned no categories");
  }
  // Public collections only, under the exact predicate of the
  // tonart_collections_public_read policy (is_active AND status =
  // 'active') — the same rows the public /colecoes showcase renders.
  const collectionSlugs = await readAllValues(
    read,
    fetcher,
    "collections",
    { is_active: "eq.true", status: "eq.active" },
    "slug.asc",
  );
  if (collectionSlugs.length === 0) {
    // Legitimate dormant state, not a read failure (see the header):
    // warn and generate the sitemap without the collections child.
    console.warn(
      "Catalog sitemap: the public read returned no active collections; generating the sitemap without sitemap-colecoes.xml",
    );
  }

  const children = [];

  await writeFile(new URL("sitemap-static.xml", dist), staticSitemap, "utf8");
  children.push("sitemap-static.xml");

  await writeFile(
    new URL("sitemap-categorias.xml", dist),
    renderUrlset(
      categorySlugs.map((slug) => origin + "/universo/" + encodeURIComponent(slug)),
    ),
    "utf8",
  );
  children.push("sitemap-categorias.xml");

  if (collectionSlugs.length > 0) {
    await writeFile(
      new URL("sitemap-colecoes.xml", dist),
      renderUrlset(
        collectionSlugs.map((slug) => origin + "/colecoes/" + encodeURIComponent(slug)),
      ),
      "utf8",
    );
    children.push("sitemap-colecoes.xml");
  }

  for (let start = 0, index = 1; start < modelSlugs.length; start += CHUNK_SIZE, index += 1) {
    const name = "sitemap-modelos-" + String(index).padStart(4, "0") + ".xml";
    await writeFile(
      new URL(name, dist),
      renderUrlset(
        modelSlugs
          .slice(start, start + CHUNK_SIZE)
          .map((slug) => origin + "/modelos/" + encodeURIComponent(slug)),
      ),
      "utf8",
    );
    children.push(name);
  }

  for (let start = 0, index = 1; start < characters.slugs.length; start += CHUNK_SIZE, index += 1) {
    const name = "sitemap-personagens-" + String(index).padStart(4, "0") + ".xml";
    await writeFile(
      new URL(name, dist),
      renderUrlset(
        characters.slugs
          .slice(start, start + CHUNK_SIZE)
          .map((slug) => origin + "/modelos/personagem/" + encodeURIComponent(slug)),
      ),
      "utf8",
    );
    children.push(name);
  }

  await writeFile(
    new URL("sitemap.xml", dist),
    renderSitemapIndex(origin, children, now),
    "utf8",
  );

  return {
    modelCount: modelSlugs.length,
    categoryCount: categorySlugs.length,
    collectionCount: collectionSlugs.length,
    characterCount: characters.slugs.length,
    files: ["sitemap.xml", ...children],
  };
}
