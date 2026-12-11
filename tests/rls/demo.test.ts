import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { addEvidence } from "@/lib/academics/learning";
import { addSectionEvent } from "@/lib/academics/events";
import { markSectionAttendance } from "@/lib/academics/attendance";
import { forgetSharedClock, readSharedClock } from "@/lib/demo/clock";
import { advanceClockToSend, LIVE_START, readLiveState, resetLive } from "@/lib/demo/live";
import { resetEnvCache } from "@/lib/env";

import { approveAs, makeReady, run, windowId } from "../delivery/helpers";
import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/**
 * The live demo's table and functions (0041): only the system writes, only with the
 * fictional seed; the reset returns one student and their section to the start of the
 * script after a whole run (attendance, Momento approved and delivered by the real job,
 * evidence, a section notice, a reply), and leaves everything else as it was.
 */
let db: TestDb;
beforeAll(async () => {
  vi.stubEnv("FAMILIAS_DEMO", "1");
  resetEnvCache();
  db = await freshDb();
});
afterAll(async () => {
  await db.close();
  vi.unstubAllEnvs();
  resetEnvCache();
});

const valentina = () => SEED.students["valentina"]!;
const TODAY = "2027-05-27";
const MAT = "global_primary:4:mat";

const sectionOf = async (student: string) =>
  (
    await db.system((tx) =>
      tx.one<{ section_id: string }>("select section_id from public.students where id = $1", [
        student,
      ]),
    )
  ).section_id;

/** What the reset must bring back: counts and statuses only. */
async function snapshot() {
  const section = await sectionOf(valentina());
  return db.system((tx) =>
    tx.one<Record<string, unknown>>(
      `select
        (select status::text from public.windows where id = $1) as status,
        (select count(*)::int from public.deliveries where window_id = $1) as deliveries,
        (select count(*)::int from public.approvals where window_id = $1) as approvals,
        (select count(*)::int from public.replies where window_id = $1) as replies,
        (select count(*)::int from public.attendance a join public.students s on s.id = a.student_id
          where s.section_id = $2 and a.day >= $3::date) as attendance,
        (select count(*)::int from public.learning_evidence e join public.students s on s.id = e.student_id
          where s.section_id = $2) as evidence,
        (select count(*)::int from public.school_events where audience_section_id = $2) as events,
        (select count(*)::int from public.outbox) as outbox,
        (select count(*)::int from public.windows where status::text in ('entregado','abierto','respondido')) as delivered_all`,
      [windowId("valentina"), section, TODAY],
    ),
  );
}

describeTable("demo_live", () => {
  it("nobody signed in reads or writes it; the functions that write refuse them", async () => {
    const people = [
      db.as.guardian("rosa_torres"),
      db.as.staff("lucia"),
      db.as.staff("karen"),
      db.as.student("mateo"),
      db.as.anon(),
    ];
    for (const s of people) {
      await expectRefused(s.query("select * from public.demo_live"), DENIED);
      await expectRefused(
        s.query("insert into public.demo_live (id, student_id) values (true, $1)", [valentina()]),
        DENIED,
      );
    }
    for (const s of people.slice(0, 4)) {
      await expectRefused(
        s.query("select app.demo_live_reset($1, now(), now())", [valentina()]),
        /demo_live_system_only|permission denied/,
      );
      await expectRefused(
        s.query("select app.demo_live_set($1, now(), now())", [valentina()]),
        /demo_live_system_only|permission denied/,
      );
    }
    await expectRefused(
      db.as.anon().query("select app.demo_live_reset($1, now(), now())", [valentina()]),
      /permission denied/,
    );
  });

  it("the clock is the only thing anyone may read, and only with the fictional seed", async () => {
    expect(await db.as.anon().query("select * from public.demo_live_clock()")).toEqual([]);
    await expectRefused(db.as.anon().query("select app.demo_live_state()"), /permission denied/);
  });
});

describe("the live demo's reset", () => {
  it("returns the student and section to the start after a whole script", async () => {
    forgetSharedClock();
    await resetLive(valentina());
    const start = await snapshot();
    expect(start.status).toBe("sin_momento");
    const lucia = db.actors.staff("lucia");
    expect(await readLiveState(lucia)).toMatchObject({
      studentId: valentina(),
      windowStatus: "sin_momento",
      asistencia: false,
      aprendizaje: false,
      evento: false,
      respuesta: false,
    });
    // The clock is shared: anyone (anon included) reads the same "now".
    const clock = await readSharedClock();
    expect(clock?.anchor.toISOString()).toBe(new Date(LIVE_START).toISOString());

    // 1 attendance
    db.clock.set(LIVE_START);
    const section = await sectionOf(valentina());
    await markSectionAttendance(
      lucia,
      { sectionId: section, day: TODAY, exceptions: { [valentina()]: "tardanza" } },
      db.clock.now(),
    );
    // 2 the Momento: ready, approved by the tutor, delivered by the real job at 4:00 p. m.
    await makeReady(db, "valentina");
    await approveAs(db, "lucia", windowId("valentina"));
    const advanced = await advanceClockToSend(db.clock.now());
    expect(advanced.anchor.toISOString()).toBe(new Date("2027-05-28T21:00:00Z").toISOString());
    db.clock.set("2027-05-28T16:00:00-05:00");
    await run(db);
    // 3 evidence, 4 a section notice
    await addEvidence(
      lucia,
      {
        studentId: valentina(),
        subjectId: MAT,
        bimester: 2,
        observedOn: TODAY,
        what: "Midió el patio.",
      },
      db.clock.now(),
    );
    await addSectionEvent(
      lucia,
      { sectionId: section, kind: "evaluacion", title: "Feria de lectura", startsOn: "2027-06-02" },
      db.clock.now(),
      (n) => `Registrado por ${n}`,
    );
    // 5 the family replies
    await db.as
      .guardian("rosa_torres")
      .query("insert into public.replies (window_id, guardian_id, text) values ($1, $2, $3)", [
        windowId("valentina"),
        SEED.guardians["rosa_torres"],
        "Gracias por contarnos.",
      ]);
    const done = await readLiveState(lucia);
    expect(done).toMatchObject({
      asistencia: true,
      aprendizaje: true,
      evento: true,
      respuesta: true,
    });
    expect(["entregado", "abierto", "respondido"]).toContain(done?.windowStatus);
    const end = await snapshot();
    expect(end.deliveries).toBeGreaterThan(0);
    expect(end.replies).toBe(1);

    // Reset, twice (repeatable), and the start is back.
    await resetLive(valentina());
    await resetLive(valentina());
    const again = await snapshot();
    expect({ ...again, outbox: undefined, delivered_all: undefined }).toEqual({
      ...start,
      outbox: undefined,
      delivered_all: undefined,
    });
    // Other students delivered by the same job stay delivered (the reset is scoped).
    expect(Number(again.delivered_all)).toBeGreaterThanOrEqual(Number(start.delivered_all));
    expect(await readLiveState(lucia)).toMatchObject({ asistencia: false, respuesta: false });
    // Audited.
    const audits = await db.system((tx) =>
      tx.query("select id from public.audit_log where action = 'demo.live.reset'"),
    );
    expect(audits.length).toBeGreaterThanOrEqual(3);
  });

  it("refuses an unknown student, and refuses without the fictional seed", async () => {
    await expectRefused(
      db.system((tx) =>
        tx.query("select app.demo_live_reset($1, now(), now())", [
          "00000000-0000-4000-8000-000000000000",
        ]),
      ),
    );
    await db.system((tx) => tx.query("delete from public.demo_seed"));
    await expectRefused(
      db.system((tx) => tx.query("select app.demo_live_reset($1, now(), now())", [valentina()])),
      /demo_live_requires_demo_seed/,
    );
    forgetSharedClock();
    expect(await readSharedClock()).toBeNull();
    expect(await readLiveState(db.actors.staff("lucia"))).toBeNull();
  });
});

describe("change kinds added for the live demo (0040, 0602): readable exactly when the row is", () => {
  const readers = () => [
    db.as.guardian("rosa_torres"),
    db.as.guardian("milagros_huaman"),
    db.as.staff("lucia"),
    db.as.staff("diego"),
    db.as.staff("karen"),
    db.as.student("mateo"),
  ];

  async function sameRule(kind: string, table: string, id: string) {
    for (const s of readers()) {
      const row = await s.query(`select id from public.${table} where id = $1`, [id]);
      const change = await s.query(
        "select id from public.changes where kind = $1 and entity_id = $2",
        [kind, id],
      );
      expect(change.length > 0, `${kind} for ${JSON.stringify(s.actor)}`).toBe(row.length > 0);
    }
  }

  it("conversacion: a conversation request", async () => {
    const w12 = SEED.window("valentina", 12);
    const [row] = await db.as
      .guardian("rosa_torres")
      .query<{ id: string }>(
        "insert into public.conversation_requests (window_id, guardian_id, kind) values ($1, $2, 'conversacion') returning id",
        [w12, SEED.guardians["rosa_torres"]],
      );
    await sameRule("conversacion", "conversation_requests", row!.id);
  });

  it("ascend: a tutor's Ascend record", async () => {
    const [row] = await db.as.staff("diego").query<{ id: string }>(
      `insert into public.ascend_records (student_id, step_key, kind, note, occurred_on, staff_id, by_student)
         values ($1, 'intereses', 'conversacion', 'Conversamos sobre lo que le gusta.', '2027-05-27', $2, false)
         returning id`,
      [SEED.students["mateo"], SEED.staff["diego"]],
    );
    await sameRule("ascend", "ascend_records", row!.id);
  });

  it("demo: no content, readable by anyone signed in, never by anon", async () => {
    // The resets above wrote `demo` changes.
    const rows = await db.as
      .guardian("milagros_huaman")
      .query("select entity_id from public.changes where kind = 'demo'");
    expect(rows.length).toBeGreaterThan(0);
    await expectRefused(db.as.anon().query("select id from public.changes"), DENIED);
  });
});
