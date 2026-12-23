import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BRAND_NAME, BRAND_SHORT_NAME, BRAND_STUDIO_LABEL } from "./brand";

/** Tudo o que o cliente vê: páginas e componentes da loja. */
const STORE_PAGES = [
  "src/pages/HomeRank.tsx",
  "src/components/SEOHead.tsx",
  ...["src/pages/home-rank", "src/components/home-rank"].flatMap((dir) =>
    readdirSync(resolve(process.cwd(), dir), {
      recursive: true,
      encoding: "utf8",
    })
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
      .map((file) => `${dir}/${file.replace(/\\/g, "/")}`),
  ),
];

describe("TONART public identity", () => {
  it("keeps one canonical consumer-facing name independent of the former OrdaX project", () => {
    expect(BRAND_NAME).toBe("TONART Studio");
    expect(BRAND_SHORT_NAME).toBe("TONART");
    expect(BRAND_STUDIO_LABEL).toBe("Studio");
    expect(BRAND_NAME).not.toMatch(/ordax/i);
  });
});

it("keeps public entry points free of the old OrdaX storefront identity", () => {
  const entryPoints = ["index.html", ...STORE_PAGES];
  for (const sourcePath of entryPoints) {
    const content = readFileSync(resolve(process.cwd(), sourcePath), "utf8");
    expect(content, sourcePath).not.toMatch(/\bordax\b/i);
  }
});

it("keeps signup and contact honest", () => {
  const read = (path: string) =>
    readFileSync(resolve(process.cwd(), path), "utf8");
  // Com confirmação de e-mail ligada, o cadastro nunca se diz pronto antes dela.
  expect(read("src/services/auth/auth-session-service.ts")).toContain(
    "emailConfirmationRequired: !data.session",
  );
  expect(read("src/pages/home-rank/RankAccessPage.tsx")).toContain(
    "emailConfirmationRequired",
  );
  // Os canais têm fonte única e o e-mail só aparece quando está configurado.
  const constants = read("src/config/constants.ts");
  expect(constants).toContain("https://ig.me/m/tonecosstudios");
  expect(constants).toContain("https://www.instagram.com/tonecosstudios/");
  const contact = read("src/pages/home-rank/RankContactPage.tsx");
  expect(contact).toContain("CONTACT.");
  expect(contact).not.toMatch(/https:\/\/(?:ig\.me|www\.instagram\.com)/);
});

it("uses only TONART visual assets for public pages and browser notifications", () => {
  const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
  const icon = readFileSync(
    resolve(process.cwd(), "public/favicon.svg"),
    "utf8",
  );
  const fallback = readFileSync(
    resolve(process.cwd(), "public/image-fallback.svg"),
    "utf8",
  );
  const constants = readFileSync(
    resolve(process.cwd(), "src/config/constants.ts"),
    "utf8",
  );
  expect(html).toContain(
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
  );
  expect(icon).toContain(">TONART Studio</title>");
  expect(icon).not.toMatch(/ordax|lovable/i);
  expect(fallback).toContain(">TONART</text>");
  expect(fallback).not.toMatch(/ordax/i);
  expect(constants).toContain('DEFAULT_ICON_URL: "/favicon.svg"');
  expect(existsSync(resolve(process.cwd(), "public/favicon.ico"))).toBe(false);
  expect(existsSync(resolve(process.cwd(), "public/og-image.png"))).toBe(false);
});

it("keeps the npm package identity canonical across both manifests", () => {
  const pkg = JSON.parse(
    readFileSync(resolve(process.cwd(), "package.json"), "utf8"),
  ) as { name: string };
  const lock = JSON.parse(
    readFileSync(resolve(process.cwd(), "package-lock.json"), "utf8"),
  ) as { name: string; packages: { "": { name: string } } };
  expect(pkg.name).toBe("tonecosstudio");
  expect(lock.name).toBe(pkg.name);
  expect(lock.packages[""].name).toBe(pkg.name);
});

it("does not expose obsolete Docker commands or the former OrdaX image name", () => {
  const manifest = JSON.parse(
    readFileSync(resolve(process.cwd(), "package.json"), "utf8"),
  ) as { scripts: Record<string, string> };
  const dockerCommands = Object.entries(manifest.scripts).filter(([name]) =>
    name.startsWith("docker:"),
  );
  expect(dockerCommands).toEqual([]);
  expect(JSON.stringify(manifest.scripts)).not.toContain("ordax-app:latest");
  expect(existsSync(resolve(process.cwd(), "Dockerfile"))).toBe(false);
  expect(existsSync(resolve(process.cwd(), "docker-compose.yml"))).toBe(false);
  expect(existsSync(resolve(process.cwd(), "docker-compose.dev.yml"))).toBe(
    false,
  );
});

it("never bootstraps OrdaX Cloudflare resources from the Tonecos repo", () => {
  for (const path of [
    "scripts/cloudflare/bootstrap-cloudflare.mjs",
    "scripts/cloudflare/upload-r2-via-worker-route.mjs",
    "workers/ordax-catalog-assets.js",
  ]) {
    expect(existsSync(resolve(process.cwd(), path)), path).toBe(false);
  }
  for (const path of [".env.example", ".env.local.template"]) {
    const contents = readFileSync(resolve(process.cwd(), path), "utf8");
    expect(contents, path).not.toMatch(
      /^(?:VITE_CATALOG_ASSET_BASE_URL|CLOUDFLARE_ZONE_NAME|CLOUDFLARE_PAGES_PROJECT|CLOUDFLARE_PAGES_CUSTOM_DOMAIN|CLOUDFLARE_CATALOG_WORKER|CLOUDFLARE_CATALOG_ROUTE|CLOUDFLARE_R2_BUCKET)=.*ordax/im,
    );
  }
  const uploader = readFileSync(
    resolve(process.cwd(), "scripts/cloudflare/upload-catalog-webp-to-r2.mjs"),
    "utf8",
  );
  expect(uploader).not.toContain('|| "ordax-catalog"');
  // Decisão (SITE-ENOENT-TRIO-DESENHO, 2026-12-15): a leitura do planner
  // scripts/catalog/build-telegram-webp-db-import-plan.mjs e a asserção
  // sobre ele foram removidas deste teste. O script foi removido
  // deliberadamente pela onda B6 (21f649e3) com a família inteira do
  // pipeline antigo Telegram→banco, e a carga real vive fora do repo
  // (pacote do workspace). Não restaurar o script nem trocar o caminho
  // pelo irmão build-telegram-webp-site-import-plan.mjs: é outro
  // arquivo, com outro papel.
});

it("builds a single deterministic social image from TONART-owned sources", () => {
  const packageJson = JSON.parse(
    readFileSync(resolve(process.cwd(), "package.json"), "utf8"),
  ) as { scripts: { build: string } };
  const generator = readFileSync(
    resolve(process.cwd(), "scripts/branding/generate-og-image.mjs"),
    "utf8",
  );
  const seo = readFileSync(
    resolve(process.cwd(), "src/components/SEOHead.tsx"),
    "utf8",
  );
  const buildStages = packageJson.scripts.build.split(" && ");
  expect(buildStages[0]).toBe("npm run catalog:monorepo:check");
  expect(buildStages[1]).toBe(
    "node scripts/security/assert-catalog-mvp-build.mjs",
  );
  const preflight =
    buildStages.find((stage) => stage.includes("node --test")) ?? "";
  expect(preflight).toContain("node --test");
  expect(preflight).toContain("scripts/branding/generate-og-image.test.mjs");
  expect(preflight).toContain(
    "scripts/cloudflare/catalog-pages-proxy.test.mjs",
  );
  const bundleIndex = buildStages.indexOf("vite build");
  expect(bundleIndex).toBeGreaterThan(0);
  expect(
    buildStages.indexOf("node scripts/branding/generate-og-image.mjs"),
  ).toBeGreaterThan(bundleIndex);
  expect(generator).toContain("dist/og-image.png");
  expect(generator).not.toContain("public/og-image.png");
  const light = readFileSync(
    resolve(process.cwd(), "public/tonart-logo-white.svg"),
    "utf8",
  );
  const dark = readFileSync(
    resolve(process.cwd(), "public/tonart-logo-black.svg"),
    "utf8",
  );
  expect(light).toContain(">TONART</text>");
  expect(
    light
      .replaceAll("#FFFFFF", "#111111")
      .replaceAll("versão branca", "versão preta"),
  ).toBe(dark);
  expect(generator).toContain("public/tonart-logo-white.svg");
  expect(generator).not.toContain("const svg =");
  expect(generator).not.toMatch(/fetch\(/i);
  expect(generator).toContain("dist/index.html");
  expect(generator).toContain("TONECOS_PUBLIC_ORIGIN");
  expect(seo).toContain('image = "/og-image.png"');
});

it("uses Pages native SPA routing without a circular fallback rewrite", () => {
  // Cloudflare Pages serves index.html for missing SPA routes when no 404.html exists.
  // The old /* /index.html 200 rule was rejected as an infinite loop by Pages.
  const redirectsPath = resolve(process.cwd(), "public/_redirects");
  if (existsSync(redirectsPath)) {
    expect(readFileSync(redirectsPath, "utf8")).not.toMatch(
      /^\/\*\s+\/index\.html\s+200\s*$/m,
    );
  }
  expect(existsSync(resolve(process.cwd(), "public/404.html"))).toBe(false);
  expect(
    existsSync(resolve(process.cwd(), "functions/catalogo-api/[[path]].js")),
  ).toBe(true);
});

it("keeps the previous brand out of customer-visible pages", () => {
  const publicFiles = [
    "index.html",
    ...STORE_PAGES,
    "src/pages/commercial/CommercialPage.tsx",
    "src/pages/commercial/TonecosAdminCoinsPage.tsx",
    "src/pages/commercial/TonecosAdminQuotesPage.tsx",
    "src/pages/commercial/TonecosCommercialNav.tsx",
    "scripts/seo/generate-public-index.mjs",
    "public/image-fallback.svg",
    "public/favicon.svg",
  ];
  for (const path of publicFiles) {
    const source = readFileSync(resolve(process.cwd(), path), "utf8");
    expect(source, path).not.toMatch(
      /Tonecos Studios?|ACERVO TONECOS|FALE COM A TONECOS|Atendimento Tonecos/i,
    );
  }
});
