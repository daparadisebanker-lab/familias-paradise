import type { Tx } from "@/lib/db";

/**
 * Multi-row statements for the seed. The hosted demo database is reached over one pooled
 * connection, where every statement is a network round trip: row-by-row inserts took minutes.
 * Each helper sends one statement per chunk, with the rows as one JSON parameter expanded by
 * jsonb_to_recordset (the same SQL works on PGlite and on Postgres, and triggers still run
 * for every row).
 */

/** [column, Postgres type, default expression used when the value is null]. */
export type Column = readonly [name: string, type: string, fallback?: string];

const CHUNK = 400;

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;

function recordset(columns: readonly Column[]): string {
  return `jsonb_to_recordset($1::jsonb) as r(${columns.map(([n, t]) => `${ident(n)} ${t}`).join(", ")})`;
}

function payload(columns: readonly Column[], rows: readonly Record<string, unknown>[]): string {
  return JSON.stringify(
    rows.map((row) =>
      Object.fromEntries(
        columns.map(([n]) => {
          const v = row[n];
          return [n, v instanceof Date ? v.toISOString() : (v ?? null)];
        }),
      ),
    ),
  );
}

async function chunked(
  rows: readonly Record<string, unknown>[],
  run: (part: readonly Record<string, unknown>[]) => Promise<unknown>,
) {
  for (let i = 0; i < rows.length; i += CHUNK) await run(rows.slice(i, i + CHUNK));
}

/** insert into public.<table> (columns) values … for every row, in chunks. */
export async function insertRows(
  tx: Tx,
  table: string,
  columns: readonly Column[],
  rows: readonly Record<string, unknown>[],
): Promise<void> {
  const names = columns.map(([n]) => ident(n)).join(", ");
  const values = columns
    .map(([n, , fallback]) => (fallback ? `coalesce(r.${ident(n)}, ${fallback})` : `r.${ident(n)}`))
    .join(", ");
  const sql = `insert into public.${ident(table)} (${names}) select ${values} from ${recordset(columns)}`;
  await chunked(rows, (part) => tx.query(sql, [payload(columns, part)]));
}

/**
 * Any statement over the rows: `build` receives the recordset expression (aliased `r`), e.g.
 * `update public.windows w set status = 'programado', scheduled_for = r.at from ${rs} where w.id = r.id`.
 */
export async function withRows(
  tx: Tx,
  columns: readonly Column[],
  rows: readonly Record<string, unknown>[],
  build: (rs: string) => string,
): Promise<void> {
  const sql = build(recordset(columns));
  await chunked(rows, (part) => tx.query(sql, [payload(columns, part)]));
}
