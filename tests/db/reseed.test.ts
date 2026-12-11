import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { seed, SEED_FINGERPRINT, SEED_VERSION, seedFingerprint } from "@/seed";
import {
  clearDemoData,
  clearDemoStatements,
  DEMO_TABLES,
  KEPT_TABLES,
  reseedDecision,
} from "@/seed/reseed";

import { freshDb, type TestDb } from "../helpers/db";

const BOTH = { FAMILIAS_DEMO: "1", FAMILIAS_DEMO_ALLOW_REAL_DATABASE: "1" };
const NOT_ENOUGH = [
  {},
  { FAMILIAS_DEMO: "1" },
  { FAMILIAS_DEMO_ALLOW_REAL_DATABASE: "1" },
  { FAMILIAS_DEMO: "true", FAMILIAS_DEMO_ALLOW_REAL_DATABASE: "1" },
  { FAMILIAS_DEMO: "1", FAMILIAS_DEMO_ALLOW_REAL_DATABASE: "0" },
];

describe("seed version", () => {
  it("names the content: changing the seed means bumping SEED_VERSION", () => {
    // If this fails, the seed's content changed. Bump SEED_VERSION in src/seed/version.ts
    // and set SEED_FINGERPRINT to the value below, so the hosted demo reloads it.
    expect(seedFingerprint()).toBe(SEED_FINGERPRINT);
  });
  it("is deterministic", () => {
    expect(seedFingerprint()).toBe(seedFingerprint());
  });
});

describe("reseed decision (db:hosted)", () => {
  it("loads the seed on an empty database, whatever the flags", () => {
    expect(reseedDecision({}, { seeded: false, version: null }).action).toBe("seed");
  });
  it("does nothing when the stored version is the code's", () => {
    expect(reseedDecision(BOTH, { seeded: true, version: SEED_VERSION }).action).toBe("none");
  });
  it("reseeds a different or missing version only with both flags", () => {
    for (const version of ["2027.1", null]) {
      const yes = reseedDecision(BOTH, { seeded: true, version });
      expect(yes.action).toBe("reseed");
      expect(yes.message).toMatch(/clearing the demo data/);
      for (const env of NOT_ENOUGH) {
        const no = reseedDecision(env, { seeded: true, version });
        expect(no.action).toBe("none");
        expect(no.message).toMatch(/needs FAMILIAS_DEMO=1 and FAMILIAS_DEMO_ALLOW_REAL_DATABASE=1/);
      }
    }
  });
  it("refuses to build or send the clearing statements without both flags", async () => {
    for (const env of NOT_ENOUGH) {
      expect(() => clearDemoStatements(env)).toThrow(/reseed_refused/);
      const run = vi.fn(async () => undefined);
      await expect(clearDemoData(run, env)).rejects.toThrow(/reseed_refused/);
      expect(run).not.toHaveBeenCalled();
    }
  });
  it("names only tables of schema public, without CASCADE", () => {
    const statements = clearDemoStatements(BOTH);
    for (const s of statements) expect(s).not.toMatch(/cascade/i);
    const truncate = statements.find((s) => s.startsWith("truncate"))!;
    const names = truncate
      .replace(/^truncate table /, "")
      .replace(/ restart identity$/, "")
      .split(", ");
    expect(names).toEqual(DEMO_TABLES.map((t) => `public.${t}`));
    expect(truncate).not.toMatch(/audit_log/);
  });
});

describe("clearing and reseeding (PGlite)", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());

  const count = (table: string) =>
    db.driver.transaction(async (q) => {
      const [row] = await q.query<{ n: number }>(`select count(*)::int as n from ${table}`);
      return row!.n;
    });

  it("lists every table of public: cleared, or kept on purpose", async () => {
    const rows = await db.driver.transaction((q) =>
      q.query<{ name: string }>(
        "select tablename as name from pg_tables where schemaname = 'public' order by 1",
      ),
    );
    expect(rows.map((r) => r.name)).toEqual([...DEMO_TABLES, ...KEPT_TABLES].sort());
  });

  it("without both flags it changes nothing", async () => {
    const before = await count("public.windows");
    for (const env of NOT_ENOUGH) {
      await expect(
        db.driver.transaction((q) => clearDemoData((s) => q.query(s), env)),
      ).rejects.toThrow(/reseed_refused/);
    }
    expect(await count("public.windows")).toBe(before);
  });

  it("with both flags it empties the demo tables, nothing else, and the seed loads again", async () => {
    // Something that is not the app's demo data: another schema, the app's own lookup table
    // in `app`, the migration history and the audit log.
    await db.driver.transaction(async (q) => {
      await q.query("create schema if not exists other");
      await q.query("create table if not exists other.keep (n int)");
      await q.query("insert into other.keep values (1), (2)");
      await q.query("update public.demo_seed set version = '2027.1'");
    });
    const before = {
      windows: await count("public.windows"),
      replies: await count("public.replies"),
      students: await count("public.students"),
      transitions: await count("app.window_transitions"),
      audit: await count("public.audit_log"),
    };
    expect(before.windows).toBeGreaterThan(0);

    await db.driver.transaction((q) => clearDemoData((s) => q.query(s), BOTH));

    for (const t of DEMO_TABLES) {
      expect([t, await count(`public.${t}`)]).toEqual([t, t === "retention_settings" ? 1 : 0]);
    }
    expect(await count("other.keep")).toBe(2);
    expect(await count("app.window_transitions")).toBe(before.transitions);
    expect(await count("public.audit_log")).toBeGreaterThanOrEqual(before.audit);
    // The append-only guard on approvals is back on after the clear.
    await expect(
      db.driver.transaction((q) => q.query("truncate table public.approvals")),
    ).rejects.toThrow();

    expect(await seed({ driver: db.driver, media: db.media, renderMedia: false })).toEqual({
      seeded: true,
    });
    expect(await count("public.windows")).toBe(before.windows);
    expect(await count("public.replies")).toBe(before.replies);
    expect(await count("public.students")).toBe(before.students);
    const version = await db.driver.transaction((q) =>
      q.query<{ version: string }>("select version from public.demo_seed"),
    );
    expect(version).toEqual([{ version: SEED_VERSION }]);
  });
});
