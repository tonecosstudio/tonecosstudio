import assert from "node:assert/strict";
import test from "node:test";
import {
  applyIndexHold,
  applyIndexRelease,
  PUBLIC_STATIC_PATHS,
  renderRobots,
  renderSitemap,
  resolveIndexingRelease,
} from "./generate-public-index.mjs";

const production = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_REF: "main",
  VITE_TONECOS_COMMERCIAL_MVP: "true",
  TONECOS_PUBLIC_INDEXING_RELEASE: "true",
  TONECOS_PUBLIC_ORIGIN: "https://tonartstudio.com.br",
};

test("preview and production default to noindex without explicit release", () => {
  for (const env of [
    {},
    { ...production, TONECOS_PUBLIC_INDEXING_RELEASE: undefined },
    {
      ...production,
      VERCEL_GIT_COMMIT_REF: "integration/tonecosstudio-canonical-20261101",
      TONECOS_PUBLIC_INDEXING_RELEASE: undefined,
    },
  ]) {
    const mode = resolveIndexingRelease(env);
    assert.equal(mode.enabled, false);
    assert.match(renderRobots(mode), /Disallow: \/$/m);
    assert.doesNotMatch(renderRobots(mode), /Sitemap:/);
    assert.equal(
      renderRobots(mode),
      "# TONART Studio: staging/pre-release is not indexable.\nUser-agent: *\nDisallow: /\n",
    );
  }
});

test("index hold is idempotent and never duplicates a meta tag", () => {
  const html =
    "<!doctype html><html><head><title>Tonecos</title></head><body></body></html>";
  const blocked = applyIndexHold(html);
  assert.equal(blocked.match(/name="robots"/g)?.length, 1);
  assert.equal(applyIndexHold(blocked), blocked);
  assert.match(blocked, /noindex,nofollow/);
  assert.throws(
    () => applyIndexHold("<html><body></body></html>"),
    /Missing HTML head/,
  );
  assert.throws(
    () =>
      applyIndexHold(
        '<head><meta name="robots" content="index,follow"></head>',
      ),
    /Unexpected/,
  );
});

test("only approved Vercel production main with exact TONART origin can release indexing", () => {
  const mode = resolveIndexingRelease(production);
  assert.deepEqual(mode, {
    enabled: true,
    origin: "https://tonartstudio.com.br",
  });
  assert.match(renderRobots(mode), /^Allow: \/$/m);
  assert.match(
    renderRobots(mode),
    /Sitemap: https:\/\/tonartstudio.com.br\/sitemap.xml/,
  );
  for (const disallow of [
    "/login",
    "/minha-conta",
    "/perfil/",
    "/admin/",
    "/planos",
    "/catalogo/em-revisao",
    "/catalogo/a-identificar",
    "/api/",
    "/catalogo-api/",
  ]) {
    assert.ok(
      renderRobots(mode).includes("Disallow: " + disallow + "\n"),
      "release robots must disallow " + disallow,
    );
  }
  // /colecoes is a public storefront section (owner decision of
  // 2026-12-17): the release robots must not disallow it, while /planos
  // stays disallowed above.
  assert.doesNotMatch(renderRobots(mode), /Disallow: \/colecoes/);
  for (const changed of [
    { VERCEL: undefined },
    { VERCEL_GIT_COMMIT_REF: "integration/tonecosstudio-canonical-20261101" },
    { VERCEL_ENV: "preview" },
    { VITE_TONECOS_COMMERCIAL_MVP: undefined },
    { VITE_TONECOS_COMMERCIAL_MVP: "false" },
    { VITE_PUBLIC_CATALOG_MVP: "true" },
    { VITE_PREVIEW_READ_ONLY: "true" },
    { TONECOS_PUBLIC_ORIGIN: "https://ordax.com.br" },
    { TONECOS_PUBLIC_ORIGIN: "https://tonartstudio.com.br.evil.test" },
    { TONECOS_PUBLIC_ORIGIN: "http://tonartstudio.com.br" },
    { TONECOS_PUBLIC_ORIGIN: "https://tonartstudio.com.br/login" },
    { TONECOS_PUBLIC_ORIGIN: "https://someone@tonartstudio.com.br" },
    { TONECOS_PUBLIC_ORIGIN: "https://tonartstudio.com.br/?debug=1" },
    { TONECOS_PUBLIC_ORIGIN: undefined },
  ]) {
    assert.throws(
      () => resolveIndexingRelease({ ...production, ...changed }),
      JSON.stringify(changed),
    );
  }
  assert.throws(
    () =>
      resolveIndexingRelease({
        ...production,
        TONECOS_PUBLIC_INDEXING_RELEASE: "yes",
      }),
    /Invalid public indexing/,
  );
});

test("manual CLI deploy without git metadata can release indexing", () => {
  // This project deploys manually through the Vercel CLI with no git
  // repository connected: the build environment carries no VERCEL_GIT_*
  // variables at all (SITE-R5-VERIFICACAO-2026-12-15). Ref and SHA both
  // absent is the legitimate manual-production mode.
  const manual = { ...production };
  delete manual.VERCEL_GIT_COMMIT_REF;
  assert.deepEqual(resolveIndexingRelease(manual), {
    enabled: true,
    origin: "https://tonartstudio.com.br",
  });
  // A git-connected production deploy of main (ref and SHA present)
  // keeps releasing, exactly as before.
  assert.deepEqual(
    resolveIndexingRelease({
      ...production,
      VERCEL_GIT_COMMIT_SHA: "16661fb068a926152973f806af3e9965e37ae17e",
    }),
    { enabled: true, origin: "https://tonartstudio.com.br" },
  );
  // A lone SHA without its ref is metadata from neither proven mode.
  assert.throws(() =>
    resolveIndexingRelease({
      ...manual,
      VERCEL_GIT_COMMIT_SHA: "16661fb068a926152973f806af3e9965e37ae17e",
    }),
  );
  // Manual mode keeps every other lock: preview and a foreign origin
  // still block even with no git metadata at all.
  assert.throws(() =>
    resolveIndexingRelease({ ...manual, VERCEL_ENV: "preview" }),
  );
  assert.throws(() =>
    resolveIndexingRelease({
      ...manual,
      TONECOS_PUBLIC_ORIGIN: "https://ordax.com.br",
    }),
  );
});

test("sitemap covers only static catalog and informational routes without querying D1", () => {
  const mode = resolveIndexingRelease(production);
  const sitemap = renderSitemap(mode.origin);
  assert.equal(
    (sitemap.match(/<url>/g) || []).length,
    PUBLIC_STATIC_PATHS.length,
  );
  for (const route of PUBLIC_STATIC_PATHS) {
    assert.ok(
      sitemap.includes("<loc>" + mode.origin + route + "</loc>"),
      route,
    );
  }
  assert.doesNotMatch(sitemap, /\/login|\/admin|\/pedido|\/modelos\/[^<]/);
  assert.ok(
    sitemap.includes("<loc>" + mode.origin + "/colecoes</loc>"),
    "static sitemap must list the /colecoes storefront index",
  );
  // Endereços que hoje só desviam não entram no mapa.
  assert.doesNotMatch(sitemap, /\/sobre|\/universo</);
  assert.match(sitemap, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
});

test("index release removes only the hold meta and is idempotent", () => {
  const held =
    "<!doctype html><html><head><title>Tonecos</title>\n" +
    '    <meta name="robots" content="noindex,nofollow" />\n  </head><body></body></html>';
  const released = applyIndexRelease(held);
  assert.doesNotMatch(released, /name="robots"/);
  assert.equal(applyIndexRelease(released), released);
  assert.equal(
    released,
    "<!doctype html><html><head><title>Tonecos</title>\n  </head><body></body></html>",
  );
  assert.equal(applyIndexRelease(applyIndexHold(released)), released);
  assert.throws(
    () => applyIndexRelease("<html><body></body></html>"),
    /Missing HTML head/,
  );
  assert.throws(
    () =>
      applyIndexRelease(
        '<head><meta name="robots" content="index,follow"></head>',
      ),
    /Unexpected/,
  );
});

test("Cloudflare Pages releases indexing only for main", () => {
  const pages = {
    CF_PAGES: "1",
    CF_PAGES_BRANCH: "main",
    VITE_TONECOS_COMMERCIAL_MVP: "true",
    TONECOS_PUBLIC_INDEXING_RELEASE: "true",
    TONECOS_PUBLIC_ORIGIN: "https://tonartstudio.com.br",
  };
  assert.equal(resolveIndexingRelease(pages).enabled, true);
  for (const changed of [
    { CF_PAGES_BRANCH: "lancamento/site-novo" },
    { CF_PAGES_BRANCH: undefined },
    { VITE_PREVIEW_READ_ONLY: "true" },
    { TONECOS_PUBLIC_ORIGIN: "https://tonecosstudio.pages.dev" },
  ]) {
    assert.throws(() => resolveIndexingRelease({ ...pages, ...changed }), JSON.stringify(changed));
  }
});
