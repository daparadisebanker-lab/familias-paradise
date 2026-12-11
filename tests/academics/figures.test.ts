import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { summariseMonth } from "@/lib/academics/attendance";
import { toCalendarEvent, type EventRow } from "@/lib/academics/events";
import { eventSourceLine } from "@/lib/calendar/events";
import { attendanceSentences, bimesterForm, monthGrid } from "@/lib/academics/figures";
import type { ResultView } from "@/lib/academics/learning";
import { EXAMPLE_SCALE } from "@/lib/academics/scale";
import { dayKind, monthDays, type WeekRow } from "@/lib/academics/school-days";

const result = (bimester: 1 | 2 | 3 | 4, value: string): ResultView => {
  const i = EXAMPLE_SCALE.levels.findIndex((l) => l.value === value);
  return {
    bimester,
    value,
    name: EXAMPLE_SCALE.levels[i]!.name,
    step: i + 1,
    of: 4,
    scaleLabel: EXAMPLE_SCALE.label,
    note: null,
    recordedBy: "Prof. Lucía M.",
    recordedAt: new Date("2027-05-07T22:30:00Z"),
  };
};

describe("bimesterForm (La forma del año)", () => {
  it("a result is a step; the current bimester is in progress; later ones are to come", () => {
    const f = bimesterForm("Matemática", [result(1, "A")], [2, 1, 0, 0], 2, EXAMPLE_SCALE);
    expect(f.columns.map((c) => [c.state, c.step, c.evidence])).toEqual([
      ["resultado", 3, 2],
      ["en_curso", null, 1],
      ["por_venir", null, 0],
      ["por_venir", null, 0],
    ]);
    expect(f.levels.map((l) => l.value)).toEqual(["AD", "A", "B", "C"]);
    expect(f.steps).toBe(4);
    expect(f.scaleLabel).toBe(EXAMPLE_SCALE.label);
  });

  it("a past bimester without a result says so; the table is the text equivalent", () => {
    const f = bimesterForm("Inglés", [result(2, "B")], [0, 3, 1, 0], 3, EXAMPLE_SCALE);
    expect(f.columns[0]!.state).toBe("sin_resultado");
    expect(f.table.rows).toEqual([
      ["I bimestre", "Sin resultado registrado", "ninguna"],
      ["II bimestre", "En proceso (B)", "tres"],
      ["III bimestre", "En curso, sin resultado todavía", "una"],
      ["IV bimestre", "Por venir", "ninguna"],
    ]);
  });
});

const WEEKS: WeekRow[] = [
  { number: 12, starts_on: "2027-05-17", ends_on: "2027-05-21", is_holiday: false },
  { number: 13, starts_on: "2027-05-24", ends_on: "2027-05-28", is_holiday: false },
  { number: 4, starts_on: "2027-03-22", ends_on: "2027-03-26", is_holiday: true },
];

describe("school days and the month", () => {
  it("knows weekends, holiday weeks and days outside the school weeks", () => {
    expect(dayKind(WEEKS, "2027-05-24")).toBe("clase");
    expect(dayKind(WEEKS, "2027-05-29")).toBe("fin_de_semana");
    expect(dayKind(WEEKS, "2027-03-23")).toBe("feriado");
    expect(dayKind(WEEKS, "2027-05-03")).toBe("sin_clases");
    expect(monthDays("2027-02")).toHaveLength(28);
  });

  it("summarises a month: recorded days counted, today still to come, unrecorded days named", () => {
    const rec = (status: "presente" | "tardanza" | "falta_justificada" | "falta") => ({
      status,
      recorded_at: "2027-05-20T13:05:00Z",
      recorded_by: "Prof. Lucía M.",
    });
    const byDay = new Map([
      ["2027-05-17", rec("presente")],
      ["2027-05-18", rec("tardanza")],
      ["2027-05-19", rec("falta_justificada")],
      ["2027-05-24", rec("presente")],
      ["2027-05-25", rec("presente")],
    ]);
    const m = summariseMonth(
      "s1",
      { first_name: "Valentina", stage: "global_primary" },
      "2027-05",
      monthDays("2027-05"),
      WEEKS,
      byDay,
      "2027-05-27",
    );
    expect(m.days.every((d) => d.weekday >= 1 && d.weekday <= 5)).toBe(true);
    expect(m.counts).toEqual({
      presente: 3,
      tardanza: 1,
      falta_justificada: 1,
      falta: 0,
      sin_registro: 3, // 20, 21 and 26 May
    });
    const mark = (d: string) => m.days.find((x) => x.day === d)!.mark;
    expect(mark("2027-05-27")).toBe("por_venir");
    expect(mark("2027-05-28")).toBe("por_venir");
    expect(mark("2027-05-03")).toBe("sin_clases");
    expect(m.lastRecorded?.by).toBe("Prof. Lucía M.");

    const grid = monthGrid(m.days);
    expect(grid.weeks.every((w) => w.length === 5)).toBe(true);
    // 1 May 2027 is a Saturday: the first row is Monday 3 to Friday 7; 31 May is a Monday.
    expect(grid.weeks[0]![0]!.day).toBe("2027-05-03");
    expect(grid.weeks.at(-1)!.map((d) => d?.day ?? null)).toEqual([
      "2027-05-31",
      null,
      null,
      null,
      null,
    ]);
    expect(grid.weeks.flat().filter(Boolean).length).toBe(m.days.length);
  });

  it("says the month in words, never in percentages", () => {
    const s = attendanceSentences({
      presente: 14,
      tardanza: 2,
      falta_justificada: 1,
      falta: 0,
      sin_registro: 0,
    });
    expect(s).toEqual([
      "Asistió dieciséis días.",
      "Llegó tarde dos veces.",
      "Faltó un día, con justificación.",
    ]);
    expect(s.join(" ")).not.toMatch(/%|por ciento/);
    expect(
      attendanceSentences({
        presente: 3,
        tardanza: 0,
        falta_justificada: 0,
        falta: 0,
        sin_registro: 1,
      }),
    ).toEqual([
      "Asistió tres días.",
      "No faltó ningún día.",
      "Un día de clases quedó sin registro.",
    ]);
    expect(
      attendanceSentences({
        presente: 0,
        tardanza: 0,
        falta_justificada: 0,
        falta: 0,
        sin_registro: 0,
      }),
    ).toEqual(["Todavía no hay asistencia registrada este mes."]);
  });
});

describe("toCalendarEvent", () => {
  const row: EventRow = {
    id: "e1",
    kind: "conferencia",
    title: "Reunión con familias",
    body: null,
    starts_on: "2027-06-03",
    ends_on: null,
    at_time: "18:00:00",
    audience: "seccion",
    audience_stage: null,
    audience_grade: null,
    audience_section_id: "sec",
    section_name: "4.º B",
    created_by: "staff-1",
    source: "Registrado por Prof. Lucía M. · Jue 27 may",
    source_page: null,
    is_example: true,
  };

  it("maps a teacher's dated notice to the calendar's one event shape", () => {
    expect(toCalendarEvent(row)).toEqual({
      id: "e1",
      date: "2027-06-03",
      time: "18:00",
      kind: "conferencia",
      title: "Reunión con familias",
      audience: { scope: "section", sections: ["sec"] },
      source: { kind: "registro", line: "Registrado por Prof. Lucía M. · Jue 27 may" },
      example: true,
    });
    const e = toCalendarEvent(row);
    expect(eventSourceLine(e, "familia")).toBe(
      "Registrado por Prof. Lucía M. · Jue 27 may · Fecha de ejemplo",
    );
    expect(toCalendarEvent({ ...row, body: "Dura una hora." }).body).toBe("Dura una hora.");
  });

  it("maps a range to { date, end }, and a known document with its page", () => {
    const e = toCalendarEvent({
      ...row,
      kind: "evaluacion",
      ends_on: "2027-06-08",
      at_time: null,
      audience: "grado",
      audience_stage: "global_secondary",
      audience_grade: 3,
      audience_section_id: null,
      created_by: null,
      source: "Paradise/PLAN_ANUAL_DE_TRABAJO_2026.pdf",
      source_page: "12",
      is_example: false,
    });
    expect(e.date).toBe("2027-06-03");
    expect(e.end).toBe("2027-06-08");
    expect(e.time).toBeUndefined();
    expect(e.audience).toEqual({ scope: "grade", stage: "global_secondary", grades: [3] });
    expect(e.source).toEqual({ kind: "document", document: "plan-anual-2026", page: 12 });
    // Owner's decision 2: families read a generic line; staff the document and page.
    expect(eventSourceLine(e, "familia")).toBe("Fuente: calendario del colegio 2026");
    expect(eventSourceLine(e, "personal")).toMatch(/^Fuente: Plan Anual de Trabajo 2026, p\.\s12$/);
  });

  it("never shows a family the name of a document it does not know", () => {
    const e = toCalendarEvent({
      ...row,
      created_by: null,
      source: "Reglamento de evaluación 2027",
      source_page: "4",
      is_example: false,
    });
    expect(e.source).toEqual({
      kind: "colegio",
      document: "Reglamento de evaluación 2027",
      page: "4",
    });
    expect(eventSourceLine(e, "familia")).toBe("Fuente: calendario del colegio");
    expect(eventSourceLine(e, "personal")).toMatch(
      /^Fuente: Reglamento de evaluación 2027, p\.\s4$/,
    );
  });
});
