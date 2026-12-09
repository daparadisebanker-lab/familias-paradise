import { describe } from "vitest";

/**
 * Group the row-level-security tests of one table. The meta-test (tests/rls/meta.test.ts)
 * checks that every table in `public` has a describeTable("<name>", …) block in the file
 * listed for it in tests/rls/tables.ts. New table → new entry → new tests.
 */
export function describeTable(table: string, fn: () => void): void {
  describe(`RLS · ${table}`, fn);
}
