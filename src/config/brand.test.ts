import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BRAND_NAME, BRAND_SHORT_NAME, BRAND_STUDIO_LABEL } from "./brand";

describe("TONART public identity", () => {
  it("keeps one canonical consumer-facing name independent of the former OrdaX project", () => {
    expect(BRAND_NAME).toBe("TONART Studio");
    expect(BRAND_SHORT_NAME).toBe("TONART");
    expect(BRAND_STUDIO_LABEL).toBe("Studio");
    expect(BRAND_NAME).not.toMatch(/ordax/i);
  });
});

it("keeps public entry points free of the old OrdaX storefront identity", () => {
  const entryPoints = [
    "index.html",
    "src/pages/LandingPage.tsx",
    "src/pages/LoginArcade.tsx",
    "src/pages/TermsArcade.tsx",
    "src/pages/PrivacyArcade.tsx",
    "src/pages/ProfileArcade.tsx",
    "src/pages/NotificationsArcade.tsx",
    "src/pages/PaymentDetails.tsx",
    "src/pages/CustomerOrderProgressPage.tsx",
    "src/pages/GroupsArcade.tsx",
    "src/pages/MigratePedido.tsx",
    "src/pages/CatalogArcade.tsx",
    "src/pages/CatalogModelsArcade.tsx",
    "src/components/arcade/ArcadeNav.tsx",
    "src/components/arcade/ArcadeFooter.tsx",
    "src/components/SEOHead.tsx",
  ];
  for (const sourcePath of entryPoints) {
    const content = readFileSync(resolve(process.cwd(), sourcePath), "utf8");
    expect(content, sourcePath).not.toMatch(/\bordax\b/i);
  }
});

it("keeps account entry points honest in read-only preview and signup journeys", () => {
  const login = readFileSync(
    resolve(process.cwd(), "src/pages/LoginArcade.tsx"),
    "utf8",
  );
  const nav = readFileSync(
    resolve(process.cwd(), "src/components/arcade/ArcadeNav.tsx"),
    "utf8",
  );
  const auth = readFileSync(
    resolve(process.cwd(), "src/services/auth/auth-session-service.ts"),
    "utf8",
  );
  expect(login).toContain('VITE_PREVIEW_READ_ONLY === "true"');
  expect(login).toContain("CONTAS EM PREPARAÇÃO");
  expect(login).toContain("emailConfirmationRequired");
  expect(login).not.toContain("Conta criada!");
  const navView = readFileSync(
    resolve(process.cwd(), "src/components/arcade/ArcadeNavView.tsx"), "utf8",
  );
  expect(navView).toContain("?mode=signup");
  expect(nav).toContain("ArcadeNavView");
  const contact = readFileSync(
    resolve(process.cwd(), "src/pages/ContactArcade.tsx"),
    "utf8",
  );
  // Decisão (excisão do SUPORTE, PR #271, 2026-12-21): a ContactArcade
  // deixou de ser um formulário atrás da guarda de preview e virou
  // página de canais. A propriedade que este teste protegia nela — em
  // prévia somente leitura, o contato não promete um canal que não
  // funciona ("CONTATO EM PREPARAÇÃO" no lugar do formulário) — passa
  // a valer por construção: a página não envia nada em modo nenhum
  // (sem formulário e sem o serviço de contato extinto) e só oferece
  // canais externos reais. O e-mail só aparece quando a constante
  // está configurada, sempre via buildSafeMailtoHref — nunca um
  // endereço de fachada.
  expect(contact).toContain("buildSafeMailtoHref(CONTACT.CONTACT_EMAIL)");
  // Decisão (FIX-CONTATO-CANAIS, 2026-12-21): as URLs dos canais
  // oficiais viraram fonte única em CONTACT (@/config/constants),
  // consumida pela ContactArcade e pela página de contato do
  // catálogo público (PublicCatalogContact). O endereço literal
  // passa a ser asseverado na constante; nas páginas, o que se
  // protege é o consumo da fonte única.
  const constants = readFileSync(
    resolve(process.cwd(), "src/config/constants.ts"),
    "utf8",
  );
  expect(constants).toContain("https://ig.me/m/tonecosstudios");
  expect(constants).toContain("https://www.instagram.com/tonecosstudios/");
  expect(contact).toContain("CONTACT.DIRECT_URL");
  expect(contact).toContain("CONTACT.INSTAGRAM_URL");
  expect(contact).not.toContain("useContactFormSubmission");
  expect(contact).not.toContain("contact-service");
  expect(contact).not.toContain("<form");
  expect(auth).toContain("emailConfirmationRequired: !data.session");
});

it("keeps preview-only routes isolated from stale account sessions", () => {
  const auth = readFileSync(resolve(process.cwd(), "src/components/RequireAuth.tsx"), "utf8");
  const admin = readFileSync(resolve(process.cwd(), "src/components/RequireAdmin.tsx"), "utf8");
  const nav = readFileSync(resolve(process.cwd(), "src/components/arcade/ArcadeNav.tsx"), "utf8");
  const sync = readFileSync(resolve(process.cwd(), "src/hooks/useAuthProfileSync.ts"), "utf8");
  expect(auth).toContain("previewReadOnly");
  expect(admin).toContain("enabled: !previewReadOnly");
  expect(nav).toContain("visibleUser = PREVIEW_READ_ONLY ? null : user");
  expect(sync).toContain('VITE_PREVIEW_READ_ONLY === "true"');
});

it("keeps preview footer free of unavailable account and checkout promises", () => {
  const footer = readFileSync(resolve(process.cwd(), "src/components/arcade/ArcadeFooter.tsx"), "utf8");
  const footerView = readFileSync(
    resolve(process.cwd(), "src/components/arcade/ArcadeFooterView.tsx"), "utf8",
  );
  expect(footer).toContain('VITE_PREVIEW_READ_ONLY === "true"');
  expect(footerView).toContain("isCatalogPublicMvpEnabled()");
  expect(footer).toContain("enabled: !readOnly");
  expect(footer).not.toContain('label: "Pagamentos"');
  expect(footer).not.toContain('label: "Dashboard"');
  expect(footer).not.toContain('label: "Wishlist"');
});

it("uses only TONART visual assets for public pages and browser notifications", () => {
  const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
  const icon = readFileSync(resolve(process.cwd(), "public/favicon.svg"), "utf8");
  const fallback = readFileSync(resolve(process.cwd(), "public/image-fallback.svg"), "utf8");
  const constants = readFileSync(resolve(process.cwd(), "src/config/constants.ts"), "utf8");
  const alerts = readFileSync(
    resolve(process.cwd(), "src/services/notifications/alert-notification-service.ts"),
    "utf8",
  );
  expect(html).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />');
  expect(icon).toContain(">TONART Studio</title>");
  expect(icon).not.toMatch(/ordax|lovable/i);
  expect(fallback).toContain(">TONART</text>");
  expect(fallback).not.toMatch(/ordax/i);
  expect(constants).toContain('DEFAULT_ICON_URL: "/favicon.svg"');
  expect(alerts).toContain("icon: icon || ASSETS.DEFAULT_ICON_URL");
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
  expect(existsSync(resolve(process.cwd(), "docker-compose.dev.yml"))).toBe(false);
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
  expect(buildStages[1]).toBe("node scripts/security/assert-catalog-mvp-build.mjs");
  const preflight = buildStages.find(stage => stage.includes("node --test")) ?? "";
  expect(preflight).toContain("node --test");
  expect(preflight).toContain("scripts/branding/generate-og-image.test.mjs");
  expect(preflight).toContain("scripts/cloudflare/catalog-pages-proxy.test.mjs");
  const bundleIndex = buildStages.indexOf("vite build");
  expect(bundleIndex).toBeGreaterThan(0);
  expect(buildStages.indexOf("node scripts/branding/generate-og-image.mjs")).toBeGreaterThan(
    bundleIndex,
  );
  expect(generator).toContain("dist/og-image.png");
  expect(generator).not.toContain("public/og-image.png");
  const light = readFileSync(resolve(process.cwd(), "public/tonart-logo-white.svg"), "utf8");
  const dark = readFileSync(resolve(process.cwd(), "public/tonart-logo-black.svg"), "utf8");
  expect(light).toContain(">TONART</text>");
  expect(light.replaceAll("#FFFFFF", "#111111").replaceAll("versão branca", "versão preta")).toBe(dark);
  expect(generator).toContain("public/tonart-logo-white.svg");
  expect(generator).not.toContain("const svg =");
  expect(generator).not.toMatch(/fetch\(/i);
  expect(generator).toContain("dist/index.html");
  expect(generator).toContain("TONECOS_PUBLIC_ORIGIN");
  expect(seo).toContain('image = "/og-image.png"');
});

it("routes model discovery to the canonical gateway and preserves shareable links", () => {
  const page = readFileSync(
    resolve(process.cwd(), "src/pages/CatalogModelsArcade.tsx"),
    "utf8",
  );
  const details = readFileSync(
    resolve(process.cwd(), "src/pages/catalog/CanonicalModelDetails.tsx"),
    "utf8",
  );
  const router = readFileSync(
    resolve(process.cwd(), "src/pages/catalog/ModelDetailsRoute.tsx"),
    "utf8",
  );
  expect(page).toContain("gateway!.listGroupedPage(");
  const characterPage = readFileSync(
    resolve(process.cwd(), "src/pages/CatalogCharacterModelsArcade.tsx"),
    "utf8",
  );
  expect(characterPage).toContain("gateway!.listCharacterModels(");
  expect(characterPage).toContain("catalogModelDetailsPath(model.slug)");
  expect(page).toContain("toggleCanonicalSelection(");
  expect(page).toContain("MAX_CANONICAL_SELECTION");
  expect(page).toContain("Nenhum orçamento foi enviado.");
  expect(page).not.toMatch(
    /useCatalogModels|UniverseModelCard|supabase|createQuote|submitQuote/,
  );
  expect(details).toContain("gateway!.getModel(");
  expect(details).toContain("gateway!.listGallery(");
  expect(router).toContain('export { default } from "./CanonicalModelDetails"');
  expect(router).not.toMatch(/LEGACY_MODEL_ID|LegacyModelDetails|\.\/ModelDetails["']/);
  const historicalCharacter = readFileSync(
    resolve(process.cwd(), "src/pages/CatalogCharacterArcade.tsx"),
    "utf8",
  );
  expect(historicalCharacter).toContain("PUBLIC_ROUTES.catalogModels");
  expect(historicalCharacter).toContain("<Navigate");
  expect(historicalCharacter).not.toMatch(/ORDAX|listCatalogCharacterModels|catalog-models-service/);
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
  expect(existsSync(resolve(process.cwd(), "functions/catalogo-api/[[path]].js"))).toBe(true);
});

it("keeps the previous brand out of customer-visible pages", () => {
  // Decisões sobre entradas desta lista (padrão pricing: a decisão mora
  // no arquivo):
  // - "src/pages/catalog/ModelDetails.tsx" removida: a página foi
  //   removida deliberadamente pela onda B1 (5e9da360) com a árvore
  //   antiga do catálogo; a página de detalhes customer-visible é a
  //   CanonicalModelDetails.tsx, que já está nesta lista — nada de
  //   cobertura se perde (SITE-ENOENT-TRIO-DESENHO).
  // - "src/components/collections/CollectionHero.tsx" trocada por
  //   "src/pages/CollectionsArcade.tsx": o componente foi removido pela
  //   Onda A (da947d5d) com o diretório src/components/collections/
  //   inteiro e não tem componente sucessor — o hero foi absorvido
  //   inline pela página viva de coleções, que é a superfície que o
  //   cliente vê (SITE-ENOENT-QUARTETO-DESENHO).
  // - "src/components/collections/HowItWorks.tsx" aposentada: removida
  //   pela Onda A (da947d5d) sem sucessora nesta superfície — a
  //   homônima viva é a seção "como funciona" da Nova Home, outra face
  //   (SITE-ENOENT-QUARTETO-DESENHO).
  // - "src/pages/admin/quotes/AdminQuotesPage.tsx" removida: removida
  //   pela Onda A (da947d5d); a sucessora canônica
  //   TonecosAdminQuotesPage.tsx já está nesta lista
  //   (SITE-ENOENT-QUARTETO-DESENHO).
  const publicFiles = [
    "index.html",
    "src/pages/LandingPage.tsx",
    "src/pages/AboutArcade.tsx",
    "src/pages/CatalogArcade.tsx",
    "src/pages/CatalogModelsArcade.tsx",
    "src/pages/PublicCatalogContact.tsx",
    "src/pages/ContactArcade.tsx",
    "src/pages/catalog/CanonicalModelDetails.tsx",
    "src/pages/ArcadeLab.tsx",
    "src/pages/CollectionsArcade.tsx",
    "src/pages/commercial/TonecosAccountPage.tsx",
    "src/pages/commercial/CommercialPage.tsx",
    "src/pages/commercial/TonecosAdminCoinsPage.tsx",
    "src/pages/commercial/TonecosAdminQuotesPage.tsx",
    "src/pages/commercial/TonecosCoinsPage.tsx",
    "src/pages/commercial/TonecosCommercialNav.tsx",
    "src/pages/commercial/TonecosMyQuotesPage.tsx",
    "src/pages/commercial/TonecosPasswordRecoveryPage.tsx",
    "src/pages/commercial/TonecosQuoteRequestPage.tsx",
    "src/components/SEOHead.tsx",
    "scripts/seo/generate-public-index.mjs",
    "public/image-fallback.svg",
    "public/favicon.svg",
  ];
  for (const path of publicFiles) {
    const source = readFileSync(resolve(process.cwd(), path), "utf8");
    expect(source, path).not.toMatch(/Tonecos Studios?|ACERVO TONECOS|FALE COM A TONECOS|Atendimento Tonecos/i);
  }
});
