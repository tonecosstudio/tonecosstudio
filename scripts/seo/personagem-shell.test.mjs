/**
 * Tests for api/personagem-shell.js — the per-character served shell.
 *
 * Same fixture construction as the model shell tests: the source
 * index.html plus the og:image block generate-og-image.mjs injects at
 * build time. Both RPCs (the representative model and the character
 * group) are injected, so these tests run offline.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  handleCharacterShellRequest,
  injectCharacterMeta,
  buildCharacterView,
  buildCharacterDescription,
  characterCoverUrl,
  characterDisplayName,
  resolvePersonagemShellConfig,
} from "../../api/personagem-shell.js";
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
  franchise_slug: "avatar-a-lenda-de-aang",
};

function rpcFetcher({ models = {}, totals = {}, calls } = {}) {
  return async (url, options) => {
    calls?.push({ url, options });
    const body = JSON.parse(options.body);
    if (url.endsWith("/rest/v1/rpc/public_catalog_model")) {
      return { ok: true, status: 200, json: async () => models[body.p_slug] ?? null };
    }
    if (url.endsWith("/rest/v1/rpc/public_catalog_character_models")) {
      const total = totals[body.p_name + "|" + body.p_franchise];
      if (total === undefined) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ __status: 400 }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ items: [], nextCursor: null, totalModels: total }),
      };
    }
    throw new Error("unexpected RPC: " + url);
  };
}

function requestFor(slug) {
  return new Request(ORIGIN + "/api/personagem-shell?slug=" + encodeURIComponent(slug));
}

async function serve(slug, deps) {
  const response = await handleCharacterShellRequest(requestFor(slug), {
    readShell: async () => SHELL,
    config: CONFIG,
    ...deps,
  });
  return { response, body: await response.text() };
}

const ZUKO = { models: { "zuko-4754": MODEL }, totals: { "Zuko|avatar-a-lenda-de-aang": 3 } };

test("found character: 200 with its own title, per-character description, og and JSON-LD", async () => {
  const calls = [];
  const { response, body } = await serve("zuko-4754", {
    fetcher: rpcFetcher({ ...ZUKO, calls }),
  });
  assert.equal(response.status, 200);
  // The two public reads the SPA page itself performs, in order.
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://supabase.test/rest/v1/rpc/public_catalog_model");
  assert.deepEqual(JSON.parse(calls[0].options.body), { p_slug: "zuko-4754" });
  assert.equal(calls[0].options.headers.apikey, "test-publishable-key");
  assert.equal(calls[1].url, "https://supabase.test/rest/v1/rpc/public_catalog_character_models");
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    p_name: "Zuko",
    p_franchise: "avatar-a-lenda-de-aang",
    p_limit: 1,
  });
  // The character's own metadata.
  assert.ok(body.includes("<title>Modelos de Zuko — TONART Studio</title>"));
  const description =
    "Modelos de Zuko (Avatar: A Lenda de Aang): 3 modelos do acervo TONART Studio — cada modelo é uma referência distinta, com a sua própria galeria.";
  assert.ok(body.includes('<meta name="description" content="' + description + '" />'));
  assert.ok(body.includes('<meta property="og:title" content="Modelos de Zuko — TONART Studio" />'));
  assert.ok(body.includes('<meta property="og:type" content="website" />'));
  assert.ok(body.includes('<meta name="twitter:card" content="summary_large_image" />'));
  assert.ok(body.includes('<link rel="canonical" href="' + ORIGIN + '/modelos/personagem/zuko-4754" />'));
  assert.ok(body.includes('<meta property="og:url" content="' + ORIGIN + '/modelos/personagem/zuko-4754" />'));
  const cover = ORIGIN + "/catalogo-api/media/mdl_1234567890abcdef1234/img_0123456789abcdef/card.webp";
  assert.ok(body.includes('<meta property="og:image" content="' + cover + '" />'));
  assert.ok(body.includes('<meta property="og:image:alt" content="Zuko" />'));
  assert.ok(!body.includes('property="og:image:width"'));
  assert.ok(!body.includes('property="og:image:height"'));
  assert.ok(!body.includes('property="og:image:type"'));
  // JSON-LD: a CollectionPage for the character's models.
  const match = body.match(/<script type="application\/ld\+json">(.+?)<\/script>/);
  assert.ok(match, "JSON-LD present");
  const jsonLd = JSON.parse(match[1]);
  assert.equal(jsonLd["@type"], "CollectionPage");
  assert.equal(jsonLd.name, "Modelos de Zuko");
  assert.equal(jsonLd.url, ORIGIN + "/modelos/personagem/zuko-4754");
  assert.deepEqual(jsonLd.image, [cover]);
  // The SPA itself is byte-identical below the head.
  assert.ok(body.includes('<div id="root"></div>'));
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("vercel-cdn-cache-control") ?? "", /s-maxage=300/);
});

test("the description sentence is per character: count and franchise from the group", () => {
  assert.equal(
    buildCharacterDescription("Goku", "Dragon Ball", 128),
    "Modelos de Goku (Dragon Ball): 128 modelos do acervo TONART Studio — cada modelo é uma referência distinta, com a sua própria galeria.",
  );
  assert.equal(
    buildCharacterDescription("2B", "NieR", 1),
    "Modelos de 2B (NieR): 1 modelo do acervo TONART Studio — cada modelo é uma referência distinta, com a sua própria galeria.",
  );
  assert.notEqual(
    buildCharacterDescription("Goku", "Dragon Ball", 128),
    buildCharacterDescription("2B", "NieR", 45),
  );
});

test("unknown representative slug: real 404 with the shell (no soft-404)", async () => {
  const { response, body } = await serve("nao-existe-99999999", {
    fetcher: rpcFetcher({ models: {}, totals: {} }),
  });
  assert.equal(response.status, 404);
  assert.ok(body.includes('<div id="root"></div>'));
  assert.ok(body.includes("<title>Personagem não encontrado — TONART Studio</title>"));
  assert.equal(response.headers.get("vercel-cdn-cache-control"), null);
});

test("a group with zero public models is a real 404", async () => {
  const { response } = await serve("zuko-4754", {
    fetcher: rpcFetcher({
      models: { "zuko-4754": MODEL },
      totals: { "Zuko|avatar-a-lenda-de-aang": 0 },
    }),
  });
  assert.equal(response.status, 404);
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

test("a failed character read degrades to the plain shell, never a half-known page", async () => {
  const fetcher = async (url) => {
    if (url.endsWith("/rpc/public_catalog_model")) {
      return { ok: true, status: 200, json: async () => MODEL };
    }
    return { ok: false, status: 500, json: async () => ({}) };
  };
  const { response, body } = await serve("zuko-4754", { fetcher });
  assert.equal(response.status, 200);
  assert.equal(body, SHELL);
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
  assert.equal(resolvePersonagemShellConfig({}), null);
  assert.equal(
    resolvePersonagemShellConfig({ VITE_SUPABASE_URL: "http://insecure.test", VITE_SUPABASE_PUBLISHABLE_KEY: "k" }),
    null,
  );
  assert.deepEqual(
    resolvePersonagemShellConfig({ VITE_SUPABASE_URL: "https://ok.test/", VITE_SUPABASE_PUBLISHABLE_KEY: "k" }),
    { base: "https://ok.test", publishableKey: "k" },
  );
});

test("display name mirrors the SPA's editorial special case and hides provisional names", () => {
  assert.equal(characterDisplayName({ slug: "a-mascara-a-mascara", name: "A Máscara" }), "O Máscara");
  assert.equal(characterDisplayName({ slug: "zuko-4754", name: "Zuko" }), "Zuko");
  assert.equal(
    characterDisplayName({ slug: "goku-1", name: "Goku Super Saiyajin 4", character_name: "Goku" }),
    "Goku",
  );
  assert.equal(
    characterDisplayName({ slug: "sem-nome-1", name: "— (A CONFIRMAR, D)" }),
    "Referência do acervo",
  );
});

test("a provisional representative never leaks its working name into the title", async () => {
  const model = { ...MODEL, slug: "sem-nome-1", name: "— (A CONFIRMAR, D)" };
  const { body } = await serve("sem-nome-1", {
    fetcher: rpcFetcher({
      models: { "sem-nome-1": model },
      totals: { "— (A CONFIRMAR, D)|avatar-a-lenda-de-aang": 2 },
    }),
  });
  assert.ok(body.includes("<title>Modelos de Referência do acervo — TONART Studio</title>"));
  assert.ok(!body.includes("A CONFIRMAR"));
});

test("quarantined SpecialSTL cover never becomes og:image", async () => {
  const quarantine = JSON.parse(
    await readFile(new URL("../../src/services/catalog/specialstl-quarantine.json", import.meta.url), "utf8"),
  );
  assert.ok(quarantine.confirmed.length > 0);
  const sealedKey = quarantine.confirmed[0].coverStorageKey;
  assert.equal(characterCoverUrl(sealedKey), null);
  const model = { ...MODEL, slug: "selado-1", cover_storage_key: sealedKey };
  const { body } = await serve("selado-1", {
    fetcher: rpcFetcher({
      models: { "selado-1": model },
      totals: { "Zuko|avatar-a-lenda-de-aang": 3 },
    }),
  });
  assert.ok(body.includes('<meta property="og:image" content="' + ORIGIN + '/og-image.png" />'));
  assert.ok(!body.includes(sealedKey));
});

test("description is truncated at 160 chars, like SEOHead", () => {
  const model = {
    ...MODEL,
    name: "Personagem " + "x".repeat(200),
    franchise: "Franquia " + "y".repeat(200),
  };
  const view = buildCharacterView(model, 45);
  assert.equal(view.description.length, 160);
  const html = injectCharacterMeta(SHELL, view);
  assert.ok(html.includes('<meta name="description" content="' + view.description + '" />'));
});

test("injection escapes attribute-breaking characters and keeps JSON-LD inside its script", () => {
  const model = {
    ...MODEL,
    name: 'A "B" & <C>',
    franchise: 'F </script><script>alert(1)</script>',
  };
  const html = injectCharacterMeta(SHELL, buildCharacterView(model, 2));
  assert.ok(html.includes("<title>Modelos de A &quot;B&quot; &amp; &lt;C&gt; — TONART Studio</title>"));
  const match = html.match(/<script type="application\/ld\+json">(.+?)<\/script>/);
  assert.ok(match);
  assert.ok(!match[1].includes("</script>"));
  assert.equal(JSON.parse(match[1]).name, 'Modelos de A "B" & <C>');
});

test("a shell that lost its anchors degrades to the plain shell, never a half-edited head", async () => {
  const mangled = SHELL.replace(/<meta property="og:title"[^>]*>/, "");
  const response = await handleCharacterShellRequest(requestFor("zuko-4754"), {
    readShell: async () => mangled,
    config: CONFIG,
    fetcher: rpcFetcher(ZUKO),
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), mangled);
});

test("vercel.json wiring: character rewrites precede the catch-all, which stays last", async () => {
  const vercel = JSON.parse(
    await readFile(new URL("../../vercel.json", import.meta.url), "utf8"),
  );
  const sources = vercel.rewrites.map((rule) => rule.source);
  const characterIndex = sources.indexOf("/modelos/personagem/:slug");
  assert.ok(characterIndex >= 0, "character rewrite exists");
  assert.deepEqual(vercel.rewrites[characterIndex], {
    source: "/modelos/personagem/:slug",
    destination: "/api/personagem-shell?slug=:slug",
  });
  assert.equal(sources.at(-1), "/((?!.*\\.).*)");
  assert.ok(characterIndex < sources.length - 1);
  // The model rewrite is untouched and the list route is not intercepted.
  assert.ok(sources.includes("/modelos/:slug"));
  assert.ok(!sources.includes("/modelos"));
  // The built shell ships with the function.
  assert.equal(
    vercel.functions?.["api/personagem-shell.js"]?.includeFiles,
    "dist/index.html",
  );
});
