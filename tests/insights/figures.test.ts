import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { formatDateTime } from "@/lib/format";
import type { LeaderRef } from "@/lib/insights/dashboard";
import {
  equitySections,
  figureAxis,
  loadFigures,
  stageAttr,
  telaRows,
  trendSeries,
  weekSteps,
  type FigureCell,
  type FigureWeekRow,
} from "@/lib/insights/figures";

import { DEMO_NOW, freshDb, type TestDb } from "../helpers/db";

const NBSP = " ";

function week(n: number, extra: Partial<FigureWeekRow> = {}): FigureWeekRow {
  const monday = new Date(Date.UTC(2027, 2, 1 + (n - 1) * 7));
  const friday = new Date(monday.getTime() + 4 * 86_400_000);
  return {
    id: `w${n}`,
    number: n,
    starts_on: monday.toISOString().slice(0, 10),
    ends_on: friday.toISOString().slice(0, 10),
    send_at: new Date(friday.getTime() + 21 * 3_600_000),
    is_holiday: false,
    holiday_label: null,
    ...extra,
  };
}

function cell(
  week_id: string,
  section: "4b" | "3a" | "ey",
  delivered: number,
  extra: Partial<FigureCell> = {},
): FigureCell {
  const base = {
    "4b": { section_name: "4.º B", stage: "global_primary" as const, enrolled: 18 },
    "3a": { section_name: "3.º A", stage: "global_secondary" as const, enrolled: 16 },
    ey: { section_name: "Sala de 4 años", stage: "early_years" as const, enrolled: 15 },
  }[section];
  return {
    week_id,
    section_id: section,
    no_classes: false,
    delivered,
    opened_before_monday: Math.max(0, delivered - 2),
    replied: delivered > 10 ? 1 : 0,
    ...base,
    ...extra,
  };
}

const weekNumber = new Map([
  ["w1", 1],
  ["w2", 2],
  ["w3", 3],
]);

describe("figureAxis", () => {
  const weeks = [1, 2, 3, 4, 5, 6].map((n) => week(n, n === 2 ? { is_holiday: true } : {}));

  it("runs from week 1 to the week in progress, nothing later", () => {
    const axis = figureAxis(weeks, 4, weeks[2]!.send_at);
    expect(axis.map((w) => w.number)).toEqual([1, 2, 3, 4]);
    expect(axis[1]!.state).toBe("feriado");
    expect(axis[3]!.state).toBe("lectiva");
  });

  it("outside the school year, it runs to the last week sent", () => {
    const axis = figureAxis(weeks, null, new Date(weeks[4]!.send_at.getTime() + 1));
    expect(axis.map((w) => w.number)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("la tela", () => {
  const rows = telaRows(
    [
      cell("w1", "4b", 3),
      cell("w2", "4b", 17),
      cell("w1", "3a", 0, { no_classes: true }),
      cell("w2", "3a", 16),
      cell("w2", "ey", 15),
      // A week that was not sent is never drawn.
      cell("w9", "ey", 15),
    ],
    weekNumber,
    (n) => `/direccion?semana=${n}`,
  );

  it("one row per section, stages in the school's order, the stage as a labelled tag", () => {
    expect(rows.map((r) => r.label)).toEqual([
      `Sala de${NBSP}4${NBSP}años`,
      `4.º${NBSP}B`,
      `3.º${NBSP}A`,
    ]);
    expect(rows.map((r) => r.note)).toEqual(["Early Years", "Global Primary", "Global Secondary"]);
    expect(rows[1]!.stage).toBe("global-primary");
  });

  it("each sent week is a share square of the section, linked to that week", () => {
    expect(rows[1]!.cells).toEqual([
      {
        week: 1,
        kind: "share",
        n: 3,
        of: 18,
        href: "/direccion?semana=1",
        label: "3 de 18 estudiantes recibieron su Momento",
      },
      {
        week: 2,
        kind: "share",
        n: 17,
        of: 18,
        href: "/direccion?semana=2",
        label: "17 de 18 estudiantes recibieron su Momento",
      },
    ]);
    expect(rows[0]!.cells.map((c) => c.week)).toEqual([2]);
  });

  it("each row ends with the section's students: the whole every square fills to", () => {
    expect(rows.map((r) => r.aside)).toEqual([
      { estudiantes: { kind: "count", n: 15 } },
      { estudiantes: { kind: "count", n: 18 } },
      { estudiantes: { kind: "count", n: 16 } },
    ]);
  });

  it("a week without classes is a dashed square that says so", () => {
    expect(rows[2]!.cells[0]).toMatchObject({ n: 0, of: 0, label: "Sin clases esta semana" });
  });
});

describe("tendencia", () => {
  it("sums the sections per sent week; delivered out of the students, opened and replied out of the delivered", () => {
    const [delivered, opened, replied] = trendSeries(
      [cell("w1", "4b", 3), cell("w1", "3a", 2), cell("w2", "4b", 17), cell("w9", "4b", 18)],
      weekNumber,
    );
    expect(delivered!.values).toEqual([
      { week: 1, n: 5 },
      { week: 2, n: 17 },
    ]);
    expect(delivered!.of).toEqual([
      { week: 1, n: 34 },
      { week: 2, n: 18 },
    ]);
    expect(opened!.values).toEqual([
      { week: 1, n: 1 },
      { week: 2, n: 15 },
    ]);
    expect(opened!.of).toEqual(delivered!.values);
    expect(replied!.of).toEqual(delivered!.values);
    expect(replied!.values).toEqual([
      { week: 1, n: 0 },
      { week: 2, n: 1 },
    ]);
  });
});

describe("el recorrido de la semana", () => {
  const t = {
    enrolled: 52,
    with_moment: 48,
    drafted: 40,
    approved_by_deadline: 47,
    delivered: 47,
    opened_before_monday: 34,
    replied: 3,
  };
  const sendAt = new Date("2027-05-21T21:00:00Z");

  it("six steps, from the moment to the reply, as counts", () => {
    const steps = weekSteps(t, true, sendAt);
    expect(steps.map((s) => s.n)).toEqual([48, 40, 47, 47, 34, 3]);
    expect(steps[3]!.note).toBe(formatDateTime(sendAt));
  });

  it("each count names its whole, the same one the rest of the screen uses", () => {
    const steps = weekSteps(t, true, sendAt);
    // Moments and deliveries of the students; drafts and approvals of the moments;
    // openings and replies of the windows delivered (as in the opening and the table).
    expect(steps.map((s) => s.of)).toEqual([52, 48, 48, 52, 47, 47]);
  });

  it("before the Friday send, the last three steps say they are still to come", () => {
    const steps = weekSteps(
      { ...t, delivered: 0, opened_before_monday: 0, replied: 0 },
      false,
      sendAt,
    );
    expect(steps.slice(3).map((s) => s.note)).toEqual(["Por venir", "Por venir", "Por venir"]);
    expect(steps[2]!.note).toBe("De los momentos · hasta ahora");
    // Nothing delivered yet: no whole to count the last three steps out of.
    expect(steps.slice(3).map((s) => s.of)).toEqual([undefined, undefined, undefined]);
  });
});

describe("equidad", () => {
  it("every section, in the school's order, with zero where nobody waits", () => {
    const out = equitySections(
      [
        { section_id: "3a", section_name: "3.º A", stage: "global_secondary", students: 0 },
        { section_id: "4b", section_name: "4.º B", stage: "global_primary", students: 2 },
        { section_id: "ey", section_name: "Sala de 4 años", stage: "early_years", students: 0 },
      ],
      [
        { section_id: "4b", enrolled: 18 },
        { section_id: "ey", enrolled: 15 },
      ],
    );
    expect(out.map((s) => [s.section_id, s.without, s.enrolled])).toEqual([
      ["ey", 0, 15],
      ["4b", 2, 18],
      // No row for the week (no enrolment known): the marks are only the students waiting.
      ["3a", 0, 0],
    ]);
  });

  it("maps database stages to the stage tokens", () => {
    expect(stageAttr("global_secondary")).toBe("global-secondary");
    expect(stageAttr("early_years")).toBe("early-years");
  });
});

describe("loadFigures, under the person's own claims", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());
  const now = new Date(DEMO_NOW);
  const href = (n: number) => `/direccion?semana=${n}`;

  it("leadership: every section, every sent week, the week in progress marked", async () => {
    const f = await loadFigures(db.actors.staff("teresa") as LeaderRef, now, 2027, href);
    expect(f.today).toBe(13);
    expect(f.weeks.at(-1)!.number).toBe(13);
    expect(f.sent.at(-1)).toBe(12);
    expect(f.sent).not.toContain(4); // the holiday
    expect(f.tela.map((r) => r.note)).toEqual([
      ...Array<string>(3).fill("Early Years"),
      ...Array<string>(3).fill("Global Primary"),
      ...Array<string>(4).fill("Global Secondary"),
    ]);
    // Week 12 matches the dashboard's own count (150 of 168; 4.º A joined in seed revision 3).
    const w12 = f.tela.flatMap((r) => r.cells.filter((c) => c.week === 12));
    expect(w12.reduce((a, c) => a + (c.kind === "share" ? c.n : 0), 0)).toBe(150);
    expect(f.trend[0]!.values.find((v) => v.week === 12)?.n).toBe(150);
  });

  it("a coordinator: only the stages assigned to them", async () => {
    const f = await loadFigures(db.actors.staff("rosa") as LeaderRef, now, 2027, href);
    expect(f.tela.map((r) => r.note)).toEqual([
      ...Array<string>(3).fill("Global Primary"),
      ...Array<string>(4).fill("Global Secondary"),
    ]);
  });

  it("anyone else is refused by the database", async () => {
    await expect(
      loadFigures(db.actors.staff("lucia") as LeaderRef, now, 2027, href),
    ).rejects.toThrow(/forbidden/);
  });
});
