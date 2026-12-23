/**
 * Vercel production release-gated robots/sitemap for the existing TONART SPA.
 *
 * The static leg (robots + the 8 static routes) never queries the catalog,
 * D1, R2 or any remote network. Only in release mode does this script also
 * run the catalog leg (generate-catalog-sitemap.mjs), which reads the
 * public catalog over Supabase PostgREST with the publishable key and
 * writes the sitemap index and its children into dist/. With the release
 * gate off, the output is byte-for-byte what it has always been: robots
 * disallow, HTML noindex, no sitemap.
 */
import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateCatalogSitemap } from "./generate-catalog-sitemap.mjs";

export const PUBLIC_STATIC_PATHS = Object.freeze([
  "/",
  "/universo",
  "/modelos",
  "/colecoes",
  "/sobre",
  "/contato",
  "/termos",
  "/privacidade",
]);

/**
 * Static pages of the site being published. After the switch to the new
 * identity (VITE_TONART_RANK_SITE), /universo and /sobre redirect, so they
 * leave the sitemap and /como-funciona enters.
 */
export function publicStaticPaths(env = process.env) {
  if (env.VITE_TONART_RANK_SITE !== "true") return PUBLIC_STATIC_PATHS;
  return [
    ...PUBLIC_STATIC_PATHS.filter(
      (path) => path !== "/universo" && path !== "/sobre",
    ),
    "/como-funciona",
  ];
}

export function resolveIndexingRelease(env = process.env) {
  const flag = (env.TONECOS_PUBLIC_INDEXING_RELEASE || "").trim();
  if (flag !== "" && flag !== "false" && flag !== "true") {
    throw new Error("Invalid public indexing release flag");
  }
  if (flag !== "true") return { enabled: false, origin: null };
  // Git metadata gate. This project deploys manually through the Vercel
  // CLI with no git repository connected, so the build environment
  // carries no VERCEL_GIT_* variables at all (proved live in
  // SITE-R5-VERIFICACAO-2026-12-15): ref and SHA both absent is the
  // legitimate manual-production mode and must not block the release.
  // When git metadata IS present it must still prove a production
  // deploy of main: a ref other than "main" blocks, and a commit SHA
  // without its ref is metadata from neither proven mode, so it blocks
  // too. Every other lock below is unchanged.
  const gitRef = (env.VERCEL_GIT_COMMIT_REF || "").trim();
  const gitSha = (env.VERCEL_GIT_COMMIT_SHA || "").trim();
  const gitMetadataBlocksRelease =
    gitRef !== "" ? gitRef !== "main" : gitSha !== "";
  if (
    env.VERCEL !== "1" ||
    env.VERCEL_ENV !== "production" ||
    gitMetadataBlocksRelease ||
    env.VITE_TONECOS_COMMERCIAL_MVP !== "true" ||
    env.VITE_PUBLIC_CATALOG_MVP === "true" ||
    env.VITE_PREVIEW_READ_ONLY === "true"
  ) {
    throw new Error(
      "Indexing may only be released by approved Vercel production main",
    );
  }
  const raw = (env.TONECOS_PUBLIC_ORIGIN || "").trim();
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Missing or invalid explicit TONART production origin");
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "tonartstudio.com.br" ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    raw !== url.origin
  ) {
    throw new Error(
      "Indexing requires the verified canonical TONART HTTPS origin",
    );
  }
  return { enabled: true, origin: url.origin };
}

export function renderSitemap(origin, paths = PUBLIC_STATIC_PATHS) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map(
      (path) => "  <url><loc>" + origin + path + "</loc></url>",
    ),
    "</urlset>",
    "",
  ].join("\n");
}

export function renderRobots(release) {
  if (!release.enabled) {
    return "# TONART Studio: staging/pre-release is not indexable.\nUser-agent: *\nDisallow: /\n";
  }
  return [
    "# TONART Studio — catálogo público",
    "User-agent: *",
    "Allow: /",
    "Disallow: /login",
    "Disallow: /cadastro",
    "Disallow: /registrar",
    "Disallow: /recuperar-senha",
    "Disallow: /minha-conta",
    "Disallow: /perfil/",
    "Disallow: /meus-orcamentos",
    "Disallow: /moedas",
    "Disallow: /wishlist",
    "Disallow: /dashboard",
    "Disallow: /notificacoes",
    "Disallow: /painel-assinante",
    "Disallow: /pedido/",
    "Disallow: /grupos",
    "Disallow: /solicitar-orcamento",
    "Disallow: /migrar-pedido",
    "Disallow: /gestao",
    "Disallow: /admin/",
    "Disallow: /painel",
    "Disallow: /minhas-pecas",
    "Disallow: /assinar",
    "Disallow: /planos",
    "Disallow: /catalogo/em-revisao",
    "Disallow: /catalogo/a-identificar",
    "Disallow: /arcade-lab",
    "Disallow: /pre-lancamento",
    "Disallow: /api/",
    "Disallow: /catalogo-api/",
    "",
    "Sitemap: " + release.origin + "/sitemap.xml",
    "",
  ].join("\n");
}

export function applyIndexHold(html) {
  if (!html.includes("</head>")) throw new Error("Missing HTML head");
  const robots = /<meta\s+name=["']robots["'][^>]*>/i;
  const match = html.match(robots);
  if (match) {
    if (/content=["']noindex,nofollow["']/i.test(match[0])) return html;
    throw new Error("Unexpected existing robots meta");
  }
  return html.replace(
    "</head>",
    '    <meta name="robots" content="noindex,nofollow" />\n  </head>',
  );
}

export function applyIndexRelease(html) {
  if (!html.includes("</head>")) throw new Error("Missing HTML head");
  const robots = /<meta\s+name=["']robots["'][^>]*>/i;
  const match = html.match(robots);
  if (!match) return html;
  if (!/content=["']noindex,nofollow["']/i.test(match[0])) {
    throw new Error("Unexpected existing robots meta");
  }
  // Remove the tag. When it sits alone on its line (the shell's form, and
  // the form applyIndexHold injects), remove the whole line — indentation
  // and trailing newline included — so hold -> release round-trips the
  // shell back to the exact bytes it had without the tag. A foreign
  // robots meta value stays a hard error, exactly like in applyIndexHold.
  const before = html.slice(0, match.index);
  const after = html.slice(match.index + match[0].length);
  const lineStart = before.lastIndexOf("\n") + 1;
  const indent = before.slice(lineStart);
  const newlineEnd = after.indexOf("\n");
  const lineTail = newlineEnd === -1 ? after : after.slice(0, newlineEnd);
  if (/^[ \t]*$/.test(indent) && /^[ \t]*\r?$/.test(lineTail)) {
    return (
      before.slice(0, lineStart) +
      (newlineEnd === -1 ? "" : after.slice(newlineEnd + 1))
    );
  }
  return before + after;
}

export async function generatePublicIndex(env = process.env) {
  const release = resolveIndexingRelease(env);
  const dist = new URL("../../dist/", import.meta.url);
  const htmlFile = new URL("index.html", dist);
  const html = await readFile(htmlFile, "utf8");
  if (!release.enabled) {
    await writeFile(htmlFile, applyIndexHold(html), "utf8");
    await writeFile(new URL("robots.txt", dist), renderRobots(release), "utf8");
    // Remove the sitemap index and any catalog children left in a reused
    // dist folder by an earlier release build. A real build starts from
    // an empty dist (Vite empties it), so this changes nothing there:
    // the hold output stays byte-for-byte what it has always been.
    for (const name of await readdir(dist)) {
      if (/^sitemap.*\.xml$/.test(name)) {
        await rm(new URL(name, dist), { force: true });
      }
    }
    return release;
  }
  await writeFile(htmlFile, applyIndexRelease(html), "utf8");
  await writeFile(new URL("robots.txt", dist), renderRobots(release), "utf8");
  const catalog = await generateCatalogSitemap({
    origin: release.origin,
    env,
    dist,
    staticSitemap: renderSitemap(release.origin, publicStaticPaths(env)),
  });
  return { ...release, catalog };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const release = await generatePublicIndex();
  console.log(
    release.enabled
      ? "TONART public SEO release: catalog indexed from explicit approved origin (" +
          release.catalog.modelCount +
          " models, " +
          release.catalog.categoryCount +
          " categories, " +
          release.catalog.collectionCount +
          " collections, " +
          release.catalog.characterCount +
          " characters)"
      : "TONART preview/pre-release: robots disallow, HTML noindex, no sitemap",
  );
}
