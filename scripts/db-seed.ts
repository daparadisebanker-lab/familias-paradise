/**
 * pnpm db:seed — load the fictional seed into the configured database (idempotent).
 * Local PGlite by default. Against a Postgres DATABASE_URL (a Supabase preview project that
 * will only ever hold fictional data) it also requires FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1.
 */
import path from "node:path";

import { createPgliteDriver } from "@/lib/db/internal/pglite";
import { createPostgresDriver } from "@/lib/db/internal/postgres";
import { migrate } from "@/lib/db/internal/migrate";
import { env } from "@/lib/env";
import { createLocalMediaStore } from "@/lib/ports/media";
import { createDatabaseMediaStore } from "@/lib/ports/media-database";
import { seed, SEED_VERSION } from "@/seed";

async function main() {
  const e = env();
  let driver;
  if (e.DATABASE_URL) {
    if (!e.FAMILIAS_DEMO_ALLOW_REAL_DATABASE) {
      console.error(
        "Refusing to seed a Postgres DATABASE_URL without FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1 (fictional-data projects only).",
      );
      process.exit(1);
    }
    driver = createPostgresDriver({ url: e.DATABASE_URL, max: 1 });
  } else {
    if (e.PGLITE_DATA_DIR === "memory") throw new Error("PGLITE_DATA_DIR=memory: nothing to seed.");
    driver = await createPgliteDriver({ dataDir: path.resolve(e.PGLITE_DATA_DIR) });
    await migrate(driver);
  }
  const result = await seed({
    driver,
    media:
      e.MEDIA_STORE === "database"
        ? createDatabaseMediaStore(driver)
        : createLocalMediaStore(e.MEDIA_DIR),
  });
  await driver.close();
  console.log(
    result.seeded ? `Seed ${SEED_VERSION} loaded.` : "Seed already present: nothing to do.",
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
