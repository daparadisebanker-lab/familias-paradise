import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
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
    // Tests may open the raw driver to assert database-level invariants.
    files: ["tests/**/*.ts"],
    rules: { "no-restricted-imports": "off" },
  },
]);
