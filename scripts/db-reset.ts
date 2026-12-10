/**
 * pnpm db:reset — delete the local PGlite database, apply every migration, load the seed.
 * Stop `pnpm dev` first: PGlite allows one process per data directory.
 * For Supabase, use `supabase db reset` (local) — never against production.
 */
import { rm } from "node:fs/promises";
import path from "node:path";

import { createPgliteDriver } from "@/lib/db/internal/pglite";
import { migrate } from "@/lib/db/internal/migrate";
import { env } from "@/lib/env";
import { createLocalMediaStore } from "@/lib/ports/media";
import { createDatabaseMediaStore } from "@/lib/ports/media-database";
import { seed } from "@/seed";

async function main() {
  const e = env();
  if (e.DATABASE_URL) {
    console.error(
      "DATABASE_URL is set. db:reset only resets the local PGlite database. Use `supabase db reset` for a local Supabase stack.",
    );
    process.exit(1);
  }
  if (e.PGLITE_DATA_DIR === "memory") throw new Error("PGLITE_DATA_DIR=memory: nothing to reset.");
  const dir = path.resolve(e.PGLITE_DATA_DIR);
  await rm(dir, { recursive: true, force: true });
  await rm(path.resolve(e.MEDIA_DIR, "seed"), { recursive: true, force: true });
  const driver = await createPgliteDriver({ dataDir: dir });
  const applied = await migrate(driver);
  const result = await seed({
    driver,
    media:
      e.MEDIA_STORE === "database"
        ? createDatabaseMediaStore(driver)
        : createLocalMediaStore(e.MEDIA_DIR),
  });
  await driver.close();
  console.log(
    `Reset ${path.relative(process.cwd(), dir)}: ${applied.length} migrations, seed ${result.seeded ? "loaded" : "already present"}.`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
