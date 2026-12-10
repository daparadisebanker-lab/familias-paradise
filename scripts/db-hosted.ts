/**
 * pnpm db:hosted — the hosted demo's database step, run by the Vercel build before
 * `next build` (docs/ARCHITECTURE.md, "Hosted demo"). Fictional data only.
 *
 *   1. Applies the migrations in supabase/migrations that the project has not recorded yet,
 *      as MIGRATION_DATABASE_URL: a login role that owns the schema and has BYPASSRLS, as
 *      0001 requires (on Supabase the `postgres` password cannot be set from SQL, so the demo
 *      project uses a dedicated owner role; the app connects as a separate role). Each file runs in its own transaction and is recorded in
 *      supabase_migrations.schema_migrations under its NNNN prefix, the Supabase CLI's table,
 *      so a later `supabase db push` sees the same history.
 *   2. Loads the fictional seed through DATABASE_URL (idempotent; see scripts/db-seed.ts).
 *
 * Does nothing without MIGRATION_DATABASE_URL, so ordinary builds are unaffected.
 */
import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import postgres from "postgres";

async function migrate(url: string): Promise<string[]> {
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {}, connect_timeout: 15 });
  try {
    await sql.unsafe(`
      create schema if not exists supabase_migrations;
      create table if not exists supabase_migrations.schema_migrations (
        version text primary key, statements text[], name text
      );`);
    const done = new Set(
      (
        await sql<{ version: string }[]>`select version from supabase_migrations.schema_migrations`
      ).map((r) => r.version),
    );
    const dir = path.resolve("supabase/migrations");
    const files = (await readdir(dir)).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
    const applied: string[] = [];
    for (const file of files) {
      const version = file.slice(0, 4);
      if (done.has(version)) continue;
      const text = await readFile(path.join(dir, file), "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(text);
        await tx.unsafe(
          "insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, $3)",
          [version, file.slice(5, -4), [text]],
        );
      });
      applied.push(file);
      console.log(`db:hosted applied ${file}`);
    }
    return applied;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function main() {
  const migrationUrl = process.env.MIGRATION_DATABASE_URL;
  if (!migrationUrl) {
    console.log("db:hosted: MIGRATION_DATABASE_URL is not set; nothing to do.");
    return;
  }
  if (process.env.FAMILIAS_DEMO_ALLOW_REAL_DATABASE !== "1") {
    console.error(
      "db:hosted runs only for a fictional-data project (FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1).",
    );
    process.exit(1);
  }
  const applied = await migrate(migrationUrl);
  console.log(`db:hosted: ${applied.length} migrations applied.`);
  const seeded = spawnSync("pnpm", ["-s", "db:seed"], { stdio: "inherit" });
  if (seeded.status !== 0) throw new Error("db:seed failed");
}

main().catch((error: unknown) => {
  console.error("db:hosted failed:", error instanceof Error ? error.message : "unknown error");
  process.exit(1);
});
