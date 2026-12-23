import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { catalogReadOnlyViteProxy } from "./scripts/dev/catalog-readonly-vite-proxy.mjs";

/**
 * Saída WebP do catálogo servida pelo dev server, só via ambiente
 * (CATALOG_WEBP_OUTPUT). Sem ela, o dev server serve apenas o projeto —
 * nenhum caminho pessoal entra no repositório nem no `fs.allow`.
 */
const catalogWebpOutput = process.env.CATALOG_WEBP_OUTPUT
  ? path.resolve(process.env.CATALOG_WEBP_OUTPUT)
  : null;

/**
 * Critical-path preload for the commercial storefront build.
 *
 * The measured production waterfall (2026-12-21, Slow 4G) serialized the
 * home showcase behind two lazy hops: the entry only started downloading
 * the commercial shell chunk after the vendor graph executed, the shell
 * only started the home chunk after it rendered, and the catalog
 * RPC only fired after that — the first cover (the home LCP) began
 * downloading past 10s. This plugin teaches the served index.html to fetch
 * the shell, the home page and the catalog page chunks (plus their static
 * dependency closure) in parallel with the entry graph, and to warm the
 * Supabase origin the public catalog RPCs use. It activates only for the
 * commercial build (the public catalog build must never preload commercial
 * modules) and changes no runtime code, flag or route: the same chunks
 * load, just earlier.
 */
const COMMERCIAL_CRITICAL_SOURCES = [
  "src/TonecosCommercialApp.tsx",
  "src/pages/HomeRank.tsx",
  "src/pages/home-rank/RankCatalogPage.tsx",
];

type BundleChunkLike = {
  type: "chunk";
  fileName: string;
  isEntry?: boolean;
  facadeModuleId?: string | null;
  imports: string[];
};
type BundleAssetLike = {
  type: "asset";
  fileName: string;
  source: string | Uint8Array;
};
type BundleItemLike = BundleChunkLike | BundleAssetLike | { type: string };

function tonartCommercialCriticalPreload(): Plugin {
  let base = "/";
  return {
    name: "tonart-commercial-critical-preload",
    apply: "build",
    configResolved(config) {
      base = config.base || "/";
    },
    generateBundle(_output, bundle) {
      const items = Object.values(bundle) as unknown as BundleItemLike[];
      const chunks = items.filter(
        (item): item is BundleChunkLike => item.type === "chunk",
      );
      const byFileName = new Map(
        chunks.map((chunk) => [chunk.fileName, chunk]),
      );
      const selected = new Set<string>();
      const visit = (fileName: string) => {
        if (selected.has(fileName)) return;
        const chunk = byFileName.get(fileName);
        if (!chunk || chunk.isEntry) return;
        selected.add(fileName);
        for (const dependency of chunk.imports) visit(dependency);
      };
      for (const chunk of chunks) {
        const facade = (chunk.facadeModuleId ?? "").replace(/\\/g, "/");
        if (
          COMMERCIAL_CRITICAL_SOURCES.some((source) => facade.endsWith(source))
        ) {
          visit(chunk.fileName);
        }
      }
      const htmlItem = items.find(
        (item): item is BundleAssetLike =>
          item.type === "asset" && item.fileName === "index.html",
      );
      if (!htmlItem || typeof htmlItem.source !== "string") return;
      const currentHtml = htmlItem.source;
      const links: string[] = [];
      const supabaseUrl = process.env.VITE_SUPABASE_URL;
      if (supabaseUrl) {
        try {
          const origin = new URL(supabaseUrl).origin;
          if (origin.startsWith("https://")) {
            links.push(
              `<link rel="preconnect" href="${origin}" crossorigin />`,
            );
          }
        } catch {
          // A malformed optional hint must never fail the build.
        }
      }
      for (const fileName of selected) {
        if (currentHtml.includes(fileName)) continue;
        links.push(
          `<link rel="modulepreload" crossorigin href="${base}${fileName}" />`,
        );
      }
      if (links.length === 0) return;
      htmlItem.source = currentHtml.replace(
        "</head>",
        `    ${links.join("\n    ")}\n  </head>`,
      );
      this.info(
        `tonart critical preload: ${selected.size} chunk(s) warmed, ${links.length} link(s) injected into index.html`,
      );
    },
  };
}

/**
 * `npm run dev` abre a loja sem precisar configurar nada; o que estiver no
 * `.env.local` continua valendo. O build não usa estes padrões: lá o modo é
 * sempre explícito (scripts/security/assert-catalog-mvp-build.mjs).
 */
const DEV_DEFAULTS = {
  VITE_TONECOS_COMMERCIAL_MVP: "true",
  VITE_PUBLIC_CATALOG_MVP: "false",
  VITE_PREVIEW_READ_ONLY: "false",
  VITE_CATALOG_QUOTES_ENABLED: "true",
  VITE_CATALOG_SOURCE: "supabase",
};

/**
 * Projeto da loja, com a chave publicável (feita para o navegador). No
 * ambiente local só o catálogo público o lê: conta, pedidos e admin seguem
 * isolados em `src/config/supabase-environment.ts`.
 */
const STORE_SUPABASE = {
  VITE_SUPABASE_URL: "https://rgsgxrkesreefxttwzlx.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY:
    "sb_publishable_8cNFJn7CDgGwMClmUVjblg_nkUfwqu5",
};

/** Um Supabase rodando na própria máquina, ou o da loja; outro projeto, não. */
function isUsableSupabase(url = ""): boolean {
  return (
    url.startsWith(STORE_SUPABASE.VITE_SUPABASE_URL) ||
    /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/.test(url)
  );
}

// https://vitejs.dev/config/
export default defineConfig(async ({ mode, command }) => {
  if (command === "serve" && mode === "development") {
    const configured = loadEnv(mode, __dirname, "VITE_");
    for (const [name, value] of Object.entries(DEV_DEFAULTS)) {
      if (!configured[name]) process.env[name] = value;
    }
    if (
      !isUsableSupabase(configured.VITE_SUPABASE_URL) ||
      !configured.VITE_SUPABASE_PUBLISHABLE_KEY
    ) {
      if (configured.VITE_SUPABASE_URL)
        console.warn(
          "VITE_SUPABASE_URL do .env.local não é o projeto da loja; o catálogo local usa o da loja.",
        );
      Object.assign(process.env, STORE_SUPABASE);
    }
  }
  // A prévia da Vercel já abre as contas de clientes, para testar a compra
  // inteira. Em produção elas dependem da liberação explícita na Vercel.
  if (command === "build" && process.env.VERCEL_ENV === "preview") {
    process.env.VITE_TONART_CUSTOMER_ACCOUNTS_PUBLICLY_VISIBLE ??= "true";
  }
  const plugins: Plugin[] = [react()].flat();
  if (process.env.VITE_TONECOS_COMMERCIAL_MVP === "true") {
    plugins.push(tonartCommercialCriticalPreload());
  }
  if (mode === "development") {
    // lovable-tagger só existe no desenvolvimento: o import é dinâmico para
    // o pacote não entrar na resolução nem no bundle de produção.
    const { componentTagger } = await import("lovable-tagger");
    plugins.push(componentTagger());
    plugins.push(catalogReadOnlyViteProxy());
  }
  return {
    server: {
      host: "::",
      port: 8080,
      fs: {
        allow: catalogWebpOutput
          ? [path.resolve(__dirname), catalogWebpOutput]
          : [path.resolve(__dirname)],
      },
      hmr: {
        overlay: false,
      },
    },
    plugins,
    resolve: {
      dedupe: ["react", "react-dom", "react/jsx-runtime"],
      alias: {
        "@": path.resolve(__dirname, "./src"),
        react: path.resolve(__dirname, "./node_modules/react"),
        "react-dom": path.resolve(__dirname, "./node_modules/react-dom"),
      },
    },
    optimizeDeps: {
      include: ["react", "react-dom"],
    },
    build: {
      manifest: true,
      rollupOptions: {
        output: {
          manualChunks: {
            // React core
            "vendor-react": ["react", "react-dom", "react-router-dom"],

            // UI libraries
            "vendor-ui": [
              "@radix-ui/react-dialog",
              "@radix-ui/react-dropdown-menu",
              "@radix-ui/react-select",
              "@radix-ui/react-tabs",
              "@radix-ui/react-toast",
              "@radix-ui/react-tooltip",
            ],

            // Charts (heavy)
            "vendor-charts": ["recharts"],

            // Utilities
            "vendor-utils": ["date-fns", "zod", "clsx"],

            // Query
            "vendor-query": ["@tanstack/react-query"],

            // Supabase
            ...(process.env.VITE_PUBLIC_CATALOG_MVP === "true"
              ? {}
              : { "vendor-supabase": ["@supabase/supabase-js"] }),
          },
        },
      },
      chunkSizeWarningLimit: 1000,
      sourcemap: false,
    },
  };
});
