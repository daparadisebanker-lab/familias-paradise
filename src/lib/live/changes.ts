import "server-only";

import { withActor, type Actor } from "@/lib/db";

import type { ChangeKind, ChangesPage } from "./types";

export { CHANGE_KINDS, type Change, type ChangeKind, type ChangesPage } from "./types";

/**
 * The change feed (migration 0023), read by polling. Contract (the live demo depends on it):
 *
 *   changesSince(actor, cursor | null) → { cursor, changes }
 *
 * - `cursor` is opaque: pass back exactly what the previous call returned. With no cursor
 *   the call returns a fresh one and no changes (start polling from "now"; nothing written
 *   before that first call is ever reported).
 * - `changes` are the rows the actor may read (RLS: the changed record's own table decides),
 *   by id, at most `CHANGES_PAGE` per call: kind, ids and time. Never content.
 *   Refetch through the normal loaders to see what changed.
 * - A change can come back in later calls for up to `OVERLAP_MS` after its write: each call
 *   re-reads that short window so that a write whose transaction committed after a later id
 *   was read is never missed. Deduplicate by `id` (src/lib/live/client.ts does).
 * - When `more` is true, call again at once with the new cursor.
 *
 * No LISTEN/NOTIFY and nothing held open: one short transaction per call, so it works on
 * Vercel functions behind a transaction-mode pooler and on PGlite.
 */

export const CHANGES_PAGE = 200;
/** How far back each call re-reads, for writes that committed after a later id. */
export const OVERLAP_MS = 5_000;

interface Cursor {
  /** Highest change id already covered. */
  id: bigint;
  /** Database time (ms) of the call that produced the cursor: the overlap is measured back from it. */
  at: number;
  /** Database time (ms) the polling started: nothing written before it is reported. */
  since: number;
}

/** "<high-water id>.<db time ms>.<start ms>" */
export function encodeCursor(c: Cursor): string {
  return `${c.id.toString()}.${c.at}.${c.since}`;
}

export function decodeCursor(value: string | null | undefined): Cursor | null {
  if (!value) return null;
  const m = /^(\d{1,19})\.(\d{1,15})\.(\d{1,15})$/.exec(value);
  if (!m) return null;
  return { id: BigInt(m[1]!), at: Number(m[2]), since: Number(m[3]) };
}

export async function changesSince(actor: Actor, cursor: string | null): Promise<ChangesPage> {
  const from = decodeCursor(cursor);
  return withActor(actor, async (tx) => {
    // The database's clock and high-water mark, read before the scan: a row written after
    // this point is either above the mark or inside the next call's overlap.
    const head = await tx.one<{ now_ms: string; high: string }>(
      `select (extract(epoch from clock_timestamp()) * 1000)::bigint::text as now_ms,
              app.changes_high_water()::text as high`,
    );
    const now = Number(head.now_ms);
    const high = BigInt(head.high);
    if (!from) {
      return { cursor: encodeCursor({ id: high, at: now, since: now }), changes: [], more: false };
    }

    type ChangeRow = {
      id: string;
      kind: ChangeKind;
      entity_id: string;
      student_id: string | null;
      section_id: string | null;
      occurred_at: Date | string;
    };
    const columns = "id::text as id, kind, entity_id, student_id, section_id, occurred_at";
    // New rows since the cursor, up to the high-water mark.
    const fresh = await tx.query<ChangeRow>(
      `select ${columns} from public.changes
        where id > $1::bigint and id <= $2::bigint order by id limit $3`,
      [from.id.toString(), high.toString(), CHANGES_PAGE + 1],
    );
    // Rows at or under the cursor written in the overlap (never before polling started): a
    // transaction that took its id before the previous call and committed after it.
    // Usually already returned: the client dedupes.
    const late = await tx.query<ChangeRow>(
      `select ${columns} from public.changes
        where id <= $1::bigint and occurred_at >= to_timestamp($2::double precision / 1000)
        order by id limit $3`,
      [from.id.toString(), Math.max(from.at - OVERLAP_MS, from.since), CHANGES_PAGE],
    );
    const more = fresh.length > CHANGES_PAGE;
    const page = more ? fresh.slice(0, CHANGES_PAGE) : fresh;
    // A full page stops at its last row (and keeps the overlap anchor); otherwise the cursor
    // moves to the high-water mark and to this call's time.
    const cursorOut = more
      ? { id: BigInt(page.at(-1)!.id), at: from.at, since: from.since }
      : { id: high > from.id ? high : from.id, at: now, since: from.since };
    return {
      cursor: encodeCursor(cursorOut),
      changes: [...late, ...page].map((r) => ({
        id: r.id,
        kind: r.kind,
        entityId: r.entity_id,
        studentId: r.student_id,
        sectionId: r.section_id,
        at: new Date(r.occurred_at).toISOString(),
      })),
      more,
    };
  });
}
