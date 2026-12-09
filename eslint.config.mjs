import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // App Router only: there is no pages/ directory.
  { rules: { "@next/next/no-html-link-for-pages": "off" } },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "design/**", ".data/**"]),
  {
    // The database drivers are private to src/lib/db. Everything else queries through
    // withActor() or asSystem() so that row-level security is always in force.
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["src/lib/db/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "postgres", message: "Query through withActor()/asSystem() from @/lib/db." },
            {
              name: "@electric-sql/pglite",
              message: "Query through withActor()/asSystem() from @/lib/db.",
            },
          ],
          patterns: [
            {
              group: ["@/lib/db/internal/*", "**/lib/db/internal/*"],
              message: "Internal to the db module. Use withActor()/asSystem() from @/lib/db.",
            },
          ],
        },
      ],
    },
  },
  {
    // Tests may open the raw driver to assert database-level invariants; the db scripts
    // (reset, seed) are tooling that opens the database directly.
    files: ["tests/**/*.ts", "scripts/**/*.ts"],
    rules: { "no-restricted-imports": "off" },
  },
]);
