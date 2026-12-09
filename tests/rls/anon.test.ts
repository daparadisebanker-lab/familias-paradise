import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, type TestDb } from "../helpers/db";

import { RLS_TEST_FILES } from "./tables";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

describe("RLS · anon versus every table", () => {
  for (const table of Object.keys(RLS_TEST_FILES)) {
    it(`anon cannot read or write ${table}`, async () => {
      await expectRefused(db.as.anon().query(`select * from public.${table} limit 1`), DENIED);
      await expectRefused(db.as.anon().query(`insert into public.${table} default values`), DENIED);
      await expectRefused(db.as.anon().query(`delete from public.${table}`), DENIED);
    });
  }

  it("anon cannot call the security-definer entry points", async () => {
    await expectRefused(db.as.anon().query("select app.week_coverage(gen_random_uuid())"), DENIED);
    await expectRefused(
      db.as.anon().query("select app.mark_window_opened(gen_random_uuid())"),
      DENIED,
    );
  });

  it("a signed-in actor cannot escape its role inside the transaction", async () => {
    await expect(
      db.as.guardian("rosa_torres").query("set local role service_role"),
    ).rejects.toThrow(/identity_escape/);
    await expect(
      db.as.guardian("rosa_torres").query("select set_config('request.jwt.claims', '{}', true)"),
    ).rejects.toThrow(/identity_escape/);
  });
});
