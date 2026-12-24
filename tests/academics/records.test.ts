import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  loadAttendanceMonth,
  loadSectionDay,
  markSectionAttendance,
  mySections,
} from "@/lib/academics/attendance";
import { addSectionEvent, loadEvents } from "@/lib/academics/events";
import {
  addEvidence,
  loadLearning,
  loadTeacherLearning,
  setResult,
} from "@/lib/academics/learning";

import { freshDb, SEED, type TestDb } from "../helpers/db";

/**
 * The teacher write paths and the family/student read paths of Aprendizajes, against the
 * seeded database through the real withActor (RLS applies as in the app).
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
const now = () => db.clock.now();
const section4b = async () =>
  (await mySections(db.actors.staff("lucia"))).find((s) => s.name === "4.º B")!;

describe("attendance write path", () => {
  it("a tutor's sections come first; an English teacher sees both of theirs", async () => {
    const lucia = await mySections(db.actors.staff("lucia"));
    expect(lucia[0]).toMatchObject({ name: "4.º B", tutor: true });
    const andres = (await mySections(db.actors.staff("andres"))).map((s) => s.name).sort();
    expect(andres).toEqual(["3.º A", "4.º B"]);
  });

  it("today starts unrecorded; one save records everyone present except the exceptions", async () => {
    const lucia = db.actors.staff("lucia");
    const sec = await section4b();
    const before = await loadSectionDay(lucia, sec.id, TODAY);
    expect(before?.kind).toBe("clase");
    expect(before?.lastRecorded).toBeNull();
    expect(before?.students.every((s) => s.status === null)).toBe(true);

    const done = await markSectionAttendance(
      lucia,
      { sectionId: sec.id, day: TODAY, exceptions: { [S.valentina]: "tardanza" } },
      now(),
    );
    expect(done.changed).toBe(done.students);
    expect(done.absent).toBe(1);
    const after = await loadSectionDay(lucia, sec.id, TODAY);
    expect(after?.students.find((s) => s.studentId === S.valentina)?.status).toBe("tardanza");
    expect(after?.students.filter((s) => s.status === "presente").length).toBe(done.students - 1);
    expect(after?.lastRecorded?.by).toMatch(/Lucía/);
  });

  it("saving again rewrites only what changed, so the feed stays quiet", async () => {
    const lucia = db.actors.staff("lucia");
    const sec = await section4b();
    const again = await markSectionAttendance(
      lucia,
      { sectionId: sec.id, day: TODAY, exceptions: { [S.valentina]: "tardanza" } },
      now(),
    );
    expect(again.changed).toBe(0);
    const fix = await markSectionAttendance(
      lucia,
      { sectionId: sec.id, day: TODAY, exceptions: {} },
      now(),
    );
    expect(fix.changed).toBe(1);
  });

  it("refuses a student of another section, and another tutor's section", async () => {
    const sec = await section4b();
    await expect(
      markSectionAttendance(
        db.actors.staff("lucia"),
        { sectionId: sec.id, day: TODAY, exceptions: { [S.mateo]: "falta" } },
        now(),
      ),
    ).rejects.toThrow(/attendance_student_not_in_section/);
    await expect(
      markSectionAttendance(
        db.actors.staff("diego"),
        { sectionId: sec.id, day: TODAY, exceptions: {} },
        now(),
      ),
    ).rejects.toThrow();
    expect(await loadSectionDay(db.actors.staff("diego"), sec.id, TODAY)).toBeNull();
  });

  it("the family reads the month with today's mark and who recorded it", async () => {
    const month = await loadAttendanceMonth(
      db.actors.guardian("rosa_torres"),
      S.valentina,
      "2027-05",
      TODAY,
    );
    const today = month!.days.find((d) => d.day === TODAY)!;
    expect(today.mark).toBe("presente");
    expect(today.recordedBy).toMatch(/Lucía/);
    expect(month!.months).toEqual(["2027-03", "2027-04", "2027-05"]);
    expect(
      await loadAttendanceMonth(
        db.actors.guardian("milagros_huaman"),
        S.valentina,
        "2027-05",
        TODAY,
      ),
    ).toBeNull();
  });
});

describe("learning write and read paths", () => {
  const MAT = "global_primary:4:mat";

  it("the family reads per subject: curriculum, evidence with who and when, the four bimesters", async () => {
    const view = await loadLearning(db.actors.guardian("rosa_torres"), S.valentina, TODAY);
    expect(view?.now).toMatchObject({ week: 13, bimester: 2 });
    expect(view?.subjects.map((s) => s.key)).toEqual(
      expect.arrayContaining(["mat", "com", "ing", "glo"]),
    );
    const ing = view!.subjects.find((s) => s.key === "ing")!;
    expect(ing.englishTarget).toBe("Meta de 4.º: YLE Movers");
    expect(ing.hoursPerWeek).toBe(7);
    const mat = view!.subjects.find((s) => s.key === "mat")!;
    expect(mat.results.map((r) => r.bimester)).toEqual([1]);
    expect(mat.evidence.length).toBeGreaterThan(0);
    expect(mat.evidence.every((e) => e.recordedBy)).toBe(true);
    // From the published syllabus (SW-08): the unit of this week, never how it is assessed.
    expect(mat.unitsNow.length).toBeGreaterThan(0);
    for (const u of mat.unitsNow)
      expect(Object.keys(u).sort()).toEqual(["canDo", "source", "title"]);
    expect(
      await loadLearning(db.actors.guardian("milagros_huaman"), S.valentina, TODAY),
    ).toBeNull();
  });

  it("a teacher adds evidence and a result; the family sees both; the student sees their own", async () => {
    const lucia = db.actors.staff("lucia");
    const ctx = await loadTeacherLearning(lucia, (await section4b()).id, S.valentina, MAT, TODAY);
    expect(ctx?.students.some((s) => s.id === S.valentina)).toBe(true);
    const statement = ctx!.statements[0]!;
    const { id } = await addEvidence(
      lucia,
      {
        studentId: S.valentina,
        subjectId: MAT,
        statementId: statement.id,
        bimester: 2,
        observedOn: TODAY,
        what: "Explicó a su grupo cómo repartió las fichas en partes iguales.",
        scaleValue: "A",
      },
      now(),
    );
    await setResult(
      lucia,
      { studentId: S.valentina, subjectId: MAT, bimester: 2, scaleValue: "B", note: null },
      now(),
    );
    const view = await loadLearning(db.actors.guardian("rosa_torres"), S.valentina, TODAY);
    const mat = view!.subjects.find((s) => s.key === "mat")!;
    expect(mat.evidence[0]).toMatchObject({ id, observedOn: TODAY, scale: { value: "A" } });
    expect(mat.statements.find((x) => x.id === statement.id)?.evidence.map((e) => e.id)).toContain(
      id,
    );
    expect(mat.results.map((r) => [r.bimester, r.value])).toEqual([
      [1, expect.any(String)],
      [2, "B"],
    ]);
    const own = await loadLearning(db.actors.student("valentina"), S.valentina, TODAY);
    expect(own?.subjects.find((s) => s.key === "mat")?.evidence[0]?.id).toBe(id);
  });

  it("validates input before it reaches the database", async () => {
    await expect(
      addEvidence(
        db.actors.staff("lucia"),
        {
          studentId: S.valentina,
          subjectId: MAT,
          bimester: 2,
          observedOn: TODAY,
          what: "x",
        },
        now(),
      ),
    ).rejects.toThrow();
    await expect(
      setResult(
        db.actors.staff("lucia"),
        { studentId: S.valentina, subjectId: MAT, bimester: 2, scaleValue: "20" },
        now(),
      ),
    ).rejects.toThrow();
  });

  it("writes an audit row for each teacher write, without the text", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ action: string; detail: unknown }>(
        "select action, detail from public.audit_log where action in ('attendance.marked', 'learning.evidence_added', 'learning.result_set') order by at",
      ),
    );
    expect(rows.map((r) => r.action)).toEqual(
      expect.arrayContaining([
        "attendance.marked",
        "learning.evidence_added",
        "learning.result_set",
      ]),
    );
    expect(JSON.stringify(rows)).not.toMatch(/fichas/);
  });
});

describe("school dates and notices", () => {
  it("a teacher's notice reaches the section's families as a CalendarEvent; not another section's", async () => {
    const diego = db.actors.staff("diego");
    const sec3a = (await mySections(diego)).find((s) => s.name === "3.º A")!;
    const { id } = await addSectionEvent(
      diego,
      {
        sectionId: sec3a.id,
        kind: "aviso",
        title: "Traer la autorización firmada",
        startsOn: "2027-06-01",
        body: null,
      },
      now(),
      (name) => `Registrado por ${name} · Jue 27 may`,
    );
    const rosa = await loadEvents(db.actors.guardian("rosa_torres"), { from: TODAY });
    const mine = rosa.find((e) => e.id === id)!;
    expect(mine).toMatchObject({
      kind: "aviso",
      date: "2027-06-01",
      audience: { scope: "section", sections: [sec3a.id] },
    });
    expect(mine.example).toBeUndefined();
    expect(mine.source).toMatchObject({
      kind: "registro",
      line: expect.stringMatching(/^Registrado por /),
    });
    const milagros = await loadEvents(db.actors.guardian("milagros_huaman"), { from: TODAY });
    expect(milagros.some((e) => e.id === id)).toBe(false);
    expect(rosa.filter((e) => e.example).length).toBe(4);
  });
});
