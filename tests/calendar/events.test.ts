import { describe, expect, it } from "vitest";

import {
  eventTime,
  forViewer,
  gradeOfSection,
  isFor,
  mergeSources,
  sourceLine,
  upcoming,
  type CalendarEvent,
} from "@/lib/calendar";

const ev = (over: Partial<CalendarEvent> & Pick<CalendarEvent, "id" | "date">): CalendarEvent => ({
  kind: "aviso",
  title: over.id,
  audience: { scope: "all" },
  source: { kind: "demo" },
  ...over,
});

describe("mergeSources", () => {
  it("keeps the first source of a repeated id, drops malformed entries, sorts", () => {
    const doc = ev({
      id: "x",
      date: "2027-06-01",
      source: { kind: "document", document: "plan-anual-2026", page: 4 },
    });
    const merged = mergeSources(
      [doc],
      [ev({ id: "x", date: "2027-06-09" }), ev({ id: "a", date: "2027-05-01" })],
      [
        ev({ id: "bad-day", date: "1 jun 2027" }),
        ev({ id: "bad-end", date: "2027-06-01", end: "junio" }),
        { ...ev({ id: "bad-kind", date: "2027-06-01" }), kind: "cumpleanos" as never },
      ],
    );
    expect(merged.map((e) => e.id)).toEqual(["a", "x"]);
    expect(merged[1]!.source).toEqual(doc.source);
    expect(mergeSources()).toEqual([]);
  });
});

describe("audience", () => {
  const valentina = { stage: "global_primary", sectionName: "4.º B", sectionId: "s-4b" } as const;
  const thiago = { stage: "early_years", sectionName: "Sala de 4 años" } as const;

  it("reads grades from section names", () => {
    expect(gradeOfSection("4.º B")).toBe(4);
    expect(gradeOfSection("1.º A")).toBe(1);
    expect(gradeOfSection("Sala de 4 años")).toBe(4);
    expect(gradeOfSection("Sala de 3 años")).toBe(3);
    expect(gradeOfSection("Cuna")).toBeNull();
  });

  it("all, stage, grade, section", () => {
    expect(isFor({ scope: "all" }, valentina)).toBe(true);
    expect(isFor({ scope: "stage", stages: ["global_primary"] }, valentina)).toBe(true);
    expect(isFor({ scope: "stage", stages: ["early_years"] }, valentina)).toBe(false);
    expect(isFor({ scope: "grade", stage: "global_primary", grades: [4, 5] }, valentina)).toBe(
      true,
    );
    expect(isFor({ scope: "grade", stage: "global_primary", grades: [3] }, valentina)).toBe(false);
    // Grade 4 of another stage is not this child's grade.
    expect(isFor({ scope: "grade", stage: "global_secondary", grades: [4] }, valentina)).toBe(
      false,
    );
    expect(isFor({ scope: "grade", stage: "early_years", grades: [4] }, thiago)).toBe(true);
    expect(isFor({ scope: "section", sections: ["4.º B"] }, valentina)).toBe(true);
    expect(isFor({ scope: "section", sections: ["s-4b"] }, valentina)).toBe(true);
    expect(isFor({ scope: "section", sections: ["4.º A"] }, valentina)).toBe(false);
    expect(isFor({ scope: "section", sections: ["4.º B"] }, thiago)).toBe(false);
  });

  it("an explicit grade wins over the section name; no grade means no grade match", () => {
    const v = { stage: "global_primary", grade: 5, sectionName: "4.º B" } as const;
    expect(isFor({ scope: "grade", stage: "global_primary", grades: [5] }, v)).toBe(true);
    expect(
      isFor({ scope: "grade", stage: "global_primary", grades: [4] }, { stage: "global_primary" }),
    ).toBe(false);
  });

  it("forViewer keeps only the child's dates", () => {
    const list = [
      ev({ id: "all", date: "2027-05-01" }),
      ev({ id: "ey", date: "2027-05-02", audience: { scope: "stage", stages: ["early_years"] } }),
      ev({ id: "4b", date: "2027-05-03", audience: { scope: "section", sections: ["4.º B"] } }),
    ];
    expect(forViewer(list, valentina).map((e) => e.id)).toEqual(["all", "4b"]);
    expect(forViewer(list, thiago).map((e) => e.id)).toEqual(["all", "ey"]);
  });
});

describe("upcoming", () => {
  const now = new Date("2027-05-27T10:00:00-05:00");
  const list = [
    ev({ id: "momento", date: "2027-05-28", time: "16:00", kind: "momento" }),
    ev({ id: "this-morning", date: "2027-05-27", time: "09:00" }),
    ev({ id: "today", date: "2027-05-27" }),
    ev({ id: "yesterday", date: "2027-05-26" }),
    ev({ id: "range", date: "2027-05-20", end: "2027-05-28" }),
    ev({ id: "later", date: "2027-06-15" }),
  ];

  it("keeps what is not over, in order, up to the limit", () => {
    expect(upcoming(list, now, 10).map((e) => e.id)).toEqual([
      "range",
      "today",
      "momento",
      "later",
    ]);
    expect(upcoming(list, now, 2).map((e) => e.id)).toEqual(["range", "today"]);
    expect(upcoming(list, now, 0)).toEqual([]);
  });

  it("a timed date drops at its time; filters by kind", () => {
    const after = new Date("2027-05-28T16:00:00-05:00");
    expect(upcoming(list, after, 10).map((e) => e.id)).toEqual(["range", "later"]);
    expect(upcoming(list, now, 10, ["momento"]).map((e) => e.id)).toEqual(["momento"]);
  });
});

describe("sourceLine", () => {
  it("says where each date comes from", () => {
    expect(sourceLine({ kind: "document", document: "plan-anual-2026", page: 12 })).toBe(
      "Fuente: Plan Anual de Trabajo 2026, p. 12",
    );
    expect(sourceLine({ kind: "document", document: "reglamento-interno", page: 3 })).toBe(
      "Fuente: Reglamento Interno, p. 3",
    );
    expect(
      sourceLine({ kind: "norma", norm: "Decreto Legislativo N.° 713", article: "art. 6" }),
    ).toBe("Fuente: Decreto Legislativo N.° 713, art. 6");
    expect(sourceLine({ kind: "app", origin: "semanas" })).toBe(
      "Fuente: calendario semanal de Familias Paradise",
    );
    expect(sourceLine({ kind: "app" })).toBe("Fuente: calendario semanal de Familias Paradise");
    expect(
      sourceLine({
        kind: "app",
        origin: "registro",
        recordedBy: "la tutoría",
        recordedAt: "2027-05-21T15:10:00-05:00",
      }),
    ).toBe("Registrado por la tutoría el Vie 21 may");
    expect(sourceLine({ kind: "app", origin: "registro" })).toBe("Registrado por el colegio");
    expect(sourceLine({ kind: "demo" })).toBe("Fecha de ejemplo");
  });

  it("formats a date's time in es-PE", () => {
    expect(eventTime({ date: "2027-05-28", time: "16:00" })).toBe("4:00 p. m.");
    expect(eventTime({ date: "2027-05-28" })).toBeNull();
  });
});
