import path from "node:path";

import { env } from "@/lib/env";
import { log } from "@/lib/log";

import type { Driver } from "./driver";
import { migrate } from "./migrate";

/**
 * One driver per server process. Selected by env: DATABASE_URL → postgres.js (Supabase);
 * otherwise PGlite persisted under PGLITE_DATA_DIR (local development), migrated on first
 * use. Cached on globalThis so dev hot reloads do not open the PGlite directory twice.
 */
const globalKey = Symbol.for("familias.db.driver");
type GlobalWithDriver = typeof globalThis & { [globalKey]?: Promise<Driver> };

export function getDriver(): Promise<Driver> {
  const g = globalThis as GlobalWithDriver;
  g[globalKey] ??= open().catch((error: unknown) => {
    delete g[globalKey];
    throw error;
  });
  return g[globalKey];
}

/** Replace the process driver (tests, scripts). Pass null to forget it. */
export function setDriver(driver: Driver | null): void {
  const g = globalThis as GlobalWithDriver;
  if (driver) g[globalKey] = Promise.resolve(driver);
  else delete g[globalKey];
}

async function open(): Promise<Driver> {
  const e = env();
  if (e.DATABASE_URL) {
    const { createPostgresDriver } = await import("./postgres");
    log.info("db.open", { driver: "postgres" });
    // Production schema changes go through `supabase db push`, never from the app.
    return createPostgresDriver({ url: e.DATABASE_URL, max: e.DATABASE_POOL_MAX });
  }
  const { createPgliteDriver } = await import("./pglite");
  const dataDir = e.PGLITE_DATA_DIR === "memory" ? undefined : path.resolve(e.PGLITE_DATA_DIR);
  const driver = await createPgliteDriver({ dataDir });
  const applied = await migrate(driver);
  log.info("db.open", { driver: "pglite", persisted: Boolean(dataDir), migrationsApplied: applied.length });
  if (applied.length > 0 && e.FAMILIAS_DEMO) {
    // A brand-new local database: load the fictional seed so every screen has data.
    const { seed } = await import("@/seed");
    const { getMediaStore } = await import("@/lib/ports");
    await seed({ driver, media: getMediaStore() });
  }
  return driver;
}
