import { isRestrictedCatalogMediaPath } from "../scripts/security/catalog-public-media-approval-policy.mjs";

// Per-character HTML shell for /modelos/personagem/:slug (SEO casca fix,
// the D2/D3 half of SITE-SEO-PROVA-2026-12-22).
//
// The character pages shipped with the grouped catalog (#284) but were
// born outside SEO: no sitemap leg (the generator fix lives in
// scripts/seo/generate-catalog-sitemap.mjs) and no server shell — the
// route fell into the SPA catch-all, so crawlers and link previews saw
// the generic home head for all 12,528 character pages, with one shared
// meta description.
//
// This function mirrors api/modelo-shell.js exactly. The route is
// anchored on the REPRESENTATIVE model's slug (the same anchor the SPA
// page itself uses): vercel.json rewrites /modelos/personagem/:slug
// here BEFORE the SPA catch-all. It reads the representative through
// the same public RPC the model shell uses (public_catalog_model,
// publishable key), then the group's own count through
// public_catalog_character_models — the two reads the SPA page itself
// performs — and injects the character's own title, per-character
// description, canonical, Open Graph/Twitter and JSON-LD into the built
// shell's <head>. The SPA boots exactly as before and renders the same
// values client-side (the character page builds the identical
// description sentence from the same data), so served and rendered
// metadata agree by construction.
//
//   character found -> 200, shell + the character's meta, short CDN TTL
//   no such group   -> 404, shell (the SPA renders its own not-found
//                      state) — a real status, no soft-404
//   catalog unreadable (network error, non-200, unconfigured)
//                   -> 200, the plain shell: today's behavior is the
//                      floor, never a new outage. Failures are logged
//                      with their status only — no slug, no key, no
//                      character identity in logs.

const CANONICAL_ORIGIN = "https://tonartstudio.com.br";
const BRAND_NAME = "TONART Studio";
const NOT_FOUND_TITLE = "Personagem não encontrado — TONART Studio";
// Same bound the model shell applies: 5 minutes of edge freshness
// absorb crawler bursts without another catalog read; browsers always
// revalidate the shell itself.
const CHARACTER_EDGE_TTL = "public, s-maxage=300, stale-while-revalidate=60";
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,239}$/;

/**
 * Same public-read resolution as the model shell and the release
 * sitemap generator: Supabase URL + publishable key, never a service
 * key. Returns null when unconfigured so the caller degrades to the
 * plain shell instead of guessing an endpoint.
 */
export function resolvePersonagemShellConfig(env = process.env) {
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
 * CatalogTaxonomy.tsx) and of catalogCharacterName, the SPA's own display
 * rules — including the one editorial special case.
 */
export function characterDisplayName(model) {
  if (model.slug === "a-mascara-a-mascara") return "O Máscara";
  // A página junta versões: vale o nome do personagem, não o da peça.
  if (model.character_name) return model.character_name;
  if (!isProvisionalCatalogName(model.name)) return model.name;
  return "Referência do acervo";
}

/**
 * Absolute public URL for the representative's cover, or null when the
 * cover may not be published as this page's social image. Identical
 * copy of the mirror in api/modelo-shell.js (modelCoverUrl): same
 * gateway encoding validation, same server-boundary media policy — a
 * key the catalog proxy would refuse never becomes an og:image.
 */
export function characterCoverUrl(coverStorageKey) {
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

/**
 * The per-character description (the D3 fix): name, franchise and the
 * group's real model count, in the same sentence the SPA character page
 * renders from the same data — served and rendered agree by
 * construction.
 */
export function buildCharacterDescription(displayName, franchise, modelCount) {
  const count =
    modelCount === 1 ? "1 modelo" : modelCount + " modelos";
  return (
    "Modelos de " +
    displayName +
    " (" +
    franchise +
    "): " +
    count +
    " do acervo TONART Studio — cada modelo é uma referência distinta, com a sua própria galeria."
  );
}

/** The values the served shell must carry for one character group. */
export function buildCharacterView(model, modelCount) {
  const displayName = characterDisplayName(model);
  const description = buildCharacterDescription(
    displayName,
    model.franchise,
    modelCount,
  );
  const imageUrl = characterCoverUrl(model.cover_storage_key);
  const canonicalUrl =
    CANONICAL_ORIGIN + "/modelos/personagem/" + model.slug;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Modelos de " + displayName,
    description,
    url: canonicalUrl,
    isPartOf: {
      "@type": "WebSite",
      name: BRAND_NAME,
      url: CANONICAL_ORIGIN,
    },
  };
  if (imageUrl) jsonLd.image = [imageUrl];
  return {
    displayName,
    title: "Modelos de " + displayName + " — " + BRAND_NAME,
    // SEOHead truncates meta descriptions at 160 chars; the served
    // shell matches the rendered one.
    description: description.slice(0, 160),
    canonicalUrl,
    imageUrl,
    jsonLd,
  };
}

function escapeHtmlAttribute(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function replaceMetaContent(html, attribute, key, value) {
  const pattern = new RegExp(
    "(<meta\\s+" + attribute + '="' + key + '"\\s+content=")[^"]*(")',
  );
  if (!pattern.test(html)) {
    throw new Error("character_shell_missing_meta_" + key);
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
 * Injects one character's metadata into the built shell. Pure string
 * surgery on anchors the build guarantees (source index.html +
 * generate-og-image.mjs): any missing anchor throws, and the caller
 * degrades to the plain shell rather than serving a half-edited head.
 * Same surgery as the model shell, except og:type is "website" (a
 * character page is a listing, not a product) and the generic
 * og:image's type/width/height are removed when the representative's
 * cover takes over, exactly as there.
 */
export function injectCharacterMeta(html, view) {
  let out = html;
  if (!/<title>[^<]*<\/title>/.test(out)) {
    throw new Error("character_shell_missing_title");
  }
  out = out.replace(
    /<title>[^<]*<\/title>/,
    "<title>" + escapeHtmlAttribute(view.title) + "</title>",
  );
  out = replaceMetaContent(out, "name", "description", view.description);
  out = replaceMetaContent(out, "property", "og:title", view.title);
  out = replaceMetaContent(out, "property", "og:description", view.description);
  out = replaceMetaContent(out, "property", "og:type", "website");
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
  if (!out.includes("</head>")) throw new Error("character_shell_missing_head");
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
    // Browsers always revalidate the shell (same posture as the model
    // shell); freshness lives only in the CDN layer below.
    "Cache-Control": "no-store",
  });
  if (edgeCacheControl) {
    headers.set("Vercel-CDN-Cache-Control", edgeCacheControl);
  }
  return new Response(body, { status, headers });
}

async function readPublicRpc(fetcher, config, fn, body) {
  const response = await fetcher(config.base + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      apikey: config.publishableKey,
      Authorization: "Bearer " + config.publishableKey,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("catalog_rpc_failed");
  return response.json();
}

/**
 * Pure request handler (Fetch API in/out, dependencies injected) — the
 * same testable shape as the model shell. `readShell` returns the built
 * dist/index.html; `config` comes from resolvePersonagemShellConfig().
 */
export async function handleCharacterShellRequest(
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
    console.warn("[tonart-personagem-shell] catalog read not configured");
    return htmlResponse(200, shell);
  }
  let model = null;
  let rpcStatus = 0;
  try {
    const data = await readPublicRpc(fetcher, config, "public_catalog_model", {
      p_slug: slug,
    });
    if (data === null) {
      model = null;
    } else if (
      typeof data === "object" &&
      !Array.isArray(data) &&
      typeof data.slug === "string" &&
      typeof data.name === "string" &&
      typeof data.franchise === "string" &&
      typeof data.franchise_slug === "string" &&
      !("__status" in data)
    ) {
      model = data;
    } else {
      throw new Error("catalog_rpc_unexpected");
    }
  } catch {
    // Log the status only — never the slug or the key.
    console.warn("[tonart-personagem-shell] catalog read failed", {
      status: rpcStatus,
    });
    return htmlResponse(200, shell);
  }
  if (!model) {
    return htmlResponse(404, withNotFoundTitle(shell));
  }
  // The group's own count, from the same RPC the SPA page lists the
  // character's models through. A group that resolves to zero public
  // models is not a public character page: real 404, like the model
  // shell. A failed read degrades to the plain shell instead.
  let modelCount = null;
  try {
    const page = await readPublicRpc(
      fetcher,
      config,
      "public_catalog_character_models",
      {
        p_name: model.character_name || model.name,
        p_franchise: model.franchise_slug,
        p_limit: 1,
      },
    );
    if (
      page !== null &&
      typeof page === "object" &&
      !Array.isArray(page) &&
      !("__status" in page) &&
      Number.isInteger(page.totalModels) &&
      page.totalModels >= 0
    ) {
      modelCount = page.totalModels;
    } else if (page !== null && typeof page === "object" && "__status" in page) {
      return htmlResponse(404, withNotFoundTitle(shell));
    } else {
      throw new Error("catalog_rpc_unexpected");
    }
  } catch {
    console.warn("[tonart-personagem-shell] character read failed");
    return htmlResponse(200, shell);
  }
  if (modelCount === 0) {
    return htmlResponse(404, withNotFoundTitle(shell));
  }
  try {
    return htmlResponse(
      200,
      injectCharacterMeta(shell, buildCharacterView(model, modelCount)),
      CHARACTER_EDGE_TTL,
    );
  } catch {
    console.warn("[tonart-personagem-shell] meta injection failed");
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

// Vercel is the public site and this function owns only the character
// route's served head; the catalog data still comes from the public
// RPCs and the shell from the one build. No parallel data layer.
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
    const response = await handleCharacterShellRequest(new Request(url), {
      fetcher: fetch,
      config: resolvePersonagemShellConfig(),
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
