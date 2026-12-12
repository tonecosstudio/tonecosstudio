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

// https://vitejs.dev/config/
export default defineConfig(async ({ mode }) => {
  const plugins: Plugin[] = [react()].flat();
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
