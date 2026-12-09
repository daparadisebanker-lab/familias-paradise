import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { migrate } from "@/lib/db/internal/migrate";
import { createPgliteDriver } from "@/lib/db/internal/pglite";
import { createMemoryMediaStore } from "@/lib/ports/media";
import { seed } from "@/seed";

export const SNAPSHOT_DIR = path.resolve(".data", "test");
export const SNAPSHOT = {
  seeded: path.join(SNAPSHOT_DIR, "seeded.tar.gz"),
  empty: path.join(SNAPSHOT_DIR, "migrated.tar.gz"),
};

/**
 * Runs once per `vitest run`: applies every migration to a fresh PGlite, dumps it, loads the
 * seed, dumps again. Each test file then restores a private copy (tests/helpers/db.ts), so
 * files are isolated and start in milliseconds instead of re-running migrations and seed.
 */
export default async function setup() {
  await mkdir(SNAPSHOT_DIR, { recursive: true });
  const driver = await createPgliteDriver();
  await migrate(driver);
  await writeFile(SNAPSHOT.empty, Buffer.from(await (await driver.dump()).arrayBuffer()));
  await seed({ driver, media: createMemoryMediaStore(), renderMedia: false });
  await writeFile(SNAPSHOT.seeded, Buffer.from(await (await driver.dump()).arrayBuffer()));
  await driver.close();
}
