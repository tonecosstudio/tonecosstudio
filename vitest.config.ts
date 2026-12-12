import { coverageConfigDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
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
