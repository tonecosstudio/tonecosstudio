/**
 * Tests for api/modelo-shell.js — the per-model served shell.
 *
 * The fixture shell is built the way production builds it: the source
 * index.html plus the og:image block generate-og-image.mjs injects at
 * build time. Everything else (RPC, shell read) is injected, so these
 * tests run offline with no Supabase and no build.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  handleModelShellRequest,
  injectModelMeta,
  buildModelView,
  modelCoverUrl,
  modelDisplayName,
  resolveModelShellConfig,
} from "../../api/modelo-shell.js";
import { injectSocialMeta } from "../branding/generate-og-image.mjs";

const ORIGIN = "https://tonartstudio.com.br";
const CONFIG = { base: "https://supabase.test", publishableKey: "test-publishable-key" };

const sourceHtml = await readFile(new URL("../../index.html", import.meta.url), "utf8");
const SHELL = injectSocialMeta(sourceHtml, ORIGIN, {});

const MODEL = {
  id: "mdl_1234567890abcdef1234",
  slug: "zuko-4754",
  name: "Zuko",
  description: "Referência digital do personagem Zuko para escultura colecionável.",
  cover_storage_key: "media/mdl_1234567890abcdef1234/img_0123456789abcdef/card.webp",
  category: "Animes & Desenhos",
  franchise: "Avatar: A Lenda de Aang",
};

function rpcFetcher(models, calls) {
  return async (url, options) => {
    calls?.push({ url, options });
    const { p_slug } = JSON.parse(options.body);
    const model = models[p_slug] ?? null;
    return {
      ok: true,
      status: 200,
      json: async () => model,
    };
  };
}

function requestFor(slug) {
  return new Request(ORIGIN + "/api/modelo-shell?slug=" + encodeURIComponent(slug));
}

async function serve(slug, deps) {
  const response = await handleModelShellRequest(requestFor(slug), {
    readShell: async () => SHELL,
    config: CONFIG,
    ...deps,
  });
  return { response, body: await response.text() };
}

test("fixture shell carries the generic social block the build injects", () => {
  assert.ok(SHELL.includes('<meta property="og:image" content="' + ORIGIN + '/og-image.png" />'));
  assert.ok(SHELL.includes('<div id="root"></div>'));
});

test("found model: 200 with its own title, description, og and JSON-LD; SPA untouched", async () => {
  const calls = [];
  const { response, body } = await serve("zuko-4754", {
    fetcher: rpcFetcher({ "zuko-4754": MODEL }, calls),
  });
  assert.equal(response.status, 200);
  // The RPC is the public one, called the way the gateway calls it.
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://supabase.test/rest/v1/rpc/public_catalog_model");
  assert.equal(calls[0].options.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].options.body), { p_slug: "zuko-4754" });
  assert.equal(calls[0].options.headers.apikey, "test-publishable-key");
  // The model's own metadata.
  assert.ok(body.includes("<title>Zuko — TONART Studio</title>"));
  assert.ok(body.includes('<meta name="description" content="Referência digital do personagem Zuko'));
  assert.ok(body.includes('<meta property="og:title" content="Zuko — TONART Studio" />'));
  assert.ok(body.includes('<meta property="og:type" content="product" />'));
  assert.ok(body.includes('<meta name="twitter:card" content="summary_large_image" />'));
  assert.ok(body.includes('<link rel="canonical" href="' + ORIGIN + '/modelos/zuko-4754" />'));
  assert.ok(body.includes('<meta property="og:url" content="' + ORIGIN + '/modelos/zuko-4754" />'));
  const cover = ORIGIN + "/catalogo-api/media/mdl_1234567890abcdef1234/img_0123456789abcdef/card.webp";
  assert.ok(body.includes('<meta property="og:image" content="' + cover + '" />'));
  assert.ok(body.includes('<meta property="og:image:alt" content="Zuko" />'));
  // The generic PNG's dimensions/type must not describe the model cover.
  assert.ok(!body.includes('property="og:image:width"'));
  assert.ok(!body.includes('property="og:image:height"'));
  assert.ok(!body.includes('property="og:image:type"'));
  // JSON-LD: a Product with no invented price.
  const match = body.match(/<script type="application\/ld\+json">(.+?)<\/script>/);
  assert.ok(match, "JSON-LD present");
  const jsonLd = JSON.parse(match[1]);
  assert.equal(jsonLd["@type"], "Product");
  assert.equal(jsonLd.name, "Zuko");
  assert.deepEqual(jsonLd.image, [cover]);
  assert.equal(jsonLd.category, "Animes & Desenhos");
  assert.ok(!("offers" in jsonLd));
  // The SPA itself is byte-identical below the head.
  assert.ok(body.includes('<div id="root"></div>'));
  assert.ok(body.includes('<script type="module" src="/src/main.tsx"></script>'));
  // Edge freshness only in the CDN layer; browsers revalidate.
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("vercel-cdn-cache-control") ?? "", /s-maxage=300/);
});

test("model without a cover keeps the generic og:image block intact", async () => {
  const model = { ...MODEL, slug: "sem-capa-1", cover_storage_key: null };
  const { response, body } = await serve("sem-capa-1", {
    fetcher: rpcFetcher({ "sem-capa-1": model }),
  });
  assert.equal(response.status, 200);
  assert.ok(body.includes('<meta property="og:image" content="' + ORIGIN + '/og-image.png" />'));
  assert.ok(body.includes('<meta property="og:image:width" content="1200" />'));
  assert.ok(body.includes("<title>Zuko — TONART Studio</title>"));
});

test("quarantined SpecialSTL cover never becomes og:image", async () => {
  const quarantine = JSON.parse(
    await readFile(new URL("../../src/services/catalog/specialstl-quarantine.json", import.meta.url), "utf8"),
  );
  assert.ok(quarantine.confirmed.length > 0);
  const sealedKey = quarantine.confirmed[0].coverStorageKey;
  assert.equal(modelCoverUrl(sealedKey), null);
  const model = { ...MODEL, slug: "selado-1", cover_storage_key: sealedKey };
  const { body } = await serve("selado-1", {
    fetcher: rpcFetcher({ "selado-1": model }),
  });
  assert.ok(body.includes('<meta property="og:image" content="' + ORIGIN + '/og-image.png" />'));
  assert.ok(!body.includes(sealedKey));
});

test("unknown slug: real 404 with the shell (no soft-404)", async () => {
  const { response, body } = await serve("nao-existe-99999999", {
    fetcher: rpcFetcher({}),
  });
  assert.equal(response.status, 404);
  assert.ok(body.includes('<div id="root"></div>'));
  assert.ok(body.includes("<title>Modelo não encontrado — TONART Studio</title>"));
  assert.equal(response.headers.get("vercel-cdn-cache-control"), null);
});

test("malformed slug: 404 without any catalog read", async () => {
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    throw new Error("must not be called");
  };
  for (const slug of ["ABC", "../etc", "a b", "", "slug_com_underscore"]) {
    const { response } = await serve(slug, { fetcher });
    assert.equal(response.status, 404, "slug: " + JSON.stringify(slug));
  }
  assert.equal(calls, 0);
});

test("catalog failure degrades to today's behavior: 200 plain shell", async () => {
  const failing = async () => ({ ok: false, status: 402, json: async () => ({}) });
  const { response, body } = await serve("zuko-4754", { fetcher: failing });
  assert.equal(response.status, 200);
  assert.equal(body, SHELL);
  const throwing = async () => {
    throw new Error("network down");
  };
  const again = await serve("zuko-4754", { fetcher: throwing });
  assert.equal(again.response.status, 200);
  assert.equal(again.body, SHELL);
});

test("unconfigured catalog read degrades to the plain shell", async () => {
  const { response, body } = await serve("zuko-4754", {
    config: null,
    fetcher: async () => {
      throw new Error("must not be called");
    },
  });
  assert.equal(response.status, 200);
  assert.equal(body, SHELL);
  assert.equal(resolveModelShellConfig({}), null);
  assert.equal(
    resolveModelShellConfig({ VITE_SUPABASE_URL: "http://insecure.test", VITE_SUPABASE_PUBLISHABLE_KEY: "k" }),
    null,
  );
  assert.deepEqual(
    resolveModelShellConfig({ VITE_SUPABASE_URL: "https://ok.test/", VITE_SUPABASE_PUBLISHABLE_KEY: "k" }),
    { base: "https://ok.test", publishableKey: "k" },
  );
});

test("display name mirrors the SPA's editorial special case", () => {
  assert.equal(modelDisplayName({ slug: "a-mascara-a-mascara", name: "A Máscara" }), "O Máscara");
  assert.equal(modelDisplayName({ slug: "zuko-4754", name: "Zuko" }), "Zuko");
});

test("display name never serves a provisional working name", () => {
  assert.equal(
    modelDisplayName({ slug: "sem-nome-1", name: "— (A CONFIRMAR, D)" }),
    "Referência do acervo",
  );
  assert.equal(
    modelDisplayName({ slug: "sem-nome-2", name: "—" }),
    "Referência do acervo",
  );
});

test("injection escapes attribute-breaking characters and keeps JSON-LD inside its script", () => {
  const model = {
    ...MODEL,
    slug: "perigoso-1",
    name: 'A "B" & <C>',
    description: 'Fecha </script><script>alert(1)</script> e "aspas" & <tags>',
  };
  const html = injectModelMeta(SHELL, buildModelView(model));
  assert.ok(html.includes("<title>A &quot;B&quot; &amp; &lt;C&gt; — TONART Studio</title>"));
  assert.ok(!html.includes('content="Fecha </script>'));
  const match = html.match(/<script type="application\/ld\+json">(.+?)<\/script>/);
  assert.ok(match);
  assert.ok(!match[1].includes("</script>"));
  assert.equal(JSON.parse(match[1]).name, 'A "B" & <C>');
});

test("description is truncated at 160 chars, like SEOHead", () => {
  const model = { ...MODEL, description: "x".repeat(300) };
  const view = buildModelView(model);
  assert.equal(view.description.length, 160);
  const html = injectModelMeta(SHELL, view);
  assert.ok(html.includes('<meta name="description" content="' + "x".repeat(160) + '" />'));
});

test("a shell that lost its anchors degrades to the plain shell, never a half-edited head", async () => {
  const mangled = SHELL.replace(/<meta property="og:title"[^>]*>/, "");
  const response = await handleModelShellRequest(requestFor("zuko-4754"), {
    readShell: async () => mangled,
    config: CONFIG,
    fetcher: rpcFetcher({ "zuko-4754": MODEL }),
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), mangled);
});

test("vercel.json wiring: model rewrite precedes the SPA catch-all, which stays last", async () => {
  const vercel = JSON.parse(
    await readFile(new URL("../../vercel.json", import.meta.url), "utf8"),
  );
  const sources = vercel.rewrites.map((rule) => rule.source);
  const modelIndex = sources.indexOf("/modelos/:slug");
  assert.ok(modelIndex >= 0, "model rewrite exists");
  assert.deepEqual(vercel.rewrites[modelIndex], {
    source: "/modelos/:slug",
    destination: "/api/modelo-shell?slug=:slug",
  });
  assert.equal(sources.at(-1), "/((?!.*\\.).*)");
  assert.ok(modelIndex < sources.length - 1);
  // Only the model route is intercepted: the list route is not.
  assert.ok(!sources.includes("/modelos"));
  // The built shell ships with the function.
  assert.equal(
    vercel.functions?.["api/modelo-shell.js"]?.includeFiles,
    "dist/index.html",
  );
});
