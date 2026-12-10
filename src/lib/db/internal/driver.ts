/**
 * The common query interface implemented by both drivers (PGlite in-process, postgres.js
 * over the network). Internal to src/lib/db: the rest of the app receives a `Tx` only
 * through withActor() or asSystem(), so row-level security is always in force.
 */
export type Row = Record<string, unknown>;

export interface Queryable {
  /** Run one parameterised statement ($1, $2 … placeholders) and return its rows. */
  query<T extends Row = Row>(text: string, params?: readonly unknown[]): Promise<T[]>;
}

export interface Driver {
  readonly name: "pglite" | "postgres";
  /** Run `fn` inside one transaction; commit on success, roll back on throw. */
  transaction<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  /** Execute a multi-statement script without parameters (migrations, seed fixtures). */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

/** Postgres type OIDs normalised identically by both drivers. */
export const PG_OID = {
  int8: 20,
  numeric: 1700,
  date: 1082,
  json: 114,
  jsonb: 3802,
} as const;

/** int8 → number (throws past 2^53), numeric → number, date → "YYYY-MM-DD" string. */
export function parseInt8(value: string): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) throw new RangeError(`int8 out of safe range: ${value}`);
  return n;
}
export const parseNumeric = (value: string): number => Number(value);
export const parseDate = (value: string): string => value;
