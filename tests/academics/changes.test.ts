import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { addSectionEvent } from "@/lib/academics/events";
import { addEvidence } from "@/lib/academics/learning";
import {
  CHANGES_PAGE,
  changesSince,
  decodeCursor,
  encodeCursor,
  type ChangesPage,
} from "@/lib/live/changes";
import { POLL_INTERVAL_MS, pollChanges } from "@/lib/live/client";

import { freshDb, SEED, type TestDb } from "../helpers/db";

/**
 * The change feed contract (src/lib/live/changes.ts): a cursor, only kinds/ids/times, only
 * what the reader may see, paging, the overlap re-read, and a write visible to a poller
 * within a second (v2 §6's requirement), measured here through the client poller.
 */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const S = SEED.students as Record<string, string> & {
  valentina: string;
  mateo: string;
  thiago: string;
  camila: string;
  samuel: string;
};
const TODAY = "2027-05-27";
const MAT = "global_primary:4:mat";

const sectionId = (name: string) =>
  db.system((tx) =>
    tx.one<{ id: string }>("select id from public.sections where name = $1", [name]),
  );

const evidence = (what: string) =>
  addEvidence(
    db.actors.staff("lucia"),
    { studentId: S.valentina, subjectId: MAT, bimester: 2, observedOn: TODAY, what },
    db.clock.now(),
  );

describe("changesSince", () => {
  it("with no cursor (or a malformed one) returns a fresh cursor and nothing else", async () => {
    const first = await changesSince(db.actors.guardian("rosa_torres"), null);
    expect(first.changes).toEqual([]);
    expect(first.more).toBe(false);
    expect(decodeCursor(first.cursor)).not.toBeNull();
    const bad = await changesSince(db.actors.guardian("rosa_torres"), "drop table;");
    expect(bad.changes).toEqual([]);
    expect(decodeCursor("12.34.30")).toEqual({ id: 12n, at: 34, since: 30 });
    expect(encodeCursor({ id: 12n, at: 34, since: 30 })).toBe("12.34.30");
    expect(decodeCursor("12.34")).toBeNull();
  });

  it("returns kinds, ids and times only, to the family and not to another family", async () => {
    const rosa = db.actors.guardian("rosa_torres");
    const milagros = db.actors.guardian("milagros_huaman");
    const [a, b] = await Promise.all([changesSince(rosa, null), changesSince(milagros, null)]);
    const { id } = await evidence("Contó de cinco en cinco hasta cien.");
    const forRosa = await changesSince(rosa, a.cursor);
    expect(forRosa.changes).toHaveLength(1);
    const change = forRosa.changes[0]!;
    expect(Object.keys(change).sort()).toEqual([
      "at",
      "entityId",
      "id",
      "kind",
      "sectionId",
      "studentId",
    ]);
    expect(change).toMatchObject({ kind: "evidencia", entityId: id, studentId: S.valentina });
    expect(JSON.stringify(forRosa)).not.toMatch(/cinco/);
    expect((await changesSince(milagros, b.cursor)).changes).toEqual([]);
  });

  it("a teacher's notice is reported to the section's family and not to another family", async () => {
    const rosa = db.actors.guardian("rosa_torres");
    const milagros = db.actors.guardian("milagros_huaman");
    const [a, b] = await Promise.all([changesSince(rosa, null), changesSince(milagros, null)]);
    const { id } = await addSectionEvent(
      db.actors.staff("diego"),
      {
        sectionId: (await sectionId("3.º A")).id,
        kind: "aviso",
        title: "Clase en el laboratorio",
        startsOn: "2027-06-02",
      },
      db.clock.now(),
      (name) => `Registrado por ${name}`,
    );
    const forRosa = await changesSince(rosa, a.cursor);
    expect(forRosa.changes.map((c) => [c.kind, c.entityId])).toEqual([["evento", id]]);
    expect((await changesSince(milagros, b.cursor)).changes).toEqual([]);
  });

  it("re-reads the overlap: a change already returned may come back, and the cursor moves on", async () => {
    const rosa = db.actors.guardian("rosa_torres");
    const start = await changesSince(rosa, null);
    await evidence("Ordenó fracciones en la recta.");
    const one = await changesSince(rosa, start.cursor);
    expect(one.changes).toHaveLength(1);
    const two = await changesSince(rosa, one.cursor);
    // Inside OVERLAP_MS the same change is re-read; the client dedupes by id.
    expect(two.changes.map((c) => c.id)).toEqual(one.changes.map((c) => c.id));
    expect(decodeCursor(two.cursor)!.id).toBe(decodeCursor(one.cursor)!.id);
  });

  it("pages: more than a page returns `more` and a cursor that continues from the last row", async () => {
    const lucia = db.actors.staff("lucia");
    const start = await changesSince(lucia, null);
    await db.system(async (tx) => {
      // CHANGES_PAGE + 20 attendance corrections in 4.º B on two school days.
      await tx.query(
        `update public.attendance a set status = case when a.status = 'presente' then 'tardanza' else 'presente' end
           from public.students st join public.sections s on s.id = st.section_id
          where a.student_id = st.id and s.name = '4.º B'
            and a.day in (select distinct day from public.attendance order by day desc limit 12)`,
      );
    });
    const pages: ChangesPage[] = [];
    let cursor = start.cursor;
    for (let i = 0; i < 5; i++) {
      const page = await changesSince(lucia, cursor);
      pages.push(page);
      cursor = page.cursor;
      if (!page.more) break;
    }
    expect(pages[0]!.more).toBe(true);
    const fresh = new Set(pages.flatMap((p) => p.changes.map((c) => c.id)));
    const written = await db.system((tx) =>
      tx.one<{ n: number }>("select count(*)::int as n from public.changes where id > $1::bigint", [
        decodeCursor(start.cursor)!.id.toString(),
      ]),
    );
    expect(written.n).toBeGreaterThan(CHANGES_PAGE);
    expect(fresh.size).toBe(written.n);
  });
});

describe("latency", () => {
  it("a write is visible to a poller within one second, at the default poll interval", async () => {
    const rosa = db.actors.guardian("rosa_torres");
    // The client poller as the pages run it (POLL_INTERVAL_MS), with the feed called
    // in-process instead of over HTTP (the e2e measures the same through the server).
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = new URL(String(input), "http://local");
      const page = await changesSince(rosa, url.searchParams.get("desde"));
      return new Response(JSON.stringify(page), { status: 200 });
    }) as typeof fetch;
    const seen = new Map<string, number>();
    let primed = false;
    const stop = pollChanges({
      url: "/api/cambios",
      fetchImpl,
      onChanges: (changes) => {
        for (const c of changes) seen.set(c.entityId, performance.now());
      },
      onReady: () => {
        primed = true;
      },
    });
    const latencies: number[] = [];
    try {
      await vi.waitFor(() => expect(primed).toBe(true), { timeout: 2000, interval: 20 });
      // Writes land at different points of the poll cycle: the worst case is one interval.
      for (const pause of [0, 310, 570]) {
        await new Promise((r) => setTimeout(r, pause));
        const t0 = performance.now();
        const { id } = await evidence(`Midió el aula con pasos (${pause}).`);
        await vi.waitFor(() => expect(seen.has(id)).toBe(true), { timeout: 1500, interval: 5 });
        latencies.push(seen.get(id)! - t0);
      }
      console.info(
        `change feed write-to-visible (poll every ${POLL_INTERVAL_MS} ms, in-process): ${latencies.map((l) => l.toFixed(0)).join(", ")} ms`,
      );
      expect(Math.max(...latencies)).toBeLessThan(1000);
    } finally {
      stop();
    }
  });
});
