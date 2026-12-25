import { isRestrictedCatalogMediaPath } from "../scripts/security/catalog-public-media-approval-policy.mjs";

// Per-model HTML shell for /modelos/:slug (SEO casca fix).
//
// The site is a pure SPA: the Vercel catch-all rewrite serves the same
// dist/index.html for every route, so crawlers and link previews saw one
// generic title/description/og:image for all 23k+ model pages and a 200
// for slugs that do not exist (audit SITE-SAUDE-PRODUCAO-2026-12-17, A1/A2).
//
// This function is the smallest honest serving layer for that one route:
// vercel.json rewrites /modelos/:slug here BEFORE the SPA catch-all. It
// reads the model through the same public RPC the SPA itself uses
// (public_catalog_model, publishable key — the exact read the release
// sitemap generator already performs), injects the model's own
// title/description/Open Graph/Twitter/canonical/JSON-LD into the built
// shell's <head>, and returns the shell otherwise untouched: the SPA
// boots exactly as before and re-renders the same values client-side
// (SEOHead), so served and rendered metadata agree by construction.
//
//   model found    -> 200, shell + the model's meta, short CDN TTL
//   model missing  -> 404, shell (the SPA renders its own not-found
//                     state) — a real status, no more soft-404
//   catalog unreadable (network error, non-200, unconfigured)
//                  -> 200, the plain shell: today's behavior is the
//                     floor, never a new outage. The failure is logged
//                     with its status only — no slug, no key, no model
//                     identity in logs.

const CANONICAL_ORIGIN = "https://tonartstudio.com.br";
const BRAND_NAME = "TONART Studio";
const FALLBACK_DESCRIPTION =
  "Ficha do modelo publicado no catálogo TONART Studio.";
const NOT_FOUND_TITLE = "Modelo não encontrado — TONART Studio";
// Same bound the catalogo-proxy applies to anonymous public model
// metadata: 5 minutes of edge freshness absorb crawler bursts without
// another catalog read; browsers always revalidate the shell itself.
const MODEL_EDGE_TTL = "public, s-maxage=300, stale-while-revalidate=60";
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,239}$/;

/**
 * Same public-read resolution as the release sitemap generator
 * (scripts/seo/generate-catalog-sitemap.mjs): Supabase URL + publishable
 * key, never a service key. Returns null when unconfigured so the caller
 * degrades to the plain shell instead of guessing an endpoint.
 */
export function resolveModelShellConfig(env = process.env) {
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
    return null;
  }
  if (parsed.protocol !== "https:" || !publishableKey) return null;
  return { base: url.replace(/\/+$/, ""), publishableKey };
}

/** Mirror of isProvisionalCatalogName (CatalogTaxonomy.tsx). */
function isProvisionalCatalogName(name) {
  const normalized = String(name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("pt-BR");
  if (!normalized) return true;
  if (/^[\s\-\u2014\u2013_.,;:()[\]]*$/.test(normalized)) return true;
  return (
    normalized.includes("a confirmar") ||
    normalized.includes("a definir") ||
    normalized.includes("provisorio") ||
    normalized.includes("sem nome")
  );
}

/**
 * Mirror of catalogModelDisplayName (src/components/catalog/
 * CatalogTaxonomy.tsx), the SPA's own display rule — including its one
 * editorial special case. That module is the source of truth; if it
 * gains another case, this mirror and its pinning test change with it.
 * The shell payload carries no character/franchise fields, so a
 * provisional working name falls back to the generic label here.
 */
export function modelDisplayName(model) {
  if (model.slug === "a-mascara-a-mascara") return "O Máscara";
  if (!isProvisionalCatalogName(model.name)) return model.name;
  return "Referência do acervo";
}

function escapeHtmlAttribute(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Absolute public URL for a model's cover, or null when the cover may
 * not be published as this page's social image. Mirrors the client
 * gateway's encodeCatalogMediaRoute validation and applies the same
 * server-boundary policy the catalogo proxy enforces on the media
 * bytes themselves (catalog-public-media-approval-policy.mjs): a key
 * the proxy would refuse — SpecialSTL quarantine, malformed identity —
 * never becomes an og:image. Media is served first-party through
 * <canonical origin>/catalogo-api/, the SPA's canonical media base.
 */
export function modelCoverUrl(coverStorageKey) {
  if (typeof coverStorageKey !== "string") return null;
  if (!coverStorageKey.startsWith("media/")) return null;
  if (isRestrictedCatalogMediaPath(coverStorageKey)) return null;
  const segments = coverStorageKey.split("/");
  if (segments.length < 2 || segments.length > 17) return null;
  if (
    segments
      .slice(1)
      .some(
        (part) =>
          !part ||
          part === "." ||
          part === ".." ||
          /[:?#%\\]/.test(part) ||
          Array.from(part).some(
            (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
          ),
      )
  ) {
    return null;
  }
  try {
    const encoded = segments.map((part) =>
      encodeURIComponent(part).replace(
        /[!'()*]/g,
        (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase(),
      ),
    );
    if (encoded.some((part) => part.length > 256)) return null;
    return CANONICAL_ORIGIN + "/catalogo-api/" + encoded.join("/");
  } catch {
    return null;
  }
}

/** The values the served shell must carry for one model. */
export function buildModelView(model) {
  const displayName = modelDisplayName(model);
  const rawDescription =
    typeof model.description === "string" && model.description.trim()
      ? model.description
      : FALLBACK_DESCRIPTION;
  const imageUrl = modelCoverUrl(model.cover_storage_key);
  const canonicalUrl = CANONICAL_ORIGIN + "/modelos/" + model.slug;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: displayName,
    description: rawDescription,
    url: canonicalUrl,
    brand: { "@type": "Brand", name: BRAND_NAME },
  };
  if (imageUrl) jsonLd.image = [imageUrl];
  if (typeof model.category === "string" && model.category) {
    jsonLd.category = model.category;
  }
  // No "offers": the public catalog publishes no price for a model
  // (quotes are per-request), so the structured data must not invent one.
  return {
    displayName,
    title: displayName + " — " + BRAND_NAME,
    // SEOHead truncates meta descriptions at 160 chars; the served
    // shell matches the rendered one.
    description: rawDescription.slice(0, 160),
    canonicalUrl,
    imageUrl,
    jsonLd,
  };
}

function replaceMetaContent(html, attribute, key, value) {
  const pattern = new RegExp(
    "(<meta\\s+" + attribute + '="' + key + '"\\s+content=")[^"]*(")',
  );
  if (!pattern.test(html)) {
    throw new Error("model_shell_missing_meta_" + key);
  }
  return html.replace(pattern, "$1" + escapeHtmlAttribute(value) + "$2");
}

function removeMetaTag(html, property) {
  const pattern = new RegExp(
    '\\s*<meta\\s+property="' + property + '"\\s+content="[^"]*"\\s*/>',
  );
  return html.replace(pattern, "");
}

/**
 * Injects one model's metadata into the built shell. Pure string
 * surgery on anchors the build guarantees (source index.html +
 * generate-og-image.mjs): any missing anchor throws, and the caller
 * degrades to the plain shell rather than serving a half-edited head.
 * The generic og:image block's type/width/height describe the generic
 * 1200x630 PNG only; when the model's own cover takes over, those three
 * tags are removed instead of misdescribing the cover.
 */
export function injectModelMeta(html, view) {
  let out = html;
  if (!/<title>[^<]*<\/title>/.test(out)) {
    throw new Error("model_shell_missing_title");
  }
  out = out.replace(
    /<title>[^<]*<\/title>/,
    "<title>" + escapeHtmlAttribute(view.title) + "</title>",
  );
  out = replaceMetaContent(out, "name", "description", view.description);
  out = replaceMetaContent(out, "property", "og:title", view.title);
  out = replaceMetaContent(out, "property", "og:description", view.description);
  out = replaceMetaContent(out, "property", "og:type", "product");
  out = replaceMetaContent(out, "name", "twitter:card", "summary_large_image");
  out = replaceMetaContent(out, "name", "twitter:title", view.title);
  out = replaceMetaContent(out, "name", "twitter:description", view.description);
  if (view.imageUrl) {
    out = replaceMetaContent(out, "property", "og:image", view.imageUrl);
    out = replaceMetaContent(out, "property", "og:image:secure_url", view.imageUrl);
    out = replaceMetaContent(out, "property", "og:image:alt", view.displayName);
    out = replaceMetaContent(out, "name", "twitter:image", view.imageUrl);
    out = replaceMetaContent(out, "name", "twitter:image:alt", view.displayName);
    out = removeMetaTag(out, "og:image:type");
    out = removeMetaTag(out, "og:image:width");
    out = removeMetaTag(out, "og:image:height");
  }
  if (!out.includes("</head>")) throw new Error("model_shell_missing_head");
  const jsonLdJson = JSON.stringify(view.jsonLd).replaceAll("</", "<\\/");
  const extra = [
    '    <link rel="canonical" href="' + escapeHtmlAttribute(view.canonicalUrl) + '" />',
    '    <meta property="og:url" content="' + escapeHtmlAttribute(view.canonicalUrl) + '" />',
    '    <meta property="og:locale" content="pt_BR" />',
    '    <script type="application/ld+json">' + jsonLdJson + "</script>",
  ].join("\n");
  return out.replace("</head>", extra + "\n  </head>");
}

function withNotFoundTitle(html) {
  return html.replace(
    /<title>[^<]*<\/title>/,
    "<title>" + NOT_FOUND_TITLE + "</title>",
  );
}

function htmlResponse(status, body, edgeCacheControl) {
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    // Browsers always revalidate the shell (same posture as the
    // catalogo proxy); freshness lives only in the CDN layer below.
    "Cache-Control": "no-store",
  });
  if (edgeCacheControl) {
    headers.set("Vercel-CDN-Cache-Control", edgeCacheControl);
  }
  return new Response(body, { status, headers });
}

/**
 * Pure request handler (Fetch API in/out, dependencies injected) — the
 * same testable shape as the catalog Pages proxy. `readShell` returns
 * the built dist/index.html; `config` comes from
 * resolveModelShellConfig().
 */
export async function handleModelShellRequest(
  request,
  { fetcher = fetch, readShell, config } = {},
) {
  const slug = new URL(request.url).searchParams.get("slug") ?? "";
  let shell;
  try {
    shell = await readShell();
  } catch {
    // Without the shell there is nothing honest to serve.
    return new Response("Site unavailable", {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (!SLUG_PATTERN.test(slug)) {
    return htmlResponse(404, withNotFoundTitle(shell));
  }
  if (!config) {
    console.warn("[tonart-modelo-shell] catalog read not configured");
    return htmlResponse(200, shell);
  }
  let model = null;
  let rpcStatus = 0;
  try {
    const response = await fetcher(config.base + "/rest/v1/rpc/public_catalog_model", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        apikey: config.publishableKey,
        Authorization: "Bearer " + config.publishableKey,
      },
      body: JSON.stringify({ p_slug: slug }),
    });
    rpcStatus = response.status;
    if (!response.ok) throw new Error("catalog_rpc_failed");
    const data = await response.json();
    if (data === null) {
      model = null;
    } else if (
      typeof data === "object" &&
      !Array.isArray(data) &&
      typeof data.slug === "string" &&
      typeof data.name === "string" &&
      !("__status" in data)
    ) {
      model = data;
    } else {
      throw new Error("catalog_rpc_unexpected");
    }
  } catch {
    // Log the status only — never the slug or the key.
    console.warn("[tonart-modelo-shell] catalog read failed", {
      status: rpcStatus,
    });
    return htmlResponse(200, shell);
  }
  if (!model) {
    return htmlResponse(404, withNotFoundTitle(shell));
  }
  try {
    return htmlResponse(200, injectModelMeta(shell, buildModelView(model)), MODEL_EDGE_TTL);
  } catch {
    console.warn("[tonart-modelo-shell] meta injection failed");
    return htmlResponse(200, shell);
  }
}

/**
 * The built shell, from the deployment itself: the bundled copy first
 * (vercel.json `functions.includeFiles` ships dist/index.html with this
 * function), the deployment's own static file as fallback. Either way
 * it is the exact bytes the SPA catch-all would have served.
 */
async function readDeploymentShell(requestUrl) {
  try {
    // Só a Vercel chega aqui. Importar no topo impediria a Cloudflare, que usa
    // as funções deste arquivo sem ter disco, de montar o site.
    const { readFile } = process.getBuiltinModule("node:fs/promises");
    return await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  } catch {
    const shellUrl = new URL("/index.html", requestUrl);
    const response = await fetch(shellUrl);
    if (!response.ok) throw new Error("shell_fetch_failed");
    return await response.text();
  }
}

// Vercel is the public site and this function owns only the model
// route's served head; the catalog data still comes from the one public
// RPC and the shell from the one build. No parallel data layer.
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET");
    res.end("Method not allowed");
    return;
  }
  try {
    const host = req.headers?.host || "tonartstudio.com.br";
    const proto = req.headers?.["x-forwarded-proto"] || "https";
    const url = new URL(req.url || "/", proto + "://" + host);
    const response = await handleModelShellRequest(new Request(url), {
      fetcher: fetch,
      config: resolveModelShellConfig(),
      readShell: () => readDeploymentShell(url),
    });
    res.statusCode = response.status;
    response.headers.forEach((value, name) => {
      if (name !== "content-length" && name !== "content-encoding") {
        res.setHeader(name, value);
      }
    });
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.statusCode = 502;
    res.setHeader("Cache-Control", "no-store");
    res.end("Site unavailable");
  }
}
