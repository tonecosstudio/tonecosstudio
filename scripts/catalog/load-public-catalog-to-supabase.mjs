#!/usr/bin/env node
/**
 * Loads the public site catalog into Supabase (owner decision, 2026-12-13).
 *
 * Source of truth for the export is the LIVE public catalog API (the
 * Cloudflare Worker behind https://tonartstudio.com.br/catalogo-api), so the
 * Supabase copy is built from exactly what visitors see today — the same
 * models, folders, covers and media/* keys (display objects stay on
 * Cloudflare; masters untouched).
 *
 * Quarantine (M8 root fix, owner decision 2026-12-16): the Worker API
 * still lists the confirmed SpecialSTL models — the seal lives in the
 * site gateway and the media layer, not in the API — so this loader is
 * the last line of defense for the table every public surface reads.
 * Models blocked by `specialstl-quarantine.json` (minus the per-model
 * releases in `public-render-approvals.json`, derived by
 * scripts/security/catalog-public-media-approval-policy.mjs) are excluded
 * on export AND re-filtered on load, so neither a fresh export nor a
 * stale pre-fix export directory can write them to
 * public_catalog_models. Without this filter a full re-load resurrects
 * every sealed model the M8 act removed.
 *
 * Modes:
 *   node scripts/catalog/load-public-catalog-to-supabase.mjs
 *       Export only (default). Writes tmp/public-catalog-export/*.jsonl and
 *       manifest.json with the expected counts. No credentials needed.
 *       The export is resumable: completed model slugs are checkpointed.
 *   node scripts/catalog/load-public-catalog-to-supabase.mjs --load --rows-only
 *       The standard load (split by function, owner decision 2026-12-13):
 *       exports (if needed) and upserts ROWS ONLY. No object is uploaded:
 *       rows keep the same media/* keys and the site resolves them against
 *       the Cloudflare media base, so the `catalog-public` bucket stays
 *       empty and Supabase carries no image storage or egress. Requires
 *       the migration 20261213090000_public_catalog_supabase_cutover.sql
 *       to be applied and SUPABASE_SERVICE_ROLE_KEY in the environment
 *       (never committed).
 *   node scripts/catalog/load-public-catalog-to-supabase.mjs --load
 *       Legacy full load: upserts rows AND uploads the display objects
 *       into the `catalog-public` bucket. Not used by the runbook since
 *       the split-by-function decision; kept for a possible reversal.
 *   node scripts/catalog/load-public-catalog-to-supabase.mjs --verify
 *       Compares live Supabase counts (publishable key) with the manifest.
 *
 * Flags: --fresh (ignore export checkpoint), --rows-only (no asset
 * upload; --skip-assets is its legacy alias).
 */
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  partitionCatalogModelsByQuarantine,
  quarantineBlockedCatalogModelIds,
} from "../security/catalog-public-media-approval-policy.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const exportDir = path.join(rootDir, "tmp", "public-catalog-export");
const API_BASE = (
  process.env.CATALOG_API_BASE ?? "https://tonartstudio.com.br/catalogo-api"
).replace(/\/+$/, "");
const MEDIA_BASES = [
  "https://tonartstudio.com.br/catalogo-api",
  "https://tonecos-catalogo-api.tonecosstudio.workers.dev",
];
const PAGE_LIMIT = 60;
const CONCURRENCY = 6;

const args = new Set(process.argv.slice(2));
const wantLoad = args.has("--load");
const wantVerify = args.has("--verify");
const fresh = args.has("--fresh");
const skipAssets = args.has("--skip-assets");
const rowsOnly = args.has("--rows-only") || skipAssets;

function loadEnvFile(file) {
  return readFile(file, "utf8")
    .then((content) => {
      for (const line of content.split(/\r?\n/)) {
        const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
        if (!match || process.env[match[1]] !== undefined) continue;
        process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
      }
    })
    .catch(() => undefined);
}

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

async function fetchJson(url, attempt = 0) {
  try {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return await response.json();
  } catch (error) {
    if (attempt >= 3) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
    return fetchJson(url, attempt + 1);
  }
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let index = 0;
  async function run() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await worker(items[current], current);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => run()),
  );
  return results;
}

async function readJsonl(file) {
  if (!existsSync(file)) return [];
  const content = await readFile(file, "utf8");
  return content
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
}

function appendJsonl(file) {
  const stream = createWriteStream(file, { flags: "a" });
  return {
    write(record) {
      stream.write(`${JSON.stringify(record)}\n`);
    },
    close() {
      return new Promise((resolve) => stream.end(resolve));
    },
  };
}

async function fetchCatalogPages(extraParams) {
  const models = [];
  let cursor = null;
  do {
    const params = new URLSearchParams({ limit: String(PAGE_LIMIT), ...extraParams });
    if (cursor) params.set("cursor", cursor);
    const page = await fetchJson(`${API_BASE}/api/catalog?${params}`);
    if (!page) throw new Error("catalog page returned 404");
    models.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return models;
}

function slugifyStudio(name) {
  return normalizeText(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function fetchTelegramRows() {
  const rows = [];
  let offset = 0;
  const limit = 48;
  for (;;) {
    const page = await fetchJson(
      `${API_BASE}/api/telegram-studios?limit=${limit}&offset=${offset}`,
    );
    if (!page) throw new Error("telegram-studios page returned 404");
    for (const item of page.items) {
      const hex = item.id.replace(/^tg_/, "");
      rows.push({
        id: item.id,
        slug: `telegram-${slugifyStudio(item.studio)}-${hex}`,
        code: `TG-${hex.toUpperCase()}`,
        name: item.name,
        variant_name: item.variant ?? "",
        collection: "Telegram Studios · Rascunhos",
        material: null,
        height_cm: null,
        folder_path: null,
        image_count: item.imageCount ?? 0,
        gallery_version: 1,
        cover_storage_key: null,
        franchise: item.franchise,
        franchise_slug: item.franchiseSlug,
        category: item.category,
        category_slug: item.categorySlug,
        tags: item.tags ?? [],
        telegram_preview: { pending: true, cover: item.cover },
        search_text: [
          item.name,
          item.variant ?? "",
          item.studio,
          item.category,
          item.franchise,
          ...(item.tags ?? []).map((tag) => tag.label),
        ]
          .filter(Boolean)
          .join(" "),
      });
    }
    offset += page.items.length;
    if (offset >= page.total || page.items.length === 0) break;
  }
  return rows;
}

async function exportCatalog() {
  await mkdir(exportDir, { recursive: true });
  const checkpointFile = path.join(exportDir, "checkpoint.json");
  let checkpoint = { doneSlugs: [] };
  if (!fresh && existsSync(checkpointFile)) {
    checkpoint = JSON.parse(await readFile(checkpointFile, "utf8"));
  }
  const done = new Set(checkpoint.doneSlugs);

  console.log(`[export] categories from ${API_BASE}`);
  const categoriesPayload = await fetchJson(`${API_BASE}/api/categories`);
  const categories = categoriesPayload.items.filter((item) => item.id !== "all");
  await writeFile(
    path.join(exportDir, "categories.json"),
    JSON.stringify(categories, null, 2),
  );

  console.log("[export] franchises per category");
  const franchises = [];
  for (const category of categories) {
    const payload = await fetchJson(
      `${API_BASE}/api/franchises?category=${encodeURIComponent(category.id)}&limit=48`,
    );
    for (const item of payload.items) {
      franchises.push({ ...item, category: category.id, truncated: payload.truncated });
    }
  }
  await writeFile(
    path.join(exportDir, "franchises.json"),
    JSON.stringify(franchises, null, 2),
  );

  console.log("[export] folders (breadth-first per franchise)");
  const folderRows = [];
  for (const franchise of franchises) {
    const queue = [""];
    const seen = new Set(queue);
    while (queue.length > 0) {
      const parent = queue.shift();
      const params = new URLSearchParams({
        category: franchise.category,
        franchise: franchise.id,
      });
      // The Worker rejects an explicitly empty parent; omit it at root,
      // exactly like the site gateway does.
      if (parent) params.set("parent", parent);
      const payload = await fetchJson(`${API_BASE}/api/folders?${params}`);
      if (!payload) continue;
      for (const item of payload.items) {
        folderRows.push({
          category_slug: franchise.category,
          franchise_slug: franchise.id,
          path: item.id,
          parent_path: parent === "" ? null : parent,
          name: item.label,
          depth: item.id.split("/").length,
          model_count: item.count,
          cover_storage_key: item.cover_storage_key ?? null,
        });
        if (item.hasChildren && !seen.has(item.id)) {
          seen.add(item.id);
          queue.push(item.id);
        }
      }
    }
  }
  await writeFile(
    path.join(exportDir, "folders.jsonl"),
    folderRows.map((row) => JSON.stringify(row)).join("\n") + "\n",
  );
  const folderCount = folderRows.length;

  console.log("[export] model pages (published)");
  const published = await fetchCatalogPages({});
  // Telegram preview rows cannot be listed through /api/catalog (the
  // Worker only exposes them inside search results, scope=all + q).
  // They are enumerable deterministically via /api/telegram-studios,
  // whose items map 1:1 onto the catalog wire shape (verified live).
  const telegram = await fetchTelegramRows();
  const bySlug = new Map();
  for (const model of published) bySlug.set(model.slug, model);
  for (const model of telegram) {
    if (!bySlug.has(model.slug)) bySlug.set(model.slug, model);
  }
  const allModels = [...bySlug.values()];
  console.log(
    `[export] ${published.length} published, ${telegram.length} telegram previews, ${allModels.length} total`,
  );

  // Quarantine (M8 root fix, 2026-12-16): blocked models are excluded
  // before any detail/gallery fetch, so they never reach models.jsonl.
  const { publishable: publishableModels, blocked: quarantineBlocked } =
    partitionCatalogModelsByQuarantine(allModels);
  if (quarantineBlocked.length > 0) {
    console.log(
      `[export] quarantine: ${quarantineBlocked.length} confirmed SpecialSTL models excluded from the export`,
    );
    await writeFile(
      path.join(exportDir, "quarantine-blocked.json"),
      JSON.stringify(
        quarantineBlocked.map((model) => ({ id: model.id, slug: model.slug })),
        null,
        2,
      ),
    );
  }

  console.log("[export] recent ranking");
  const recent = await fetchJson(`${API_BASE}/api/recent?limit=24`);
  const recentRank = new Map(
    (recent?.items ?? []).map((item, index) => [item.slug, index + 1]),
  );

  const modelsFile = path.join(exportDir, "models.jsonl");
  const imagesFile = path.join(exportDir, "images.jsonl");
  if (fresh) {
    await writeFile(modelsFile, "");
    await writeFile(imagesFile, "");
  }
  const modelsOut = appendJsonl(modelsFile);
  const imagesOut = appendJsonl(imagesFile);
  const pending = publishableModels.filter((model) => !done.has(model.slug));
  console.log(`[export] details + galleries for ${pending.length} models (${done.size} already done)`);
  let processed = 0;
  await mapPool(pending, CONCURRENCY, async (model) => {
    const detail = model.telegram_preview
      ? null
      : await fetchJson(`${API_BASE}/api/models/${encodeURIComponent(model.slug)}`);
    const row = {
      ...model,
      description: detail?.description ?? null,
      search_text: detail?.search_text ?? model.search_text ?? "",
      recent_rank: recentRank.get(model.slug) ?? null,
    };
    modelsOut.write(row);
    if (!model.telegram_preview) {
      let cursor = null;
      let position = 0;
      do {
        const params = new URLSearchParams({
          limit: String(PAGE_LIMIT),
          v: String(model.gallery_version),
        });
        if (cursor) params.set("cursor", cursor);
        const page = await fetchJson(
          `${API_BASE}/api/models/${encodeURIComponent(model.slug)}/images?${params}`,
        );
        if (!page) break;
        for (const image of page.items) {
          imagesOut.write({ model_id: model.id, position, ...image });
          position += 1;
        }
        cursor = page.nextCursor;
      } while (cursor);
    }
    done.add(model.slug);
    processed += 1;
    if (processed % 200 === 0) {
      await writeFile(checkpointFile, JSON.stringify({ doneSlugs: [...done] }));
      console.log(`[export] ${processed}/${pending.length}`);
    }
  });
  await modelsOut.close();
  await imagesOut.close();
  await writeFile(checkpointFile, JSON.stringify({ doneSlugs: [...done] }));

  // A resumed run may append a slug twice (checkpoint granularity);
  // the last copy wins, mirroring the idempotent upsert in --load.
  const modelsFromFile = [
    ...new Map(
      (await readJsonl(modelsFile)).map((model) => [model.slug, model]),
    ).values(),
  ];
  // A resumed pre-fix export file can still carry blocked rows; the
  // manifest and the asset set are computed net of them (the load-side
  // re-filter is what protects the table itself).
  const { publishable: models, blocked: staleFileBlocked } =
    partitionCatalogModelsByQuarantine(modelsFromFile);
  if (staleFileBlocked.length > 0) {
    console.log(
      `[export] quarantine: ${staleFileBlocked.length} blocked models found in a pre-fix export file (re-run with --fresh to scrub it)`,
    );
  }
  const images = (await readJsonl(imagesFile)).filter(
    (image) => !quarantineBlockedCatalogModelIds.has(image.model_id),
  );
  const assetKeys = new Set();
  for (const model of models) {
    if (model.cover_storage_key) assetKeys.add(model.cover_storage_key);
  }
  for (const category of categories) {
    if (category.cover_storage_key) assetKeys.add(category.cover_storage_key);
  }
  for (const franchise of franchises) {
    if (franchise.cover_storage_key) assetKeys.add(franchise.cover_storage_key);
  }
  for (const folder of await readJsonl(path.join(exportDir, "folders.jsonl"))) {
    if (folder.cover_storage_key) assetKeys.add(folder.cover_storage_key);
  }
  for (const image of images) {
    for (const key of Object.values(image.variantKeys ?? {})) {
      if (key) assetKeys.add(key);
    }
  }

  const manifest = {
    exportedAt: new Date().toISOString(),
    apiBase: API_BASE,
    categories: categories.length,
    categoryModelTotal: categories.reduce((sum, item) => sum + item.count, 0),
    franchises: franchises.length,
    franchisesTruncated: franchises.filter((item) => item.truncated).length > 0,
    folders: folderCount,
    modelsPublished: published.length,
    modelsTotal: models.length,
    modelsQuarantineBlocked: quarantineBlocked.length,
    modelsTelegramPreview: models.filter((model) => model.telegram_preview).length,
    images: images.length,
    assetKeys: assetKeys.size,
  };
  await writeFile(
    path.join(exportDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );
  console.log("[export] manifest:", JSON.stringify(manifest));
  return manifest;
}

function supabaseConfig() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new Error("SUPABASE_URL/VITE_SUPABASE_URL is not configured.");
  return { url: url.replace(/\/+$/, ""), serviceKey };
}

async function loadCatalog(manifest) {
  const { url, serviceKey } = supabaseConfig();
  if (!serviceKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is required for --load (set it in the shell env; never commit it).",
    );
  }
  // Lazy import: the export/verify modes run with zero dependencies;
  // only the load needs the Supabase client (npm ci provides it).
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const categories = JSON.parse(
    await readFile(path.join(exportDir, "categories.json"), "utf8"),
  );
  const franchisesApi = JSON.parse(
    await readFile(path.join(exportDir, "franchises.json"), "utf8"),
  );
  const folders = await readJsonl(path.join(exportDir, "folders.jsonl"));
  // Quarantine re-filter (M8 root fix, 2026-12-16): the export filter is
  // not enough on its own — an export directory produced before this fix
  // (or resumed from a pre-fix checkpoint) still carries the sealed
  // models in models.jsonl. The load is the layer that writes the table,
  // so it partitions again and drops the blocked models' image rows too.
  const { publishable: models, blocked: quarantineBlockedAtLoad } =
    partitionCatalogModelsByQuarantine(
      await readJsonl(path.join(exportDir, "models.jsonl")),
    );
  const blockedModelIds = new Set(quarantineBlockedAtLoad.map((model) => model.id));
  const images = (await readJsonl(path.join(exportDir, "images.jsonl"))).filter(
    (image) => !blockedModelIds.has(image.model_id),
  );
  if (quarantineBlockedAtLoad.length > 0) {
    console.log(
      `[load] quarantine: ${quarantineBlockedAtLoad.length} blocked models dropped at load (stale export?)`,
    );
  }

  console.log("[load] categories");
  await upsert(supabase, "public_catalog_categories", categories.map((item, index) => ({
    slug: item.id,
    name: item.label,
    position: index + 1,
    model_count: item.count,
    cover_storage_key: item.cover_storage_key ?? null,
  })), "slug");

  // Franchises: API rows are the Worker truth; models-derived rows fill any
  // franchise the capped API list could not return (limit 48, no cursor).
  const franchiseRows = new Map();
  for (const item of franchisesApi) {
    franchiseRows.set(`${item.category} ${item.id}`, {
      category_slug: item.category,
      slug: item.id,
      name: item.label,
      model_count: item.count,
      cover_storage_key: item.cover_storage_key ?? null,
      search_normalized: normalizeText(item.label),
    });
  }
  const derived = new Map();
  for (const model of models) {
    if (model.telegram_preview) continue;
    const key = `${model.category_slug} ${model.franchise_slug}`;
    const entry = derived.get(key) ?? {
      category_slug: model.category_slug,
      slug: model.franchise_slug,
      name: model.franchise,
      models: [],
    };
    entry.models.push(model);
    derived.set(key, entry);
  }
  const divergences = [];
  for (const [key, entry] of derived) {
    const existing = franchiseRows.get(key);
    if (!existing) {
      const cover = [...entry.models].sort(
        (a, b) => b.image_count - a.image_count
          || a.name.localeCompare(b.name)
          || a.id.localeCompare(b.id),
      )[0];
      franchiseRows.set(key, {
        category_slug: entry.category_slug,
        slug: entry.slug,
        name: entry.name,
        model_count: entry.models.length,
        cover_storage_key: cover?.cover_storage_key ?? null,
        search_normalized: normalizeText(entry.name),
      });
      divergences.push(`franchise only in models: ${key} (${entry.models.length})`);
    } else if (existing.model_count !== entry.models.length) {
      divergences.push(
        `franchise count divergence ${key}: api=${existing.model_count} models=${entry.models.length}`,
      );
    }
  }
  console.log("[load] franchises", franchiseRows.size, "divergences:", divergences.length);
  await upsert(supabase, "public_catalog_franchises", [...franchiseRows.values()], "category_slug,slug");

  console.log("[load] folders", folders.length);
  await upsert(supabase, "public_catalog_folders", folders, "category_slug,franchise_slug,path");

  console.log("[load] models", models.length);
  await upsert(supabase, "public_catalog_models", models.map((model) => ({
    id: model.id,
    slug: model.slug,
    code: model.code,
    name: model.name,
    variant_name: model.variant_name ?? "",
    collection: model.collection ?? null,
    material: model.material ?? null,
    height_cm: model.height_cm ?? null,
    description: model.description ?? null,
    search_text: model.search_text ?? "",
    search_normalized: normalizeText(model.search_text || model.name),
    folder_path: model.folder_path ?? null,
    image_count: model.image_count ?? 0,
    gallery_version: model.gallery_version ?? 1,
    cover_storage_key: model.cover_storage_key ?? null,
    franchise_slug: model.franchise_slug,
    franchise_name: model.franchise,
    category_slug: model.category_slug,
    category_name: model.category,
    tags: model.tags ?? [],
    telegram_preview: model.telegram_preview ?? null,
    recent_rank: model.recent_rank ?? null,
  })), "id");

  console.log("[load] images", images.length);
  await upsert(supabase, "public_catalog_images", images.map((image) => ({
    model_id: image.model_id,
    position: image.position,
    id: image.id,
    role: image.role,
    width: image.width,
    height: image.height,
    bytes: image.bytes,
    mime: image.mime,
    quality_score: image.qualityScore,
    source_sha256: image.sourceSha256,
    variant_keys: image.variantKeys ?? {},
  })), "model_id,position");

  console.log("[load] rebuilding series, categories and counts");
  await rebuild(supabase);

  if (rowsOnly) {
    console.log(
      "[load] rows-only: no objects uploaded (media stays on Cloudflare; the catalog-public bucket stays empty)",
    );
  } else {
    await uploadAssets(supabase, models, images, categories, franchisesApi, folders);
  }

  await writeFile(
    path.join(exportDir, "load-result.json"),
    JSON.stringify(
      {
        loadedAt: new Date().toISOString(),
        mode: rowsOnly ? "rows-only" : "full",
        divergences,
        quarantineBlockedTotal: quarantineBlockedCatalogModelIds.size,
        quarantineBlockedAtLoad: quarantineBlockedAtLoad.map((model) => model.id),
      },
      null,
      2,
    ),
  );
  console.log("[load] done. divergences:", divergences);
}

/** Séries, categorias, contagens e capas saem das peças já organizadas. */
async function rebuild(supabase) {
  const { error } = await supabase.rpc("public_catalog_rebuild");
  if (error) throw new Error(`public_catalog_rebuild failed: ${error.message}`);
}

async function upsert(supabase, table, rows, onConflict) {
  const batchSize = 200;
  for (let index = 0; index < rows.length; index += batchSize) {
    const batch = rows.slice(index, index + batchSize);
    const { error } = await supabase.from(table).upsert(batch, { onConflict });
    if (error) throw new Error(`${table} upsert failed: ${error.message}`);
  }
}

async function uploadAssets(supabase, models, images, categories, franchises, folders) {
  const keys = new Set();
  for (const model of models) if (model.cover_storage_key) keys.add(model.cover_storage_key);
  for (const item of [...categories, ...franchises, ...folders]) {
    if (item.cover_storage_key) keys.add(item.cover_storage_key);
  }
  for (const image of images) {
    for (const key of Object.values(image.variantKeys ?? {})) if (key) keys.add(key);
  }
  const checkpointFile = path.join(exportDir, "assets-checkpoint.json");
  const uploaded = new Set(
    existsSync(checkpointFile)
      ? JSON.parse(await readFile(checkpointFile, "utf8"))
      : [],
  );
  const pending = [...keys].filter((key) => !uploaded.has(key));
  console.log(`[assets] ${keys.size} objects, ${pending.length} pending`);
  let mediaBase = null;
  for (const base of MEDIA_BASES) {
    const probeKey = pending[0] ?? [...keys][0];
    if (!probeKey) break;
    const response = await fetch(`${base}/media/${probeKey.split("/").map(encodeURIComponent).join("/")}`).catch(() => null);
    if (response?.ok) { mediaBase = base; await response.body?.cancel().catch(() => undefined); break; }
  }
  if (!mediaBase) throw new Error("No media base answered for the asset probe.");
  console.log("[assets] media base:", mediaBase);
  let doneCount = 0;
  await mapPool(pending, 4, async (key) => {
    const url = `${mediaBase}/media/${key.split("/").map(encodeURIComponent).join("/")}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`asset download failed ${response.status}: ${key}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const { error } = await supabase.storage
      .from("catalog-public")
      .upload(key, buffer, { contentType: "image/webp", upsert: true });
    if (error) throw new Error(`asset upload failed ${key}: ${error.message}`);
    uploaded.add(key);
    doneCount += 1;
    if (doneCount % 250 === 0) {
      await writeFile(checkpointFile, JSON.stringify([...uploaded]));
      console.log(`[assets] ${doneCount}/${pending.length}`);
    }
  });
  await writeFile(checkpointFile, JSON.stringify([...uploaded]));
  console.log(`[assets] uploaded ${doneCount} objects`);
}

async function verify(manifest) {
  await loadEnvFile(path.join(rootDir, ".env.local"));
  await loadEnvFile(path.join(rootDir, ".env"));
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase URL/publishable key not configured.");
  const headers = { apikey: key, authorization: `Bearer ${key}` };
  const counts = {};
  for (const table of [
    "public_catalog_categories",
    "public_catalog_franchises",
    "public_catalog_folders",
    "public_catalog_models",
    "public_catalog_images",
  ]) {
    const response = await fetch(`${url}/rest/v1/${table}?select=*&limit=1`, {
      headers: { ...headers, prefer: "count=exact" },
    });
    if (!response.ok) throw new Error(`count ${table}: HTTP ${response.status}`);
    counts[table] = Number((response.headers.get("content-range") ?? "0").split("/")[1]);
  }
  const rpc = await fetch(`${url}/rest/v1/rpc/public_catalog_categories`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: "{}",
  });
  const rpcBody = rpc.ok ? await rpc.json() : null;
  const rpcTotal = rpcBody?.items?.find((item) => item.id === "all")?.count ?? null;
  const result = {
    verifiedAt: new Date().toISOString(),
    counts,
    rpcCategoriesTotal: rpcTotal,
    expected: {
      categories: manifest.categories,
      franchises: manifest.franchises,
      folders: manifest.folders,
      models: manifest.modelsTotal,
      images: manifest.images,
      publishedTotal: manifest.categoryModelTotal,
    },
  };
  console.log(JSON.stringify(result, null, 2));
  await writeFile(
    path.join(exportDir, "verify-result.json"),
    JSON.stringify(result, null, 2),
  );
}

await loadEnvFile(path.join(rootDir, ".env.local"));
await loadEnvFile(path.join(rootDir, ".env"));

let manifest;
if (existsSync(path.join(exportDir, "manifest.json")) && !fresh && !wantLoad) {
  manifest = JSON.parse(await readFile(path.join(exportDir, "manifest.json"), "utf8"));
  console.log("[export] reusing existing manifest (use --fresh to re-export)");
} else {
  manifest = await exportCatalog();
}
if (wantLoad) await loadCatalog(manifest);
if (wantVerify || wantLoad) await verify(manifest);
if (!wantLoad && !wantVerify) {
  console.log("Export only. Run with --load --rows-only (service key in env) to upsert rows only; media stays on Cloudflare.");
}
