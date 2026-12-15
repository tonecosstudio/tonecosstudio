/**
 * Catalog source gate — trava a fonte do catálogo público no release.
 *
 * O RISCO (SITE-CATALOGO-FALLBACK-AUDITORIA, 2026-12-15): a escolha do
 * provedor do catálogo público é uma constante de compilação,
 *
 *   src/config/canonical-catalog-endpoint.ts
 *     export const CATALOG_SOURCE =
 *       import.meta.env.VITE_CATALOG_SOURCE === "supabase" ? "supabase" : "worker";
 *
 * Qualquer valor diferente da string exata "supabase" — inclusive a variável
 * AUSENTE — publica o catálogo congelado do Worker (~2.575 itens) no lugar
 * do catálogo do Supabase (23.318 itens), em todas as superfícies, sem erro
 * nenhum. Este portão torna essa troca silenciosa impossível de publicar
 * sem ser detectada.
 *
 * O MARCADOR (por que ele sobrevive ao build): no transporte Supabase, os
 * nomes das RPCs PostgREST são DADO DE FIO — strings que o código envia ao
 * servidor (`public-catalog-gateway.ts`, `supabaseCatalogRoute`):
 * `public_catalog_page`, `public_catalog_recent`, ... e a URL é montada
 * como `${url}/rest/v1/rpc/${fn}`. Minificação renomeia identificadores,
 * nunca literais de string. Num build "worker", CATALOG_SOURCE dobra pra
 * constante "worker" em tempo de build e o transporte Supabase inteiro
 * (`createSupabasePublicCatalogGateway` + `supabaseCatalogRoute`) vira
 * código morto removido pelo tree-shaking — os nomes das RPCs somem do
 * bundle. Presença dos dois marcadores = o bundle servido lê do Supabase;
 * ausência de qualquer um = FAIL fechado.
 *
 * MODOS:
 *   pre-build [--env-file <path>]
 *       Afirma que o ambiente de build carrega VITE_CATALOG_SOURCE=supabase
 *       exatamente. Sem --env-file, lê process.env (comparação crua, igual
 *       à do código). Com --env-file, lê o arquivo (parsing tipo dotenv:
 *       trim + remoção de aspas envolventes, como o Vite faria).
 *   bundle <dir-ou-arquivo.js> [...]
 *       Varre os .js dados (diretórios recursivamente) à procura dos
 *       marcadores do transporte Supabase.
 *   live [origem]
 *       Pós-deploy: baixa o HTML da origem (padrão
 *       https://tonartstudio.com.br), rasteja os chunks JS servidos
 *       (imports dinâmicos incluídos), aplica a mesma afirmação do modo
 *       bundle sobre o bundle SERVIDO e roda a mini-matriz viva:
 *       página 1 da RPC começando em org-*, travessia cruzando o item 721,
 *       ficha org-* pela RPC e capa de quarentena respondendo 404.
 *
 * Exit codes: 0 = portão verde · 1 = afirmação falhou (NÃO publicar /
 * rollback) · 2 = não foi possível verificar (rede/IO/uso — tratar como
 * bloqueio também). Sem dependências; Node >= 18 (fetch global).
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const EXPECTED_SOURCE = "supabase";
export const SUPABASE_BUNDLE_MARKERS = ["public_catalog_page", "/rest/v1/rpc/"];
export const DEFAULT_ORIGIN = "https://tonartstudio.com.br";
export const QUARANTINE_COVER_PATH =
  "/catalogo-api/media/mdl_00e9f012e7d8987802fb/img_1445646460f9adf0a49f/card.webp";
export const TRAVERSAL_TARGET = 721; // a travessia tem que CRUZAR este item
export const PAGE_LIMIT = 60; // o mesmo limit que a página /modelos usa

/** A comparação do portão é a do código: igualdade exata com "supabase". */
export function evaluateSourceValue(value) {
  if (value === undefined || value === null) {
    return { ok: false, reason: "VITE_CATALOG_SOURCE ausente (o build assumiria \"worker\")" };
  }
  if (value !== EXPECTED_SOURCE) {
    return {
      ok: false,
      reason: `VITE_CATALOG_SOURCE=${JSON.stringify(value)} ≠ "supabase" exato (o build assumiria "worker")`,
    };
  }
  return { ok: true, reason: "VITE_CATALOG_SOURCE=supabase" };
}

/** Parsing mínimo de arquivo .env (dotenv-like: trim + aspas envolventes). */
export function parseEnvFile(text) {
  const out = {};
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[match[1]] = value;
  }
  return out;
}

/**
 * Afirmação sobre um conjunto de textos de bundle: os dois marcadores do
 * transporte Supabase precisam estar presentes no conjunto.
 * texts: [{ name, text }]
 */
export function scanBundleTexts(texts) {
  const found = {};
  for (const marker of SUPABASE_BUNDLE_MARKERS) found[marker] = [];
  for (const { name, text } of texts) {
    for (const marker of SUPABASE_BUNDLE_MARKERS) {
      if (text.includes(marker)) found[marker].push(name);
    }
  }
  const missing = SUPABASE_BUNDLE_MARKERS.filter((m) => found[m].length === 0);
  return { ok: missing.length === 0, found, missing };
}

function collectJsFiles(target, acc) {
  const st = statSync(target);
  if (st.isFile()) {
    if (target.endsWith(".js") || target.endsWith(".mjs")) acc.push(target);
    return;
  }
  for (const entry of readdirSync(target)) {
    collectJsFiles(join(target, entry), acc);
  }
}

async function fetchText(url, timeoutMs = 20000) {
  const response = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
  return { status: response.status, text: await response.text() };
}

/** Rasteja os chunks JS servidos a partir do HTML da origem (BFS por referências `assets/*.js`). */
export async function crawlServedBundle(origin, { maxFiles = 150, maxBytes = 32 * 1024 * 1024 } = {}) {
  const home = await fetchText(origin + "/");
  if (home.status !== 200) {
    throw new Error(`GET ${origin}/ respondeu HTTP ${home.status}`);
  }
  const queue = [];
  const seen = new Set();
  const enqueue = (ref) => {
    const url = new URL(ref, origin).toString();
    if (!url.startsWith(origin) || seen.has(url) || !url.endsWith(".js")) return;
    seen.add(url);
    queue.push(url);
  };
  for (const m of home.text.matchAll(/<script[^>]+src="([^"]+)"/g)) enqueue(m[1]);
  for (const m of home.text.matchAll(/<link[^>]+href="([^"]+\.js)"/g)) enqueue(m[1]);

  const texts = [];
  let totalBytes = 0;
  while (queue.length > 0 && texts.length < maxFiles && totalBytes < maxBytes) {
    const url = queue.shift();
    let res;
    try {
      res = await fetchText(url);
    } catch {
      continue; // chunk inalcançável não é o objeto do portão; o marcador decide
    }
    if (res.status !== 200) continue;
    totalBytes += res.text.length;
    texts.push({ name: url.slice(origin.length), text: res.text });
    for (const m of res.text.matchAll(/assets\/[A-Za-z0-9_.\-]+\.js/g)) enqueue("/" + m[0]);
  }
  return texts;
}

async function rpc(baseUrl, key, fn, args) {
  const response = await fetch(`${baseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(20000),
  });
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* json fica null; o chamador trata */
  }
  return { status: response.status, json };
}

const pageArgs = (cursor) => ({
  p_category: null,
  p_franchise: null,
  p_folder: null,
  p_character_id: null,
  p_attribute_id: null,
  p_query: null,
  p_global: false,
  p_limit: PAGE_LIMIT,
  p_cursor: cursor,
});

/** Mini-matriz viva pós-deploy. Devolve [{name, ok, detail}] — nunca lança por afirmação. */
export async function liveCatalogProof(origin, bundleTexts) {
  const checks = [];
  const push = (name, ok, detail) => checks.push({ name, ok, detail });

  const joined = bundleTexts.map((t) => t.text).join("\n");
  const supabaseUrl = /https:\/\/[a-z0-9]+\.supabase\.co/.exec(joined)?.[0] ?? null;
  const publishableKey = /sb_publishable_[A-Za-z0-9_-]+/.exec(joined)?.[0] ?? null;
  if (!supabaseUrl || !publishableKey) {
    push("rpc-endpoint-no-bundle", false, "URL do Supabase ou chave publicável não encontradas no bundle servido");
    return checks;
  }
  push("rpc-endpoint-no-bundle", true, supabaseUrl);

  // Página 1 começando em org-*
  const p1 = await rpc(supabaseUrl, publishableKey, "public_catalog_page", pageArgs(null));
  const items1 = p1.json?.items;
  if (p1.status !== 200 || !Array.isArray(items1) || items1.length === 0) {
    push("pagina-1-org", false, `public_catalog_page respondeu HTTP ${p1.status} sem items`);
    return checks;
  }
  const first = items1[0];
  const orgOnPage1 = items1.filter((i) => String(i?.id ?? "").startsWith("org-")).length;
  push(
    "pagina-1-org",
    String(first?.id ?? "").startsWith("org-"),
    `primeiro item = ${first?.id} (${first?.slug}); ${orgOnPage1}/${items1.length} org-* na página 1`,
  );

  // Travessia cruzando o item 721 (a fronteira do bug histórico do cursor).
  // A RPC emite o cursor em base64 QUEBRADO com "\n" (a emissão do banco
  // envolve a linha a cada 76 caracteres); o cliente servido normaliza o
  // cursor antes de devolver (correção do gateway pós-D1) — sem isso, a
  // RPC responde o sentinela {"__status": 400}. Este portão faz o mesmo:
  // remove todo whitespace do cursor antes de enviá-lo.
  const normalizeCursor = (c) => (typeof c === "string" ? c.replace(/\s+/g, "") : c);
  const ids = new Set(items1.map((i) => i.id));
  let cursor = p1.json.nextCursor ?? null;
  let pages = 1;
  let traversalError = null;
  while (ids.size <= TRAVERSAL_TARGET && cursor && pages < 40) {
    const page = await rpc(
      supabaseUrl,
      publishableKey,
      "public_catalog_page",
      pageArgs(normalizeCursor(cursor)),
    );
    if (page.status !== 200 || !Array.isArray(page.json?.items)) {
      traversalError =
        `página ${pages + 1}: HTTP ${page.status}` +
        (page.json?.__status !== undefined ? `, sentinela __status=${page.json.__status}` : ", sem items");
      break;
    }
    for (const item of page.json.items) ids.add(item.id);
    cursor = page.json.nextCursor ?? null;
    pages += 1;
  }
  push(
    "travessia-cruza-721",
    !traversalError && ids.size > TRAVERSAL_TARGET,
    traversalError ??
      `${ids.size} itens únicos em ${pages} páginas (alvo: cruzar ${TRAVERSAL_TARGET})`,
  );

  // Ficha org-* pela RPC (a mesma que a página da ficha chama)
  const model = await rpc(supabaseUrl, publishableKey, "public_catalog_model", { p_slug: first.slug });
  const modelId = model.json?.id ?? model.json?.item?.id ?? null;
  push(
    "ficha-org",
    model.status === 200 && modelId === first.id,
    `public_catalog_model(${first.slug}) -> HTTP ${model.status}, id = ${modelId}`,
  );

  // Capa de quarentena SpecialSTL tem que seguir 404 na rota viva
  const q = await fetch(origin + QUARANTINE_COVER_PATH, {
    redirect: "manual",
    signal: AbortSignal.timeout(20000),
  });
  push("quarentena-404", q.status === 404, `GET ${QUARANTINE_COVER_PATH} -> HTTP ${q.status}`);

  return checks;
}

function printScan(scan, label) {
  for (const marker of SUPABASE_BUNDLE_MARKERS) {
    const where = scan.found[marker];
    console.log(
      `  [${where.length ? "OK" : "FALTA"}] marcador ${JSON.stringify(marker)}` +
        (where.length ? ` em ${where.slice(0, 3).join(", ")}${where.length > 3 ? ` (+${where.length - 3})` : ""}` : ""),
    );
  }
  console.log(
    scan.ok
      ? `[PASS] ${label}: bundle carrega o transporte Supabase do catálogo`
      : `[FAIL] ${label}: bundle NÃO carrega o transporte Supabase — fonte presumida = "worker" (catálogo congelado)`,
  );
}

async function main(argv) {
  const [mode, ...rest] = argv;

  if (mode === "pre-build") {
    let value;
    let source;
    const envFileIdx = rest.indexOf("--env-file");
    if (envFileIdx !== -1) {
      const path = rest[envFileIdx + 1];
      if (!path || !existsSync(path)) {
        console.error(`[ERRO] --env-file sem arquivo legível: ${path ?? "(vazio)"}`);
        return 2;
      }
      value = parseEnvFile(readFileSync(path, "utf8")).VITE_CATALOG_SOURCE;
      source = `arquivo ${path}`;
    } else {
      value = process.env.VITE_CATALOG_SOURCE;
      source = "ambiente do processo";
    }
    const verdict = evaluateSourceValue(value);
    console.log(`[catalog-source-gate] pre-build (${source}): ${verdict.reason}`);
    console.log(verdict.ok ? "[PASS] ambiente de build autorizado pra fonte supabase" : "[FAIL] NÃO BUILDAR/DEPLOYAR: a fonte do catálogo não é supabase");
    return verdict.ok ? 0 : 1;
  }

  if (mode === "bundle") {
    if (rest.length === 0) {
      console.error("[ERRO] uso: catalog-source-gate.mjs bundle <dir-ou-arquivo.js> [...]");
      return 2;
    }
    const files = [];
    for (const target of rest) {
      if (!existsSync(target)) {
        console.error(`[ERRO] caminho inexistente: ${target}`);
        return 2;
      }
      collectJsFiles(resolve(target), files);
    }
    if (files.length === 0) {
      console.error("[ERRO] nenhum arquivo .js encontrado nos caminhos dados");
      return 2;
    }
    const texts = files.map((f) => ({ name: f, text: readFileSync(f, "utf8") }));
    console.log(`[catalog-source-gate] bundle: ${files.length} arquivo(s) .js varridos`);
    const scan = scanBundleTexts(texts);
    printScan(scan, "bundle local");
    return scan.ok ? 0 : 1;
  }

  if (mode === "live") {
    const origin = (rest[0] ?? DEFAULT_ORIGIN).replace(/\/+$/, "");
    console.log(`[catalog-source-gate] live: rastejando o bundle servido por ${origin}`);
    let texts;
    try {
      texts = await crawlServedBundle(origin);
    } catch (error) {
      console.error(`[ERRO] não foi possível baixar a origem: ${error.message}`);
      return 2;
    }
    if (texts.length === 0) {
      console.error("[ERRO] nenhum chunk JS servido foi baixado");
      return 2;
    }
    console.log(`[catalog-source-gate] ${texts.length} chunk(s) JS baixados`);
    const scan = scanBundleTexts(texts);
    printScan(scan, "bundle servido");
    if (!scan.ok) return 1;

    console.log("[catalog-source-gate] mini-matriz viva pós-deploy:");
    let checks;
    try {
      checks = await liveCatalogProof(origin, texts);
    } catch (error) {
      console.error(`[ERRO] a prova viva não completou: ${error.message}`);
      return 2;
    }
    let allOk = true;
    for (const check of checks) {
      console.log(`  [${check.ok ? "PASS" : "FAIL"}] ${check.name}: ${check.detail}`);
      if (!check.ok) allOk = false;
    }
    console.log(allOk ? "[PASS] prova viva: o catálogo no ar é o do Supabase (23.318)" : "[FAIL] prova viva reprovou — investigar antes de declarar o deploy bom");
    return allOk ? 0 : 1;
  }

  console.error(
    "[ERRO] uso:\n" +
      "  node catalog-source-gate.mjs pre-build [--env-file <path>]\n" +
      "  node catalog-source-gate.mjs bundle <dir-ou-arquivo.js> [...]\n" +
      "  node catalog-source-gate.mjs live [origem]",
  );
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
