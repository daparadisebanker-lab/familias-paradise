import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  ascendFigure,
  attendanceFigure,
  buildDoors,
  doorLine,
  loadDoorFacts,
  mondayOf,
  type DoorFacts,
} from "@/lib/family/doors";
import { loadFamilyYears } from "@/lib/family/figures";
import { loadHome } from "@/lib/family/queries";
import { formatShortDate } from "@/lib/format";
import { loadChildWorld } from "@/lib/family/world";

import { freshDb, SEED, type TestDb } from "../helpers/db";

/** Inicio's doors (DESIGN_GUIDE §13): one per child, every line from a real row. */

const EMPTY: DoorFacts = {
  evidence: null,
  ascend: null,
  ascendCount: 0,
  week: [],
  lastAttendance: null,
  holiday: false,
};

describe("door lines (pure)", () => {
  it("a short «puede hacer» statement says what the evidence shows, with its source", () => {
    const line = doorLine(
      {
        ...EMPTY,
        evidence: {
          what: "Lo presentó ante su aula.",
          subject: "Matemática",
          on: "2027-05-24",
          statement: "Plantea ecuaciones sencillas",
        },
      },
      "2027-05-27",
    );
    expect(line).toEqual({
      text: "Plantea ecuaciones sencillas: lo presentó ante su aula.",
      source: `Evidencia · Matemática · ${formatShortDate("2027-05-24")}`,
    });
  });

  it("without a statement, the subject names the evidence", () => {
    const line = doorLine(
      {
        ...EMPTY,
        evidence: { what: "Midió el patio", subject: "Ciencia", on: "2027-05-20", statement: null },
      },
      "2027-05-27",
    );
    expect(line?.text).toBe("Nueva evidencia en Ciencia: midió el patio.");
  });

  it("a newer Paradise Ascend record wins over an older evidence", () => {
    const line = doorLine(
      {
        ...EMPTY,
        evidence: { what: "x", subject: "Arte", on: "2027-05-10", statement: null },
        ascend: { note: "entrevistó a un ingeniero", on: "2027-05-19", byStudent: false },
      },
      "2027-05-27",
    );
    expect(line).toEqual({
      text: "Entrevistó a un ingeniero.",
      source: `Paradise Ascend · ${formatShortDate("2027-05-19")}`,
    });
  });

  it("today's late arrival or absence comes before the work; a plain «presente» does not", () => {
    const work = {
      ...EMPTY,
      evidence: { what: "Midió el patio", subject: "Ciencia", on: "2027-05-20", statement: null },
    };
    expect(
      doorLine(
        { ...work, lastAttendance: { day: "2027-05-27", status: "tardanza" } },
        "2027-05-27",
      ),
    ).toEqual({
      text: "Llegó tarde hoy.",
      source: `Asistencia · ${formatShortDate("2027-05-27")}`,
    });
    expect(
      doorLine({ ...work, lastAttendance: { day: "2027-05-27", status: "presente" } }, "2027-05-27")
        ?.text,
    ).toBe("Nueva evidencia en Ciencia: midió el patio.");
    // Yesterday's lateness is not news on the door: the work leads again.
    expect(
      doorLine({ ...work, lastAttendance: { day: "2027-05-26", status: "falta" } }, "2027-05-27")
        ?.text,
    ).toBe("Nueva evidencia en Ciencia: midió el patio.");
  });

  it("falls back to attendance, and says nothing when there is no row", () => {
    expect(
      doorLine(
        { ...EMPTY, lastAttendance: { day: "2027-05-27", status: "presente" } },
        "2027-05-27",
      )?.text,
    ).toBe("Asistió hoy.");
    expect(doorLine(EMPTY, "2027-05-27")).toBeNull();
    expect(doorLine(undefined, "2027-05-27")).toBeNull();
  });

  it("dates read as the rest of the app writes them («Lun 24 may»)", () => {
    expect(formatShortDate("2027-05-24").replace(/\s/gu, " ")).toBe("Lun 24 may");
  });

  it("the week starts on Monday, Sunday included", () => {
    expect(mondayOf("2027-05-27")).toBe("2027-05-24");
    expect(mondayOf("2027-05-24")).toBe("2027-05-24");
    expect(mondayOf("2027-05-30")).toBe("2027-05-24");
  });

  it("the week's days: present, absent, not recorded, still to come", () => {
    const fig = attendanceFigure(
      {
        ...EMPTY,
        week: [
          { day: "2027-05-24", status: "presente" },
          { day: "2027-05-25", status: "falta" },
          { day: "2027-05-26", status: "tardanza" },
        ],
      },
      "2027-05-28",
    );
    expect(fig.kind).toBe("dias");
    if (fig.kind !== "dias") return;
    expect(fig.days.map((d) => d.state)).toEqual([
      "presente",
      "ausente",
      "presente",
      "sin_registro",
      "por_venir",
    ]);
    expect(fig.caption).toBe("Esta semana · vino 2 de 3 días");
    const holiday = attendanceFigure({ ...EMPTY, holiday: true }, "2027-05-28");
    expect(holiday.caption).toBe("Esta semana no hay clases");
  });

  it("Paradise Ascend's figure is for 3.º to 5.º with records only", () => {
    expect(ascendFigure(2, 4)).toBeNull();
    expect(ascendFigure(3, 0)).toBeNull();
    expect(ascendFigure(3, 2)).toMatchObject({ kind: "ascend", step: 0 });
    expect(ascendFigure(5, 1)).toMatchObject({
      step: 2,
      caption: "Paradise Ascend · 5.º · Decide y postula",
    });
  });
});

describe("doors from the seed (read as the guardian)", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());

  it("Rosa has three doors, eldest first, each into that child's world", async () => {
    const actor = db.actors.guardian("rosa_torres");
    const now = db.clock.now();
    const home = await loadHome(actor, now);
    const children = home!.children;
    const ids = children.map((c) => c.student.id);
    const [years, facts] = await Promise.all([
      loadFamilyYears(actor, ids, now),
      loadDoorFacts(actor, children, now),
    ]);
    const doors = buildDoors(children, facts, years, now);
    expect(doors.map((d) => [d.name, d.stage])).toEqual([
      ["Mateo", "global_secondary"],
      ["Valentina", "global_primary"],
      ["Thiago", "early_years"],
    ]);
    for (const d of doors) {
      expect(d.href).toBe(`/espacios/${d.childId}`);
      // Every line is a recorded row with its date and where it comes from.
      expect(d.line?.source).toMatch(
        /^(Evidencia|Paradise Ascend|Asistencia) · .*\d{1,2}[\s ][a-z]{3}$/u,
      );
      expect(d.momento.text.length).toBeGreaterThan(10);
    }
    expect(doors[1]!.figure?.kind).toBe("momentos");
    expect(doors[2]!.figure?.kind).toBe("dias");
  });

  it("another family's door facts never include Rosa's children", async () => {
    const carmen = db.actors.guardian("carmen_paredes");
    const now = db.clock.now();
    const rosaHome = await loadHome(db.actors.guardian("rosa_torres"), now);
    const facts = await loadDoorFacts(carmen, rosaHome!.children, now);
    for (const f of facts.values()) {
      expect(f.evidence).toBeNull();
      expect(f.ascend).toBeNull();
      expect(f.week).toEqual([]);
      expect(f.lastAttendance).toBeNull();
    }
  });

  it("a child's world loads for the family, and not for another family", async () => {
    const now = db.clock.now();
    const id = SEED.students.valentina!;
    const world = await loadChildWorld(db.actors.guardian("rosa_torres"), id, now);
    expect(world?.child.student.firstName).toBe("Valentina");
    expect(world?.momento.state).toBeDefined();
    expect(await loadChildWorld(db.actors.guardian("carmen_paredes"), id, now)).toBeNull();
  });
});
