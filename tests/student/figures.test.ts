import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { stepIndex, weekSteps } from "@/app/estudiante/progress";
import {
  goalPaths,
  loadStudentThread,
  pathRuns,
  pathWeeks,
  shapeThread,
  studentKnots,
  threadCounts,
  type StudentWindow,
} from "@/lib/student/figures";
import { myGoals, type StudentGoal } from "@/lib/student/goals";
import { CURRENT_WEEK, DEMO_NOW } from "@/seed";
import { weekAxis } from "@/lib/viz";

import { freshDb, SEED, type TestDb } from "../helpers/db";

const WEEK_ROWS = Array.from({ length: 8 }, (_, i) => {
  const start = new Date(Date.UTC(2027, 2, 1 + i * 7));
  const end = new Date(Date.UTC(2027, 2, 5 + i * 7));
  return {
    number: i + 1,
    starts_on: start.toISOString().slice(0, 10),
    ends_on: end.toISOString().slice(0, 10),
    is_holiday: i + 1 === 4,
    holiday_label: i + 1 === 4 ? "Feriado largo" : null,
  };
});

function win(week: number, over: Partial<StudentWindow> = {}): StudentWindow {
  return {
    id: `w${week}`,
    week,
    weekLabel: `Sem ${week}`,
    pdp: "oficio",
    variant: "global_secondary",
    moment: `Momento ${week}`,
    tutorLine: null,
    question: null,
    mine: true,
    author: null,
    behind: [],
    ...over,
  };
}

const goal = (id: string, shared = false): StudentGoal => ({
  id,
  question: "oficio",
  text: "Una meta",
  progress: "en_desarrollo",
  shared_with_family: shared,
  updated_at: new Date(0),
});

describe("student figures · data shaping", () => {
  it("shapes rows into the thread: sorted, mine from drafted_by, rows grouped by window", () => {
    const t = shapeThread(
      WEEK_ROWS,
      6,
      [
        {
          id: "b",
          number: 5,
          ends_on: "2027-04-02",
          pdp_question: null,
          stage_variant: "dificil",
          moment: "Dos",
          tutor_line: null,
          question: null,
          drafted_by: "staff",
          author: "Prof. Diego R.",
        },
        {
          id: "a",
          number: 2,
          ends_on: "2027-03-12",
          pdp_question: "ser",
          stage_variant: "global_secondary",
          moment: "Uno",
          tutor_line: "Línea",
          question: "¿Qué?",
          drafted_by: "student",
          author: "Prof. Diego R.",
        },
      ],
      [{ window_id: "a", kind: "mapa", label: "Mapa", text: "Texto", source_ref: "mapa:g1" }],
    );
    expect(t.today).toBe(6);
    expect(t.weeks.map((w) => w.state)).toEqual([
      "lectiva",
      "lectiva",
      "lectiva",
      "feriado",
      "lectiva",
      "lectiva",
      "por_venir",
      "por_venir",
    ]);
    expect(t.windows.map((w) => w.id)).toEqual(["a", "b"]);
    expect(t.windows[0]).toMatchObject({ mine: true, author: null, pdp: "ser" });
    expect(t.windows[0]!.behind).toEqual([
      { kind: "mapa", label: "Mapa", text: "Texto", sourceRef: "mapa:g1" },
    ]);
    expect(t.windows[1]).toMatchObject({ mine: false, author: "Prof. Diego R.", behind: [] });
  });

  it("knots link to the window by week, open for a hard week, and name the tutor's windows", () => {
    const knots = studentKnots([win(2), win(5, { variant: "dificil", mine: false, pdp: null })]);
    expect(knots[0]).toEqual({
      week: 2,
      lane: "oficio",
      variant: "ventana",
      label: "Momento 2",
      href: "/estudiante/ventanas/2",
    });
    expect(knots[1]).toMatchObject({
      variant: "dificil",
      lane: null,
      label: "Momento 5 · La escribió su tutoría",
    });
  });

  it("counts are counts: windows, the student's own, questions, «detrás» kinds present", () => {
    const c = threadCounts([
      win(1, { behind: [{ kind: "mapa", label: "m", text: "t", sourceRef: null }] }),
      win(2, {
        pdp: "ser",
        mine: false,
        behind: [
          { kind: "ascend", label: "a", text: "t", sourceRef: null },
          { kind: "mapa", label: "m", text: "t", sourceRef: null },
        ],
      }),
    ]);
    expect(c.total).toBe(2);
    expect(c.mine).toBe(1);
    expect(c.questions).toEqual({ ser: 1, oficio: 1, caracter: 0, contribucion: 0, none: 0 });
    expect(c.behind).toEqual([
      { key: "mapa", label: "Mapa Personal", n: 2 },
      { key: "ascend", label: "Paradise Ascend", n: 1 },
    ]);
  });

  it("a goal's marks come only from mapa rows whose source_ref names it", () => {
    const windows = [
      win(1, { behind: [{ kind: "mapa", label: "m", text: "t", sourceRef: "mapa:g1" }] }),
      win(3, { behind: [{ kind: "mapa", label: "m", text: "t", sourceRef: "mapa:g2" }] }),
      // Same id in another kind of row is not a link to the goal.
      win(5, { behind: [{ kind: "aprendizaje", label: "m", text: "t", sourceRef: "mapa:g1" }] }),
      win(6, { behind: [{ kind: "mapa", label: "m", text: "t", sourceRef: "mapa:g1" }] }),
    ];
    const paths = goalPaths([goal("g1", true), goal("g2"), goal("g3")], windows);
    expect(paths.map((p) => p.marks.map((m) => m.week))).toEqual([[1, 6], [3], []]);
    expect(paths[0]!.marks[0]).toEqual({ week: 1, weekLabel: "Sem 1", windowLabel: "Momento 1" });
  });

  it("a path runs from week 1 to today and breaks at a holiday", () => {
    const axis = weekAxis(WEEK_ROWS, 6);
    const cols = pathWeeks(axis, 6);
    expect(cols.map((w) => w.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(pathRuns(cols)).toEqual([
      [0, 2],
      [4, 5],
    ]);
    // The year is over: the whole axis.
    expect(pathWeeks(weekAxis(WEEK_ROWS, null), null)).toHaveLength(8);
    expect(pathRuns([])).toEqual([]);
  });

  it("the week's path of states follows the progress", () => {
    expect(stepIndex("sin_empezar")).toBe(0);
    expect(weekSteps("con_tutor").map((s) => s.state)).toEqual([
      "hecho",
      "actual",
      "pendiente",
      "pendiente",
    ]);
    expect(weekSteps("entregada").map((s) => s.state)).toEqual([
      "hecho",
      "hecho",
      "hecho",
      "actual",
    ]);
  });
});

describe("student figures · read as the student (row-level security decides)", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());

  const mateo = { kind: "student" as const, id: SEED.students.mateo! };
  const daniela = { kind: "student" as const, id: SEED.students.daniela! };
  const now = new Date(DEMO_NOW);

  it("Mateo's thread: his eleven delivered windows, all his own, today's week marked", async () => {
    const t = await loadStudentThread(mateo, now);
    expect(t.today).toBe(CURRENT_WEEK);
    expect(t.weeks).toHaveLength(40);
    expect(t.windows.map((w) => w.week)).toEqual([1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(t.windows.every((w) => w.mine)).toBe(true);
    // This week's window is still a draft for the tutor: never on the student's thread.
    expect(t.windows.some((w) => w.week === CURRENT_WEEK)).toBe(false);
    expect(t.windows.flatMap((w) => w.behind).length).toBeGreaterThan(0);
  });

  it("another student's thread never holds Mateo's windows", async () => {
    const mine = new Set((await loadStudentThread(mateo, now)).windows.map((w) => w.id));
    const hers = await loadStudentThread(daniela, now);
    expect(hers.windows.some((w) => mine.has(w.id))).toBe(false);
  });

  it("Mateo's goals get marks only from his own windows' mapa rows", async () => {
    const [goals, t] = await Promise.all([myGoals(mateo), loadStudentThread(mateo, now)]);
    const paths = goalPaths(goals, t.windows);
    const marked = paths.flatMap((p) => p.marks.map((m) => m.week));
    const mapaWeeks = t.windows
      .filter((w) => w.behind.some((b) => b.kind === "mapa"))
      .map((w) => w.week);
    expect(marked.length).toBeGreaterThan(0);
    for (const w of marked) expect(mapaWeeks).toContain(w);
  });
});
