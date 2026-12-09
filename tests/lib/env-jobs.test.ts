import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { authSecret, demoStatus, env, resetEnvCache, type Env } from "@/lib/env";
import { runJob } from "@/lib/jobs/run";

import { freshDb, type TestDb } from "../helpers/db";

describe("demo mode gate", () => {
  const base = { ...env() } as Env;
  it("is off unless FAMILIAS_DEMO is set", () => {
    expect(demoStatus({ ...base, FAMILIAS_DEMO: false }).enabled).toBe(false);
    expect(demoStatus({ ...base, FAMILIAS_DEMO: true, NODE_ENV: "development" }).enabled).toBe(
      true,
    );
  });
  it("cannot be enabled in production against a real database without the second flag", () => {
    const prod = {
      ...base,
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      DATABASE_URL: "postgres://x",
      FAMILIAS_DEMO: true,
    } as Env;
    expect(demoStatus(prod).enabled).toBe(false);
    expect(demoStatus({ ...prod, FAMILIAS_DEMO_ALLOW_REAL_DATABASE: true }).enabled).toBe(true);
  });
  it("never signs with the public development secret on a hosted deployment", () => {
    const hosted = { ...base, AUTH_SECRET: undefined, NODE_ENV: "production" } as Env;
    expect(() => authSecret({ ...hosted, VERCEL_ENV: "preview" })).toThrow(/AUTH_SECRET/);
    expect(() => authSecret({ ...hosted, VERCEL_ENV: "production" })).toThrow(/AUTH_SECRET/);
    expect(() => authSecret({ ...hosted, DATABASE_URL: "postgres://x" })).toThrow(/AUTH_SECRET/);
    // A production build run locally on PGlite (pnpm start) keeps the fallback.
    expect(authSecret({ ...hosted, VERCEL_ENV: undefined, DATABASE_URL: undefined })).toMatch(
      /^dev-only/,
    );
  });
  it("treats empty variables as unset", () => {
    const before = { ...process.env };
    process.env.AUTH_SECRET = "";
    process.env.CRON_SECRET = "";
    resetEnvCache();
    expect(env().AUTH_SECRET).toBeUndefined();
    process.env = before;
    resetEnvCache();
  });
});

describe("scheduled jobs", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb({ seeded: false });
  });
  afterAll(() => db.close());

  it("run once per idempotency key", async () => {
    let calls = 0;
    const work = async () => ({ n: ++calls });
    expect(await runJob("test.job", "2027-05-28", work)).toEqual({
      status: "succeeded",
      detail: { n: 1 },
    });
    expect(await runJob("test.job", "2027-05-28", work)).toEqual({
      status: "skipped",
      reason: "already_ran",
    });
    expect(calls).toBe(1);
  });
  it("a failed run can be retried with the same key", async () => {
    expect(
      await runJob("test.fail", "k", async () => {
        throw new Error("provider_down: timeout");
      }),
    ).toEqual({ status: "failed", errorCode: "provider_down" });
    expect((await runJob("test.fail", "k", async () => ({ ok: true }))).status).toBe("succeeded");
  });
});
