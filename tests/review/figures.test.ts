import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Actor } from "@/lib/db";
import {
  authorSteps,
  loadAuthorWeek,
  loadReplyWeek,
  loadStudentYear,
  loadTelar,
  replyWeekCounts,
  reviewProgress,
  stateCounts,
  telarHref,
  telarRows,
  untouched,
  weekState,
  type TelarCurrent,
  type TelarData,
  type TelarStudent,
} from "@/lib/review/figures";
import type { ReviewState } from "@/lib/review/types";

import { freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

type Staff = Actor & { kind: "staff" };
const staff = (key: string) => db.actors.staff(key) as Staff;
// Thursday of week 13, 10:00 a. m. (the demo's now): capture still open.
const THURSDAY = new Date("2027-05-27T10:00:00-05:00");

const cur = (over: Partial<TelarCurrent> = {}): TelarCurrent => ({
  windowId: "w",
  status: null,
  absent: false,
  openFlags: 0,
  ...over,
});

describe("weekState: this week's window as a state mark", () => {
  it("fills as the work goes", () => {
    expect(weekState(cur({ status: null })).state).toBe("sin_momento");
    expect(weekState(cur({ status: "sin_momento", absent: true })).words).toBe(
      "Ausente esta semana",
    );
    expect(weekState(cur({ status: "capturado" })).state).toBe("capturado");
    expect(weekState(cur({ status: "transcrito" })).state).toBe("capturado");
    expect(weekState(cur({ status: "borrador" })).state).toBe("borrador");
    expect(weekState(cur({ status: "listo" })).state).toBe("borrador");
    expect(weekState(cur({ status: "aprobado" })).state).toBe("aprobado");
    expect(weekState(cur({ status: "programado" })).state).toBe("aprobado");
  });

  it("an open observation is por revisar; a hard week has its moment and no draft", () => {
    expect(weekState(cur({ status: "marcado" })).state).toBe("por_revisar");
    expect(weekState(cur({ status: "listo", openFlags: 1 })).state).toBe("por_revisar");
    expect(weekState(cur({ status: "dificil" }))).toEqual({
      state: "capturado",
      words: "Semana difícil: lo escribe usted",
    });
    expect(weekState(cur({ status: "descartado" })).state).toBe("sin_momento");
  });
});

const student = (id: string, over: Partial<TelarStudent> = {}): TelarStudent => ({
  id,
  firstName: id,
  shortName: `${id} X.`,
  delivered: [],
  current: cur(),
  ...over,
});

const base = (role: "tutor" | "teacher", students: TelarStudent[]) =>
  ({
    section: { id: "sec", name: "4.º B", stage: "global_primary", role },
    week: { id: "wk13", number: 13, isHoliday: false, captureOpen: true },
    sectionOff: false,
    students,
  }) satisfies Pick<TelarData, "students" | "section" | "week" | "sectionOff">;

describe("telarRows", () => {
  const ana = student("ana", {
    delivered: [
      { id: "a1", week: 2, pdp: "oficio", variant: "ventana", moment: "Midió.", replied: true },
      { id: "a2", week: 5, pdp: null, variant: "dificil", moment: "Le costó.", replied: false },
    ],
    current: cur({ status: "listo" }),
  });
  const ben = student("ben", { current: cur({ status: null }) });
  const cai = student("cai", { current: cur({ status: null, absent: true }) });

  it("draws a knot per delivered window and this week's state, each with a destination", () => {
    const [a, b, c] = telarRows(base("tutor", [ana, ben, cai]));
    expect(a!.href).toBe(telarHref.student("ana"));
    expect(a!.cells).toEqual([
      {
        week: 2,
        kind: "knot",
        variant: "ventana",
        label: "Oficio · Midió.",
        reply: true,
        href: "/docente/estudiante/ana#semana-2",
      },
      {
        week: 5,
        kind: "knot",
        variant: "dificil",
        label: "Le costó.",
        reply: false,
        href: "/docente/estudiante/ana#semana-5",
      },
      {
        week: 13,
        kind: "state",
        state: "borrador",
        label: "Borrador listo para aprobar",
        href: "/docente/revision?seccion=sec&v=ana:wk13",
      },
    ]);
    // A missing moment while capture is open leads to the capture; an absent student to review.
    expect(b!.cells[0]).toMatchObject({ href: "/docente/captura?seccion=sec&estudiante=ben" });
    expect(c!.cells[0]).toMatchObject({ href: "/docente/revision?seccion=sec&v=cai:wk13" });
    expect(a!.touched).toEqual({ ser: false, oficio: true, caracter: false, contribucion: false });
  });

  it("a teacher who does not review gets capture links only", () => {
    const [a, b] = telarRows(base("teacher", [ana, ben]));
    expect(a!.cells.at(-1)).toMatchObject({ kind: "state", href: undefined });
    expect(b!.cells[0]).toMatchObject({ href: "/docente/captura?seccion=sec&estudiante=ben" });
  });

  it("no state marks on a holiday week or a week without classes", () => {
    const holiday = {
      ...base("tutor", [ben]),
      week: { ...base("tutor", []).week, isHoliday: true },
    };
    expect(telarRows(holiday)[0]!.cells).toEqual([]);
    expect(telarRows({ ...base("tutor", [ben]), sectionOff: true })[0]!.cells).toEqual([]);
  });

  it("a week already delivered shows its knot, not a state", () => {
    const done = student("dan", {
      delivered: [
        { id: "d", week: 13, pdp: "ser", variant: "ventana", moment: "Leyó.", replied: false },
      ],
      current: cur({ status: "entregado" }),
    });
    expect(telarRows(base("tutor", [done]))[0]!.cells.map((c) => c.kind)).toEqual(["knot"]);
  });

  it("carries the row notes it is given", () => {
    expect(
      telarRows(base("tutor", [ben]), new Map([["ben", "Dos semanas sin ventana"]]))[0]!.note,
    ).toBe("Dos semanas sin ventana");
  });
});

describe("untouched and stateCounts", () => {
  it("lists, per question, the students whose windows have not touched it", () => {
    const a = student("ana", {
      delivered: [
        { id: "1", week: 1, pdp: "ser", variant: "ventana", moment: "m", replied: false },
      ],
    });
    const b = student("ben");
    const out = untouched([a, b]);
    expect(out.map((q) => q.question)).toEqual(["ser", "oficio", "caracter", "contribucion"]);
    expect(out[0]!.students.map((s) => s.id)).toEqual(["ben"]);
    expect(out[1]!.students.map((s) => s.id)).toEqual(["ana", "ben"]);
  });

  it("counts this week's states", () => {
    const counts = stateCounts([
      student("a", { current: cur({ status: "listo" }) }),
      student("b", { current: cur({ status: "marcado" }) }),
      student("c", { current: cur({ status: null }) }),
      student("d", { current: cur({ status: "aprobado" }) }),
    ]);
    expect(counts).toEqual({
      sin_momento: 1,
      capturado: 0,
      borrador: 1,
      por_revisar: 1,
      aprobado: 1,
    });
  });
});

describe("reviewProgress: the Friday review as a staircase", () => {
  const row = (state: ReviewState, weekId = "w13", moment: string | null = "m") => ({
    state,
    weekId,
    moment,
  });
  it("counts this week's windows only, and each step holds the next", () => {
    const steps = reviewProgress(
      [
        row("sin_momento", "w13", null),
        row("ausente", "w13", null),
        row("en_borrador"),
        row("lista"),
        row("lista"),
        row("por_revisar"),
        row("la_escribe_usted", "w13", null),
        row("aprobada"),
        row("lista", "w12"),
      ],
      "w13",
    );
    expect(steps.map((s) => [s.key, s.n])).toEqual([
      ["momento", 6],
      ["texto", 4],
      ["controles", 3],
      ["aprobadas", 1],
    ]);
    expect(steps[1]!.note).toBe("1 en preparación");
    expect(steps[2]!.note).toBe("1 por revisar");
    expect(steps[3]!.note).toBe("1 lo escribe usted");
    for (let i = 1; i < steps.length; i++) expect(steps[i]!.n).toBeLessThanOrEqual(steps[i - 1]!.n);
  });
});

describe("replyWeekCounts and authorSteps", () => {
  it("a window counts as read only when every reply on it is read", () => {
    expect(
      replyWeekCounts(12, "Sem 12", [
        { replies: 0, unread: 0 },
        { replies: 2, unread: 1 },
        { replies: 1, unread: 0 },
      ]),
    ).toEqual({ weekNumber: 12, weekLabel: "Sem 12", delivered: 3, replied: 2, read: 1 });
  });
  it("counts authors per step", () => {
    expect(
      authorSteps([
        { coded: true, wrote: true, sent: true, approved: false },
        { coded: false, wrote: false, sent: false, approved: false },
      ]).map((s) => s.n),
    ).toEqual([1, 1, 1, 0]);
  });
  it("whoever wrote counts as having entered with a code", () => {
    expect(
      authorSteps([{ coded: false, wrote: true, sent: false, approved: false }]).map((s) => s.n),
    ).toEqual([1, 1, 0, 0]);
  });
});

describe("loadTelar under each person's own rights", () => {
  it("the tutor of 4.º B sees her section's year, this week's states and replies", async () => {
    const t = await loadTelar(staff("lucia"), { now: THURSDAY });
    expect(t?.section?.name).toBe("4.º B");
    expect(t?.section?.role).toBe("tutor");
    expect(t?.week.number).toBe(13);
    expect(t?.weeks).toHaveLength(40);
    const valentina = t!.students.find((s) => s.firstName === "Valentina")!;
    expect(valentina.delivered.length).toBeGreaterThan(5);
    expect(valentina.delivered.every((w) => w.week < 13)).toBe(true);
    expect(valentina.delivered.some((w) => w.replied)).toBe(true);
    const state = (name: string) =>
      weekState(t!.students.find((s) => s.firstName === name)!.current).state;
    expect(state("Renata")).toBe("sin_momento");
    expect(state("Nicolás")).toBe("capturado");
    expect(state("Lucas")).toBe("borrador");
    expect(state("Gael")).toBe("borrador");
    expect(state("Samuel")).toBe("por_revisar");
  });

  it("a subject teacher with two sections sees both, as a teacher, and never reviews", async () => {
    const t = await loadTelar(staff("andres"), { now: THURSDAY });
    expect(t!.sections.map((s) => s.name).sort()).toEqual(["3.º A", "4.º B"]);
    expect(t!.sections.every((s) => s.role === "teacher")).toBe(true);
    const other = t!.sections.find((s) => s.id !== t!.section!.id)!;
    const t2 = await loadTelar(staff("andres"), { sectionId: other.id, now: THURSDAY });
    expect(t2!.section!.id).toBe(other.id);
    expect(t2!.students.length).toBeGreaterThan(0);
  });

  it("never opens another tutor's section, even when asked for it by id", async () => {
    const lucia = await loadTelar(staff("lucia"), { now: THURSDAY });
    const diego = await loadTelar(staff("diego"), { sectionId: lucia!.section!.id, now: THURSDAY });
    expect(diego!.section!.name).toBe("3.º A");
    expect(diego!.students.some((s) => s.firstName === "Valentina")).toBe(false);
  });

  it("psychology has no section and sees no students", async () => {
    const t = await loadTelar(staff("mariela"), { now: THURSDAY });
    expect(t!.section).toBeNull();
    expect(t!.students).toEqual([]);
  });
});

describe("loadStudentYear", () => {
  it("opens a student of the tutor's section with the year's windows and replies", async () => {
    const y = await loadStudentYear(staff("lucia"), SEED.students.valentina!, THURSDAY);
    expect(y?.student.firstName).toBe("Valentina");
    expect(y!.windows.length).toBeGreaterThan(5);
    expect(y!.windows[0]!.week).toBeGreaterThan(y!.windows.at(-1)!.week);
    expect(y!.windows.some((w) => w.replies.length > 0)).toBe(true);
  });

  it("answers null for a student of another section, as for one that does not exist", async () => {
    expect(await loadStudentYear(staff("diego"), SEED.students.valentina!, THURSDAY)).toBeNull();
    expect(await loadStudentYear(staff("rosa"), SEED.students.valentina!, THURSDAY)).toBeNull();
    expect(await loadStudentYear(staff("lucia"), "not-an-id", THURSDAY)).toBeNull();
  });
});

describe("loadReplyWeek and loadAuthorWeek", () => {
  it("counts the last delivered week of the tutor's sections", async () => {
    const r = await loadReplyWeek(staff("lucia"), THURSDAY);
    expect(r?.weekNumber).toBe(12);
    expect(r!.delivered).toBeGreaterThan(0);
    expect(r!.replied).toBeLessThanOrEqual(r!.delivered);
    expect(r!.read).toBeLessThanOrEqual(r!.replied);
  });

  it("counts the Global Secondary authors of the tutor's sections only", async () => {
    const diego = await loadAuthorWeek(staff("diego"), THURSDAY);
    expect(diego!.map((s) => s.key)).toEqual(["codigo", "escribio", "enviado", "aprobada"]);
    expect(diego![1]!.n).toBeGreaterThan(0);
    const lucia = await loadAuthorWeek(staff("lucia"), THURSDAY);
    expect(lucia!.every((s) => s.n === 0)).toBe(true);
  });
});
