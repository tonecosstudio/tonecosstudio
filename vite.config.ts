import { defineConfig, type Plugin } from "vite";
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
 * only started the LandingPage chunk after it rendered, and the catalog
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
  "src/pages/LandingPage.tsx",
  "src/pages/CatalogModelsArcade.tsx",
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
          COMMERCIAL_CRITICAL_SOURCES.some((source) =>
            facade.endsWith(source),
          )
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

// https://vitejs.dev/config/
export default defineConfig(async ({ mode }) => {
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
