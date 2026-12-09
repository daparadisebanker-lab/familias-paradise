import path from "node:path";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@tests": path.resolve(import.meta.dirname, "tests"),
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    globalSetup: ["tests/helpers/global-setup.ts"],
    // Each test file gets its own PGlite instance restored from the seeded snapshot,
    // so files are isolated and can run in parallel.
    pool: "forks",
    testTimeout: 30_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: "test",
      PGLITE_DATA_DIR: "memory",
      LOG_LEVEL: "warn",
      FAMILIAS_DEMO: "0",
    },
  },
});
