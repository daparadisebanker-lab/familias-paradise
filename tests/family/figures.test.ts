import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  areaOf,
  behindByArea,
  behindByKind,
  conversation,
  loadFamilyYear,
  loadFamilyYears,
  threadLegend,
  threadToday,
  yearKnots,
  type BehindFact,
  type FamilyYear,
  type YearWindow,
} from "@/lib/family/figures";
import type { WeekInfo } from "@/lib/family/week";
import { weekAxis } from "@/lib/viz";

import { freshDb, SEED, type TestDb } from "../helpers/db";

/**
 * The family figures (src/lib/family/figures.ts): the pure shaping, then the reads against
 * the seeded database through the real withActor, so row-level security decides what each
 * guardian's figures can count.
 */

function week(number: number, startsOn: string, holiday = false): WeekInfo {
  return {
    id: `w${number}`,
    number,
    school_year: 2027,
    starts_on: startsOn,
    ends_on: startsOn,
    send_at: new Date(`${startsOn}T21:00:00Z`),
    is_holiday: holiday,
    holiday_label: holiday ? "Feriado largo" : null,
  };
}

// Week 3 is a holiday; a gap of one calendar week sits between weeks 3 and 4.
const WEEKS = [
  week(1, "2027-03-01"),
  week(2, "2027-03-08"),
  week(3, "2027-03-15", true),
  week(4, "2027-03-29"),
];

function win(n: number, over: Partial<YearWindow> = {}): YearWindow {
  return {
    id: `id-${n}`,
    week: { number: n },
    pdp: "oficio",
    moment: `Momento ${n}`,
    variant: "global_primary",
    opened: false,
    ...over,
  };
}

describe("threadToday", () => {
  it("is the school week that holds now (Lima)", () => {
    expect(threadToday(WEEKS, new Date("2027-03-03T15:00:00Z"))).toBe(1);
    // Sunday night in Lima is still the week that started on Monday.
    expect(threadToday(WEEKS, new Date("2027-03-15T03:00:00Z"))).toBe(2);
  });

  it("between two weeks, the last one that started; 0 before; null after", () => {
    expect(threadToday(WEEKS, new Date("2027-03-24T15:00:00Z"))).toBe(3);
    expect(threadToday(WEEKS, new Date("2027-02-20T15:00:00Z"))).toBe(0);
    expect(threadToday(WEEKS, new Date("2027-04-10T15:00:00Z"))).toBeNull();
    expect(threadToday([], new Date("2027-03-03T15:00:00Z"))).toBeNull();
  });
});

describe("areaOf", () => {
  it("names the area only for a syllabus row whose text opens with it", () => {
    expect(areaOf("syllabus:abc", "Comunicación: escribir un texto instructivo.")).toBe(
      "Comunicación",
    );
    expect(areaOf("syllabus:abc", "Ciencia y Tecnología: medir y registrar datos.")).toBe(
      "Ciencia y Tecnología",
    );
  });

  it("never guesses: no syllabus ref, no colon, a goal or a quote give null", () => {
    expect(areaOf(null, "Comunicación: escribir.")).toBeNull();
    expect(areaOf("mapa:ser", "Comunicación: escribir.")).toBeNull();
    expect(areaOf("syllabus:abc", "Cuidar una planta de principio a fin.")).toBeNull();
    expect(areaOf("syllabus:abc", "«Hola»: dijo.")).toBeNull();
    expect(areaOf("syllabus:abc", "Comunicación:")).toBeNull();
  });
});

describe("behindByKind and behindByArea", () => {
  const rows: BehindFact[] = [
    { windowId: "a", kind: "mapa", area: null },
    { windowId: "a", kind: "aprendizaje", area: "Comunicación" },
    { windowId: "b", kind: "aprendizaje", area: "Ciencia y Tecnología" },
    { windowId: "c", kind: "aprendizaje", area: "Comunicación" },
    { windowId: "c", kind: "valor", area: null },
    { windowId: "d", kind: "aprendizaje", area: "Arte y Cultura" },
  ];

  it("counts by kind in the enum's order and leaves out kinds with no rows", () => {
    const counts = behindByKind(rows, "global_primary");
    expect(counts.map((c) => [c.label, c.n])).toEqual([
      ["Aprendizaje", 4],
      ["Mapa Personal", 1],
      ["Un valor", 1],
    ]);
    expect(behindByKind(rows, "early_years").map((c) => c.label)).toContain("Mi camino");
    expect(behindByKind([], "global_primary")).toEqual([]);
  });

  it("counts only rows with a known area: most first, then alphabetical", () => {
    expect(behindByArea(rows).map((c) => [c.label, c.n])).toEqual([
      ["Comunicación", 2],
      ["Arte y Cultura", 1],
      ["Ciencia y Tecnología", 1],
    ]);
    expect(behindByArea(rows.filter((r) => r.area === null))).toEqual([]);
  });
});

describe("conversation", () => {
  it("orders the windows by week; a reply counts as opened", () => {
    const c = conversation({
      windows: [win(5, { opened: true }), win(2, { variant: "dificil" }), win(1, { opened: true })],
      replied: ["id-2"],
    });
    expect(c.weeks.map((w) => [w.week, w.hard, w.opened, w.replied])).toEqual([
      [1, false, true, false],
      [2, true, true, true],
      [5, false, true, false],
    ]);
    expect(c).toMatchObject({ delivered: 3, opened: 3, replied: 1, repliedWeeks: [2] });
  });

  it("an empty year has nothing to count", () => {
    expect(conversation({ windows: [], replied: [] })).toMatchObject({
      weeks: [],
      delivered: 0,
      opened: 0,
      replied: 0,
    });
  });
});

describe("threadLegend", () => {
  const year = (windows: YearWindow[], replied: string[] = []): FamilyYear => ({
    studentId: "s",
    weeks: WEEKS,
    today: 4,
    windows,
    replied,
    behind: [],
  });
  const labels = (y: FamilyYear) =>
    threadLegend(weekAxis(y.weeks, y.today), yearKnots(y), y.today).map((i) => i.label);

  it("lists only the marks the figure draws", () => {
    expect(labels(year([win(1)]))).toEqual(["Una ventana", "Semana sin ventana", "Feriado", "Hoy"]);
    expect(labels(year([win(1), win(2, { variant: "dificil" })], ["id-2"]))).toEqual([
      "Una ventana",
      "Semana difícil",
      "Usted respondió",
      "Semanas seguidas",
      "Semana sin ventana",
      "Feriado",
      "Hoy",
    ]);
  });

  it("an empty year before it starts: no week is missing yet, all are to come", () => {
    expect(threadLegend(weekAxis(WEEKS, 0), [], 0).map((i) => i.label)).toEqual([
      "Feriado",
      "Por venir",
    ]);
  });
});

describe("loadFamilyYear (row-level security)", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());
  const now = () => db.clock.now();
  const valentina = SEED.students.valentina!;
  const weeksOf = (y: FamilyYear, ids: string[]) =>
    y.windows.filter((w) => ids.includes(w.id)).map((w) => w.week.number);

  it("draws the child's delivered windows of the year, oldest first", async () => {
    const y = await loadFamilyYear(db.actors.guardian("rosa_torres"), valentina, now());
    expect(y).not.toBeNull();
    const numbers = y!.windows.map((w) => w.week.number);
    expect(numbers.length).toBeGreaterThan(1);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    expect(y!.today).toBeGreaterThan(0);
    expect(y!.weeks.length).toBeGreaterThanOrEqual(numbers.at(-1)!);
    expect(y!.windows.some((w) => w.variant === "dificil")).toBe(true);
  });

  it("each guardian's casa marks are only their own replies", async () => {
    const rosa = await loadFamilyYear(db.actors.guardian("rosa_torres"), valentina, now());
    const jorge = await loadFamilyYear(db.actors.guardian("jorge_quispe"), valentina, now());
    expect(rosa!.windows.map((w) => w.id)).toEqual(jorge!.windows.map((w) => w.id));
    expect(rosa!.replied.length).toBeGreaterThan(0);
    expect(jorge!.replied.length).toBeGreaterThan(0);
    for (const id of jorge!.replied) expect(rosa!.replied).not.toContain(id);
    expect(weeksOf(rosa!, rosa!.replied)).not.toEqual(weeksOf(jorge!, jorge!.replied));
  });

  it("another family, staff and an unknown id get nothing", async () => {
    expect(
      await loadFamilyYear(db.actors.guardian("milagros_huaman"), valentina, now()),
    ).toBeNull();
    expect(await loadFamilyYear(db.actors.staff("lucia"), valentina, now())).toBeNull();
    expect(
      await loadFamilyYear(
        db.actors.guardian("rosa_torres"),
        "00000000-0000-4000-8000-000000000000",
        now(),
      ),
    ).toBeNull();
    const many = await loadFamilyYears(
      db.actors.guardian("milagros_huaman"),
      [valentina, SEED.students.camila!],
      now(),
    );
    expect([...many.keys()]).toEqual([SEED.students.camila!]);
  });

  it("reads «detrás» rows only when asked, with areas only where the row names one", async () => {
    const g = db.actors.guardian("rosa_torres");
    const plain = await loadFamilyYear(g, valentina, now());
    expect(plain!.behind).toEqual([]);
    const y = await loadFamilyYear(g, valentina, now(), { behind: true });
    const ids = new Set(y!.windows.map((w) => w.id));
    expect(y!.behind.length).toBeGreaterThan(0);
    for (const b of y!.behind) expect(ids.has(b.windowId)).toBe(true);
    expect(behindByArea(y!.behind).length).toBeGreaterThan(0);
    expect(y!.behind.filter((b) => b.kind === "mapa").every((b) => b.area === null)).toBe(true);
  });
});
