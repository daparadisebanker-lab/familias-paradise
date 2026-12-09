import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import type { Driver } from "./driver";

// Only the supabase/ folder is read; the ignore comments stop the bundler tracing the whole
// project into the server output.
export const MIGRATIONS_DIR = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "supabase",
  "migrations",
);
export const PGLITE_SHIM = path.join(
  /*turbopackIgnore: true*/ process.cwd(),
  "supabase",
  "local",
  "pglite-shim.sql",
);

/** Migration files in apply order: NNNN_area_description.sql, sorted by number. */
export async function listMigrations(dir = MIGRATIONS_DIR): Promise<string[]> {
  const files = (await readdir(dir)).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f));
  return files.sort();
}

/**
 * Apply pending migrations. Local runner for PGlite only (tests and development); it
 * applies the Supabase shim first. Supabase environments use `supabase db push`.
 * Returns the names applied in this call.
 */
export async function migrate(driver: Driver, dir = MIGRATIONS_DIR): Promise<string[]> {
  if (driver.name !== "pglite") {
    throw new Error("migrate() is for PGlite. Use `supabase db push` for Supabase Postgres.");
  }
  await driver.exec(await readFile(PGLITE_SHIM, "utf8"));
  await driver.exec(`
    create schema if not exists app;
    create table if not exists app.local_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    );
    alter table app.local_migrations enable row level security;
  `);
  const done = new Set(
    (
      await driver.transaction((q) =>
        q.query<{ name: string }>("select name from app.local_migrations"),
      )
    ).map((r) => r.name),
  );
  const applied: string[] = [];
  for (const file of await listMigrations(dir)) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(/*turbopackIgnore: true*/ dir, file), "utf8");
    try {
      await driver.exec(
        `begin;\n${sql}\n;insert into app.local_migrations (name) values ('${file}');\ncommit;`,
      );
    } catch (error) {
      await driver.exec("rollback;").catch(() => {});
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
    }
    applied.push(file);
  }
  return applied;
}
