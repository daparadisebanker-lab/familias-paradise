import { describe, expect, it } from "vitest";

import { listMigrations, migrate } from "@/lib/db/internal/migrate";
import { createPgliteDriver } from "@/lib/db/internal/pglite";

describe("migration runner", () => {
  it("applies every migration to an empty database, in order, exactly once", async () => {
    const driver = await createPgliteDriver();
    const files = await listMigrations();
    expect(files.length).toBeGreaterThan(0);
    expect(files).toEqual([...files].sort());

    const applied = await migrate(driver);
    expect(applied).toEqual(files);
    expect(await migrate(driver)).toEqual([]); // idempotent

    const rows = await driver.transaction((q) =>
      q.query<{ name: string }>("select name from app.local_migrations order by name"),
    );
    expect(rows.map((r) => r.name)).toEqual(files);
    await driver.close();
  });

  it("names migrations NNNN_area_description.sql with unique numbers", async () => {
    const files = await listMigrations();
    const numbers = files.map((f) => f.slice(0, 4));
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it("refuses to run against anything but PGlite", async () => {
    const fake = {
      name: "postgres" as const,
      transaction: async () => undefined as never,
      exec: async () => {},
      close: async () => {},
    };
    await expect(migrate(fake)).rejects.toThrow(/supabase db push/);
  });
});
