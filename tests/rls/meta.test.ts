import { readFile } from "node:fs/promises";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { freshDb, type TestDb } from "../helpers/db";

import { RLS_TEST_FILES } from "./tables";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb({ seeded: false });
});
afterAll(() => db.close());

const tables = () =>
  db.system((tx) =>
    tx.query<{ name: string; rls: boolean; forced: boolean }>(
      `select c.relname as name, c.relrowsecurity as rls, c.relforcerowsecurity as forced
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1`,
    ),
  );

describe("RLS meta", () => {
  it("every table in public has row-level security enabled AND forced", async () => {
    const bad = (await tables()).filter((t) => !t.rls || !t.forced).map((t) => t.name);
    expect(bad).toEqual([]);
  });

  it("every table has an entry in tests/rls/tables.ts, and every entry exists", async () => {
    const names = (await tables()).map((t) => t.name).sort();
    expect(Object.keys(RLS_TEST_FILES).sort()).toEqual(names);
  });

  it("every table has a describeTable block in its test file", async () => {
    const missing: string[] = [];
    for (const [table, file] of Object.entries(RLS_TEST_FILES)) {
      const source = await readFile(file, "utf8");
      if (!source.includes(`describeTable("${table}"`)) missing.push(`${table} → ${file}`);
    }
    expect(missing).toEqual([]);
  });

  it("the anon role holds no privilege on any table, and no view exists in public", async () => {
    const grants = await db.system((tx) =>
      tx.query(
        `select table_name, privilege_type from information_schema.role_table_grants
          where grantee in ('anon', 'public') and table_schema = 'public'`,
      ),
    );
    expect(grants).toEqual([]);
    const views = await db.system((tx) =>
      tx.query("select table_name from information_schema.views where table_schema = 'public'"),
    );
    expect(views).toEqual([]);
  });

  it("security-definer functions pin their search_path", async () => {
    const unsafe = await db.system((tx) =>
      tx.query<{ name: string }>(
        `select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname in ('app', 'public') and p.prosecdef
            and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
      ),
    );
    expect(unsafe).toEqual([]);
  });

  it("security-definer helpers are owned by a role that bypasses RLS", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ ok: boolean }>(
        `select bool_and(r.rolsuper or r.rolbypassrls) as ok from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace join pg_roles r on r.oid = p.proowner
          where n.nspname = 'app' and p.prosecdef`,
      ),
    );
    expect(rows[0]?.ok).toBe(true);
  });
});
