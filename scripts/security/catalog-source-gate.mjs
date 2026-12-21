/**
 * Catalog source gate — trava a fonte do catálogo público no release.
 *
 * A FONTE GOVERNANTE HOJE É O WORKER (Fase 4B do plano Cloudflare,
 * decisão registrada no prep ONDA2-CF-FASE4B-PREP, 2026-12-20). Este
 * portão nasceu em 2026-12-15 apontado pro Supabase, contra o risco real
 * da época (SITE-CATALOGO-FALLBACK-AUDITORIA): a escolha do provedor do
 * catálogo público é uma constante de compilação,
 *
 *   src/config/canonical-catalog-endpoint.ts
 *     export const CATALOG_SOURCE =
 *       import.meta.env.VITE_CATALOG_SOURCE === "supabase" ? "supabase" : "worker";
 *
 * e qualquer valor diferente da string exata "supabase" — inclusive a
 * variável AUSENTE — publicava o catálogo do Worker no lugar do do
 * Supabase, em silêncio. A Fase 4B virou a fonte governante pro Worker
 * (dados no D1, servidos pelo Worker novo da conta da loja — não o
 * Worker congelado de 2026-12-15); este PR re-aponta o portão pra nova
 * fonte, no mesmo espírito com que ele foi criado: a troca silenciosa
 * continua impossível, agora nos dois sentidos. Um build que volte a
 * carregar o transporte Supabase, ou um ambiente de build que não
 * declare expressamente a fonte governante, reprova fechado.
 *
 * OS MARCADORES (por que eles provam o que provam):
 *
 * - O transporte Supabase (`createSupabasePublicCatalogGateway` +
 *   `supabaseCatalogRoute`, em `public-catalog-gateway.ts`) só é
 *   alcançável pelo ramo "supabase" do provider
 *   (`catalog-gateway-provider.ts`) — medido na fonte: nenhum outro
 *   módulo importa a factory. Num build "worker", CATALOG_SOURCE dobra
 *   pra constante "worker", o ramo morre e o transporte inteiro é
 *   removido pelo tree-shaking: somem os literais de fio dele,
 *   `public_catalog_page` e `/rest/v1/rpc/` (a URL é montada como
 *   `${url}/rest/v1/rpc/${fn}`; minificação renomeia identificadores,
 *   nunca literais de string). PRESENÇA de qualquer um dos dois =
 *   o bundle carrega o transporte Supabase = FAIL.
 * - Não existe literal positivo exclusivo do transporte Worker: a
 *   factory dele (`createPublicCatalogGateway`) é importada por outras
 *   superfícies nos DOIS modos (showcase, pastas, relacionados, revisão
 *   admin, assinaturas), então ela nunca sai do bundle. A prova positiva
 *   é a presença das strings de fio do gateway compartilhado —
 *   `api/catalog` e `catalog_request_failed_` — que só existem num
 *   bundle que embarca o gateway do catálogo. AUSÊNCIA delas = o
 *   bundle nem é o do catálogo = FAIL. Presença delas + ausência do
 *   transporte Supabase = o bundle lê do Worker.
 * - As strings finais se fixam contra um build real em modo worker
 *   (lacuna L-4B-2 do prep da 4B): a fixture sintética
 *   (`fixtures/worker-bundle.fixture.js`) é a amostra de partida, e a
 *   prova do PR registra a saída dos três modos sobre o build real.
 *
 * MODOS:
 *   pre-build [--env-file <path>]
 *       Afirma que o ambiente de build carrega VITE_CATALOG_SOURCE=worker
 *       exatamente. Sem --env-file, lê process.env (comparação crua,
 *       igual à do código). Com --env-file, lê o arquivo (parsing tipo
 *       dotenv: trim + remoção de aspas envolventes, como o Vite faria).
 *       A ausência REPROVA: a fonte governante se declara, nunca se
 *       presume — é isso que torna a troca silenciosa impossível.
 *   bundle <dir-ou-arquivo.js> [...]
 *       Varre os .js dados (diretórios recursivamente) à procura dos
 *       marcadores: exige as strings do gateway e veda as do transporte
 *       Supabase.
 *   live [origem]
 *       Pós-deploy: baixa o HTML da origem (padrão
 *       https://tonartstudio.com.br), rasteja os chunks JS servidos
 *       (imports dinâmicos incluídos), aplica a mesma afirmação do modo
 *       bundle sobre o bundle SERVIDO e roda a mini-matriz viva contra
 *       as rotas do Worker pela base canônica same-origin
 *       (`<origem>/catalogo-api/`): categorias com o total consistente,
 *       página 1 do catálogo, travessia de cursor cruzando o item 721,
 *       ficha do primeiro item e capa de quarentena respondendo 404.
 *
 * Exit codes: 0 = portão verde · 1 = afirmação falhou (NÃO publicar /
 * rollback) · 2 = não foi possível verificar (rede/IO/uso — tratar como
 * bloqueio também). Sem dependências; Node >= 18 (fetch global).
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const EXPECTED_SOURCE = "worker";
export const WORKER_BUNDLE_MARKERS = ["api/catalog", "catalog_request_failed_"];
export const FORBIDDEN_BUNDLE_MARKERS = ["public_catalog_page", "/rest/v1/rpc/"];
export const DEFAULT_ORIGIN = "https://tonartstudio.com.br";
export const CATALOG_API_BASE_PATH = "/catalogo-api";
export const QUARANTINE_COVER_PATH =
  "/catalogo-api/media/mdl_00e9f012e7d8987802fb/img_1445646460f9adf0a49f/card.webp";
export const TRAVERSAL_TARGET = 721; // a travessia tem que CRUZAR este item
export const PAGE_LIMIT = 60; // o mesmo limit que a página /modelos usa

/** A comparação do portão é a do código: igualdade exata com a fonte governante. */
export function evaluateSourceValue(value) {
  if (value === undefined || value === null) {
    return {
      ok: false,
      reason:
        "VITE_CATALOG_SOURCE ausente (a fonte governante \"worker\" precisa ser declarada expressamente)",
    };
  }
  if (value !== EXPECTED_SOURCE) {
    return {
      ok: false,
      reason: `VITE_CATALOG_SOURCE=${JSON.stringify(value)} ≠ "worker" exato (a fonte governante pós-4B é o Worker)`,
    };
  }
  return { ok: true, reason: "VITE_CATALOG_SOURCE=worker" };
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
 * Afirmação sobre um conjunto de textos de bundle: as strings do gateway
 * do catálogo precisam estar presentes E nenhum marcador do transporte
 * Supabase pode estar presente.
 * texts: [{ name, text }]
 */
export function scanBundleTexts(texts) {
  const found = {};
  for (const marker of WORKER_BUNDLE_MARKERS) found[marker] = [];
  const forbiddenFound = {};
  for (const marker of FORBIDDEN_BUNDLE_MARKERS) forbiddenFound[marker] = [];
  for (const { name, text } of texts) {
    for (const marker of WORKER_BUNDLE_MARKERS) {
      if (text.includes(marker)) found[marker].push(name);
    }
    for (const marker of FORBIDDEN_BUNDLE_MARKERS) {
      if (text.includes(marker)) forbiddenFound[marker].push(name);
    }
  }
  const missing = WORKER_BUNDLE_MARKERS.filter((m) => found[m].length === 0);
  const forbidden = FORBIDDEN_BUNDLE_MARKERS.filter(
    (m) => forbiddenFound[m].length > 0,
  );
  return {
    ok: missing.length === 0 && forbidden.length === 0,
    found,
    missing,
    forbiddenFound,
    forbidden,
  };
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

async function fetchJson(url, timeoutMs = 20000) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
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

/** Mini-matriz viva pós-deploy, contra as rotas do Worker pela base same-origin. Devolve [{name, ok, detail}] — nunca lança por afirmação. */
export async function liveCatalogProof(origin) {
  const checks = [];
  const push = (name, ok, detail) => checks.push({ name, ok, detail });
  const apiBase = `${origin}${CATALOG_API_BASE_PATH}`;

  // Categorias: o item "all" carrega o total publicado, e o total é a
  // soma das contagens das categorias (é assim que o Worker o constrói:
  // handlers/taxonomy.js do catalogo-worker). Consistência interna +
  // total acima do alvo da travessia = a rota serve a massa de verdade.
  const cats = await fetchJson(`${apiBase}/api/categories`);
  const catItems = cats.json?.items;
  if (cats.status !== 200 || !Array.isArray(catItems) || catItems.length === 0) {
    push("categorias-total", false, `GET api/categories respondeu HTTP ${cats.status} sem items`);
    return checks;
  }
  const allItem = catItems.find((i) => i?.id === "all");
  const sumOthers = catItems
    .filter((i) => i?.id !== "all")
    .reduce((acc, i) => acc + (typeof i?.count === "number" ? i.count : NaN), 0);
  push(
    "categorias-total",
    !!allItem && allItem.count === sumOthers && allItem.count > TRAVERSAL_TARGET,
    allItem
      ? `all = ${allItem.count} (soma das ${catItems.length - 1} categorias = ${sumOthers})`
      : "item \"all\" ausente na resposta de api/categories",
  );

  // Página 1 do catálogo pela rota do Worker
  const p1 = await fetchJson(`${apiBase}/api/catalog?limit=${PAGE_LIMIT}`);
  const items1 = p1.json?.items;
  if (p1.status !== 200 || !Array.isArray(items1) || items1.length === 0) {
    push("pagina-1-worker", false, `GET api/catalog respondeu HTTP ${p1.status} sem items`);
    return checks;
  }
  const first = items1[0];
  push(
    "pagina-1-worker",
    !!first?.id && !!first?.slug,
    `primeiro item = ${first?.id} (${first?.slug}); ${items1.length} itens na página 1`,
  );

  // Travessia cruzando o item 721 (a fronteira do bug histórico do
  // cursor). O cursor do Worker é opaco; o cliente servido o normaliza
  // removendo whitespace antes de devolver — este portão faz o mesmo.
  const normalizeCursor = (c) => (typeof c === "string" ? c.replace(/\s+/g, "") : c);
  const ids = new Set(items1.map((i) => i.id));
  let cursor = p1.json.nextCursor ?? null;
  let pages = 1;
  let traversalError = null;
  while (ids.size <= TRAVERSAL_TARGET && cursor && pages < 40) {
    const page = await fetchJson(
      `${apiBase}/api/catalog?limit=${PAGE_LIMIT}&cursor=${encodeURIComponent(normalizeCursor(cursor))}`,
    );
    if (page.status !== 200 || !Array.isArray(page.json?.items)) {
      traversalError = `página ${pages + 1}: HTTP ${page.status}, sem items`;
      break;
    }
    if (page.json.items.length === 0) {
      traversalError = `página ${pages + 1}: vazia com cursor pendente`;
      break;
    }
    for (const item of page.json.items) ids.add(item.id);
    const next = page.json.nextCursor ?? null;
    if (next !== null && normalizeCursor(next) === normalizeCursor(cursor)) {
      traversalError = `página ${pages + 1}: cursor não avançou`;
      break;
    }
    cursor = next;
    pages += 1;
  }
  push(
    "travessia-cruza-721",
    !traversalError && ids.size > TRAVERSAL_TARGET,
    traversalError ??
      `${ids.size} itens únicos em ${pages} páginas (alvo: cruzar ${TRAVERSAL_TARGET})`,
  );

  // Ficha do primeiro item pela rota do Worker
  const model = await fetchJson(
    `${apiBase}/api/models/${encodeURIComponent(first.slug)}`,
  );
  const modelId = model.json?.id ?? null;
  push(
    "ficha-worker",
    model.status === 200 && modelId === first.id,
    `GET api/models/${first.slug} -> HTTP ${model.status}, id = ${modelId}`,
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
  for (const marker of WORKER_BUNDLE_MARKERS) {
    const where = scan.found[marker];
    console.log(
      `  [${where.length ? "OK" : "FALTA"}] marcador do gateway ${JSON.stringify(marker)}` +
        (where.length ? ` em ${where.slice(0, 3).join(", ")}${where.length > 3 ? ` (+${where.length - 3})` : ""}` : ""),
    );
  }
  for (const marker of FORBIDDEN_BUNDLE_MARKERS) {
    const where = scan.forbiddenFound[marker];
    console.log(
      `  [${where.length ? "PROIBIDO" : "OK"}] marcador do transporte Supabase ${JSON.stringify(marker)}` +
        (where.length ? ` presente em ${where.slice(0, 3).join(", ")}${where.length > 3 ? ` (+${where.length - 3})` : ""}` : " ausente"),
    );
  }
  console.log(
    scan.ok
      ? `[PASS] ${label}: bundle carrega o gateway do catálogo SEM o transporte Supabase — fonte = "worker"`
      : `[FAIL] ${label}: bundle NÃO é um build "worker" limpo (marcador do gateway faltando ou transporte Supabase presente)`,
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
    console.log(verdict.ok ? "[PASS] ambiente de build autorizado pra fonte worker" : "[FAIL] NÃO BUILDAR/DEPLOYAR: a fonte do catálogo não é a governante (worker)");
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
      checks = await liveCatalogProof(origin);
    } catch (error) {
      console.error(`[ERRO] a prova viva não completou: ${error.message}`);
      return 2;
    }
    let allOk = true;
    for (const check of checks) {
      console.log(`  [${check.ok ? "PASS" : "FAIL"}] ${check.name}: ${check.detail}`);
      if (!check.ok) allOk = false;
    }
    console.log(allOk ? "[PASS] prova viva: o catálogo no ar é o do Worker (D1)" : "[FAIL] prova viva reprovou — investigar antes de declarar o deploy bom");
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
