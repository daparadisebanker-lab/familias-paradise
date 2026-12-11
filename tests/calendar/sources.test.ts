import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CALENDAR_SOURCE_FILES,
  documentEvents,
  holidayEvents,
  pendingSources,
  schoolCalendar,
} from "@/lib/calendar/sources";

const dir = join(import.meta.dirname, "..", "..", "content", "calendar");

describe("content/calendar", () => {
  it("has one file per source the brief names, and every one is loaded", () => {
    expect(readdirSync(dir).sort()).toEqual([
      "feriados-peru-2027.json",
      "pei-2026.json",
      "plan-anual-2026.json",
      "reglamento-interno.json",
    ]);
    expect(CALENDAR_SOURCE_FILES.map((f) => `${f.id}.json`).sort()).toEqual(
      readdirSync(dir).sort(),
    );
  });

  it("every file is valid; a pending file holds no dates (nothing invented)", () => {
    for (const f of CALENDAR_SOURCE_FILES) {
      const raw = JSON.parse(readFileSync(join(dir, `${f.id}.json`), "utf8"));
      const events = f.kind === "document" ? documentEvents(raw) : holidayEvents(raw);
      if (raw.header.status === "pendiente") expect(events, f.id).toEqual([]);
    }
  });

  it("today every source is pending, so the school calendar is empty", () => {
    expect(pendingSources()).toEqual([
      "Plan Anual de Trabajo 2026",
      "Proyecto Educativo Institucional 2026",
      "Reglamento Interno",
      "Feriados nacionales del Perú 2027",
    ]);
    expect(schoolCalendar()).toEqual([]);
  });
});

const pendingDoc = {
  header: {
    document: "plan-anual-2026",
    title: "Plan Anual de Trabajo 2026",
    file: "Paradise/PLAN_ANUAL_DE_TRABAJO_2026.pdf",
    status: "pendiente",
    note: "Fuente pendiente: el PDF no está en este espacio de trabajo.",
  },
  events: [] as unknown[],
};
const entry = {
  id: "bim1-informe",
  date: "2027-05-14",
  kind: "informe",
  title: "Entrega del informe del primer bimestre",
  audience: { scope: "all" },
  page: 12,
};

describe("the schemas", () => {
  it("refuse a date in a pending file", () => {
    expect(() => documentEvents({ ...pendingDoc, events: [entry] })).toThrow();
  });

  it("read a confirmed file, each entry with its page", () => {
    const confirmed = {
      header: { ...pendingDoc.header, status: "confirmado", readOn: "2027-01-10" },
      events: [
        entry,
        {
          ...entry,
          id: "bim1-revision",
          kind: "revision_bimestre",
          end: "2027-05-21",
          quote: "Revisión del I bimestre",
        },
      ],
    };
    const events = documentEvents(confirmed);
    expect(events[0]).toEqual({
      id: "plan-anual-2026:bim1-informe",
      date: "2027-05-14",
      kind: "informe",
      title: "Entrega del informe del primer bimestre",
      audience: { scope: "all" },
      source: { kind: "document", document: "plan-anual-2026", page: 12 },
    });
    expect(events[1]!.source).toMatchObject({ quote: "Revisión del I bimestre" });
  });

  it("refuse an entry without a page, a reversed range, an unknown kind or document", () => {
    const confirmedHeader = { ...pendingDoc.header, status: "confirmado", readOn: "2027-01-10" };
    const noPage = Object.fromEntries(Object.entries(entry).filter(([k]) => k !== "page"));
    for (const bad of [
      noPage,
      { ...entry, end: "2027-05-01" },
      { ...entry, kind: "cumpleanos" },
      { ...entry, audience: { scope: "grade", stage: "global_primary", grades: [] } },
      { ...entry, date: "14/05/2027" },
    ]) {
      expect(() => documentEvents({ header: confirmedHeader, events: [bad] })).toThrow();
    }
    expect(() =>
      documentEvents({
        header: { ...confirmedHeader, document: "calendario-inventado" },
        events: [entry],
      }),
    ).toThrow();
    expect(() => documentEvents({ header: confirmedHeader, events: [] })).toThrow();
  });

  it("holidays need the official source they were checked against, and cite their norm", () => {
    const holiday = {
      id: "trabajo",
      date: "2027-05-01",
      title: "Día del Trabajo",
      norm: "Decreto Legislativo N.° 713",
      article: "art. 6",
    };
    const header = {
      title: "Feriados nacionales del Perú 2027",
      status: "confirmado",
      readOn: "2027-01-05",
    };
    expect(() => holidayEvents({ header, events: [holiday] })).toThrow();
    const events = holidayEvents({
      header: { ...header, verifiedAgainst: "gob.pe (consultado el 5 ene 2027)" },
      events: [holiday],
    });
    expect(events).toEqual([
      {
        id: "feriado:trabajo",
        date: "2027-05-01",
        kind: "feriado",
        title: "Día del Trabajo",
        audience: { scope: "all" },
        source: { kind: "norma", norm: "Decreto Legislativo N.° 713", article: "art. 6" },
      },
    ]);
  });
});
