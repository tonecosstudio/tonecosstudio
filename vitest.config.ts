import { coverageConfigDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    env: {
      // Hermetic test environment. The suite was written against the
      // .env.example defaults; these pins keep a developer/production
      // environment (a local .env.local or exported VITE_* variables)
      // from leaking into a run and silently swapping the transports
      // and commercial branches the tests mock. CATALOG_SOURCE selects
      // the public catalog transport as a module constant, and the
      // public Supabase pair instantiates the Supabase gateway when
      // configured — both must stay on the test defaults below.
      VITE_CATALOG_SOURCE: "worker",
      VITE_TONECOS_COMMERCIAL_MVP: "false",
      VITE_CANONICAL_CATALOG_API_BASE: "",
      VITE_SUPABASE_URL: "",
      VITE_SUPABASE_PUBLISHABLE_KEY: "",
    },
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    fileParallelism: false,
    testTimeout: 10000, // Increase timeout to 10 seconds for slow tests
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      all: false,
      exclude: [
        ...coverageConfigDefaults.exclude,
        "src/test/",
        "**/*.d.ts",
        "**/*.config.*",
        "**/mockData.ts",
        "src/data/",
        "src/types/",
        "src/main.tsx",
        "src/vite-env.d.ts",
      ],
      thresholds: {
        // Repository baseline measured by the full CI coverage run; raise as legacy modules gain tests.
        lines: 40,
        functions: 35,
        branches: 40,
        statements: 40,
        // Strong aggregate coverage gates for critical, actively tested domains.
        "src/services/catalog/**": {
          lines: 70,
          functions: 70,
          branches: 65,
          statements: 70,
        },
        "src/services/commercial/**": {
          lines: 70,
          functions: 70,
          branches: 65,
          statements: 70,
        },
        "src/services/coins/**": {
          lines: 70,
          functions: 70,
          branches: 65,
          statements: 70,
        },
      },
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
