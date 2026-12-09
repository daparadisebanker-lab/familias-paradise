import { log } from "@/lib/log";

import { actorSchema, claimsFor, type Actor } from "./actor";
import type { Driver, Queryable, Row } from "./internal/driver";
import { getDriver } from "./internal/connection";

export type { Actor, SignedInActor, StaffRole } from "./actor";
export { STAFF_ROLES } from "./actor";
export type { Driver, Row } from "./internal/driver";

/**
 * The only two ways to reach the database.
 *
 *   withActor(actor, fn)   every request-scoped query. Runs in one transaction as the
 *                          Postgres role `authenticated` (or `anon`) with the actor's
 *                          claims, so row-level security decides what is visible.
 *   asSystem(reason, fn)   jobs, the pipeline, sign-in verification, seed and /dev tools.
 *                          Runs as `service_role` (bypasses RLS). Every call is written
 *                          to audit_log with its reason. Use sparingly and name it well.
 *
 * Raw drivers are internal (an ESLint rule blocks importing them elsewhere).
 */
export interface Tx {
  query<T extends Row = Row>(text: string, params?: readonly unknown[]): Promise<T[]>;
  /** Exactly one row, or throws `not_found` / `too_many_rows`. */
  one<T extends Row = Row>(text: string, params?: readonly unknown[]): Promise<T>;
  /** Zero or one row. */
  maybeOne<T extends Row = Row>(text: string, params?: readonly unknown[]): Promise<T | null>;
}

// Statements that would change identity inside a transaction are refused outright.
const IDENTITY_ESCAPE =
  /(^|;)\s*(set|reset)\s+(local\s+|session\s+)?(role|session\s+authorization)\b|set_config\s*\(\s*'(role|request\.jwt)/i;

function wrap(q: Queryable): Tx {
  const query: Tx["query"] = (text, params) => {
    if (IDENTITY_ESCAPE.test(text)) {
      throw new Error(
        "identity_escape: changing role or claims inside a transaction is not allowed",
      );
    }
    return q.query(text, params);
  };
  return {
    query,
    async one(text, params) {
      const rows = await query(text, params);
      if (rows.length === 0) throw new Error("not_found: expected one row");
      if (rows.length > 1) throw new Error("too_many_rows: expected one row");
      return rows[0] as never;
    },
    async maybeOne(text, params) {
      const rows = await query(text, params);
      if (rows.length > 1) throw new Error("too_many_rows: expected at most one row");
      return (rows[0] as never) ?? null;
    },
  };
}

export async function withActor<T>(actor: Actor, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const parsed = actorSchema.parse(actor);
  const driver = await getDriver();
  return driver.transaction(async (q) => {
    if (parsed.kind === "anonymous") {
      await q.query(
        "select set_config('role', 'anon', true), set_config('request.jwt.claims', '{\"role\":\"anon\"}', true)",
      );
    } else {
      await q.query(
        "select set_config('role', 'authenticated', true), set_config('request.jwt.claims', $1, true)",
        [JSON.stringify(claimsFor(parsed))],
      );
    }
    return fn(wrap(q));
  });
}

const REASON = /^[a-z][a-z0-9_.:-]{2,79}$/;

export async function asSystem<T>(reason: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return runAsSystem(await getDriver(), reason, fn);
}

/**
 * asSystem() on an explicit driver. For the seed and scripts that hold a driver before it
 * is registered as the process driver; application code uses asSystem().
 */
export async function runAsSystem<T>(
  driver: Driver,
  reason: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  if (!REASON.test(reason)) {
    throw new Error(`asSystem reason must match ${REASON} (got "${reason}")`);
  }
  const started = Date.now();
  try {
    return await driver.transaction(async (q) => {
      await q.query(
        "select set_config('role', 'service_role', true), set_config('request.jwt.claims', '', true)",
      );
      await q.query(
        "insert into public.audit_log (actor_kind, action, detail) values ('system', 'system.run', jsonb_build_object('reason', $1::text))",
        [reason],
      );
      return fn(wrap(q));
    });
  } finally {
    log.debug("db.system", { reason, ms: Date.now() - started });
  }
}
