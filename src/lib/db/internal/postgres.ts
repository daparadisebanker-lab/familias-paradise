import { AsyncLocalStorage } from "node:async_hooks";

import postgres from "postgres";

import { PG_OID, parseDate, parseInt8, parseNumeric, type Driver, type Queryable } from "./driver";

/**
 * json/jsonb parameters. The app passes JSON text (`JSON.stringify(...)` with a `::jsonb`
 * cast), which PGlite sends as is; postgres.js would stringify it a second time and store a
 * JSON string instead of the value. Text passes through; anything else is encoded once.
 */
export function serializeJson(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

export interface PostgresOptions {
  url: string;
  /** Connections per server instance. Keep small on serverless. */
  max?: number;
}

/**
 * Supabase Postgres (or any Postgres) through postgres.js. `prepare: false` keeps it
 * compatible with Supabase's transaction pooler (port 6543), which Vercel functions use.
 */
export function createPostgresDriver(options: PostgresOptions): Driver {
  const sql = postgres(options.url, {
    max: options.max ?? 3,
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
    types: {
      int8: { to: PG_OID.int8, from: [PG_OID.int8], serialize: String, parse: parseInt8 },
      numeric: {
        to: PG_OID.numeric,
        from: [PG_OID.numeric],
        serialize: String,
        parse: parseNumeric,
      },
      json: {
        to: PG_OID.json,
        from: [PG_OID.json, PG_OID.jsonb],
        serialize: serializeJson,
        parse: (text: string) => JSON.parse(text) as unknown,
      },
      date: { to: PG_OID.date, from: [PG_OID.date], serialize: String, parse: parseDate },
    },
  });

  return {
    name: "postgres",
    async transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T> {
      // postgres.js calls the callback when a connection frees up, from whatever request
      // released it. Without this, the transaction body would run in that other request's
      // async context (Next.js then sees, say, a page render as part of another request's
      // after() phase and refuses cookies()). Keep the caller's context.
      const inCallerContext = AsyncLocalStorage.snapshot();
      const result = await sql.begin(async (tx) =>
        inCallerContext(() =>
          fn({
            async query(text, params) {
              const rows = await tx.unsafe(text, (params ?? []) as never[]);
              return [...rows] as never;
            },
          }),
        ),
      );
      return result as T;
    },
    async exec(script: string): Promise<void> {
      await sql.unsafe(script);
    },
    async close(): Promise<void> {
      await sql.end({ timeout: 5 });
    },
  };
}
