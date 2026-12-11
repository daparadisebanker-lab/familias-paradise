import { describe, expect, it } from "vitest";

import {
  CENTRE,
  cutHolidays,
  DRAW_MS,
  drawEase,
  FADE_MS,
  knotName,
  laneIndex,
  layoutThread,
  placeKnots,
  threadKnots,
  todayColumn,
  verticalThread,
  type ThreadKnot,
} from "@/lib/viz";

import { axis } from "./fixtures";

const NBSP = " ";
const k = (
  week: number,
  lane: ThreadKnot["lane"],
  extra: Partial<ThreadKnot> = {},
): ThreadKnot => ({
  week,
  lane,
  label: `Momento de la semana ${week}`,
  ...extra,
});

describe("lanes and names", () => {
  it("puts the four questions on lanes 0–3 and a window without one on the centre line", () => {
    expect(["ser", "oficio", "caracter", "contribucion"].map((l) => laneIndex(l as never))).toEqual(
      [0, 1, 2, 3],
    );
    expect(laneIndex(null)).toBe(CENTRE);
  });

  it("names a knot in full: week, question, what happened, the family's reply", () => {
    const w = axis(10, 9)[8]!;
    expect(knotName(w, k(9, "oficio", { label: "Explicó el gráfico", reply: true }))).toBe(
      `Semana 9 · 30${NBSP}abr · Oficio · Explicó el gráfico · Su familia respondió`,
    );
    expect(knotName(w, k(9, "ser", { variant: "dificil", label: "Le costó" }))).toBe(
      `Semana 9 · 30${NBSP}abr · Semana difícil · Le costó`,
    );
    expect(knotName(w, k(9, null, { label: "Sin pregunta" }))).toBe(
      `Semana 9 · 30${NBSP}abr · Sin pregunta`,
    );
  });
});

describe("placeKnots", () => {
  const weeks = axis(10, 6, [4]);

  it("keeps one knot per school week up to today, in week order", () => {
    const placed = placeKnots(weeks, [
      k(5, "ser"),
      k(2, "oficio"),
      k(2, "caracter"), // second knot of week 2: dropped
      k(4, "ser"), // feriado: dropped
      k(8, "ser"), // por venir: dropped
      k(30, "ser"), // off the axis: dropped
    ]);
    expect(placed.map((p) => [p.week, p.lane, p.index])).toEqual([
      [2, "oficio", 1],
      [5, "ser", 4],
    ]);
  });

  it("finds today's column, or the last week before it", () => {
    expect(todayColumn(weeks, 6)).toBe(5);
    expect(todayColumn(weeks, 60)).toBe(9);
    expect(todayColumn(weeks, 0)).toBeNull();
    expect(todayColumn(weeks, null)).toBeNull();
  });
});

describe("cutHolidays", () => {
  it("breaks a piece at a feriado column and keeps it straight", () => {
    const parts = cutHolidays({ x: 1.5, y: 0 }, { x: 5.5, y: 2 }, [3]);
    expect(parts).toEqual([
      [
        { x: 1.5, y: 0 },
        { x: 3, y: 0.75 },
      ],
      [
        { x: 4, y: 1.25 },
        { x: 5.5, y: 2 },
      ],
    ]);
  });

  it("leaves a piece that does not cross a feriado alone, and drops one inside it", () => {
    expect(cutHolidays({ x: 0, y: 1 }, { x: 2, y: 1 }, [3])).toHaveLength(1);
    expect(cutHolidays({ x: 3.2, y: 1 }, { x: 3.8, y: 1 }, [3])).toEqual([]);
  });
});

describe("layoutThread", () => {
  // Weeks 1–10, holiday in week 4, today week 8.
  const weeks = axis(10, 8, [4]);

  it("runs 2 px knot to knot when no school week is missing, a hairline across a gap", () => {
    const t = layoutThread(weeks, [k(1, "ser"), k(2, "oficio"), k(5, "caracter"), k(7, "ser")], 8);
    const styles = t.pieces.map((p) => [p.from.x, p.to.x, p.style]);
    expect(styles).toEqual([
      [0.5, 1.5, "close"], // weeks 1 → 2
      [1.5, 3, "gap"], // 2 → 5 crosses week 3 (no window) …
      [4, 4.5, "gap"], // … and breaks at the feriado (column 3)
      [4.5, 6.5, "gap"], // 5 → 7: week 6 had none
      [6.5, 7.5, "gap"], // 7 → today, a hairline
      [7.5, 10, "future"], // por venir, on the centre line
    ]);
    expect(t.holidays).toEqual([3]);
    expect(t.todayIndex).toBe(7);
  });

  it("starts with a hairline from the start of the year when the first knot comes later", () => {
    const t = layoutThread(weeks, [k(3, "contribucion")], 8);
    expect(t.pieces[0]).toMatchObject({
      from: { x: 0, y: CENTRE },
      to: { x: 2.5, y: 3 },
      style: "gap",
    });
  });

  it("joins knots on either side of a feriado with the 2 px line, broken at the feriado", () => {
    const t = layoutThread(weeks, [k(3, "ser"), k(5, "ser")], 8);
    const between = t.pieces.filter((p) => p.from.x >= 2.5 && p.to.x <= 4.5);
    expect(between.map((p) => p.style)).toEqual(["close", "close"]);
  });

  it("settles the por venir tail on the centre line after a knot in today's week", () => {
    const t = layoutThread(weeks, [k(8, "ser")], 8);
    const future = t.pieces.filter((p) => p.style === "future");
    expect(future.map((p) => [p.from, p.to])).toEqual([
      [
        { x: 7.5, y: 0 },
        { x: 8.5, y: CENTRE },
      ],
      [
        { x: 8.5, y: CENTRE },
        { x: 10, y: CENTRE },
      ],
    ]);
  });

  it("with no window yet, draws a hairline to today and the dotted tail", () => {
    const t = layoutThread(weeks, [], 8);
    expect(t.knots).toEqual([]);
    expect(t.pieces.map((p) => p.style)).toEqual(["gap", "gap", "future"]);
  });

  it("with the year over (today null), the thread runs to the end and nothing is por venir", () => {
    const done = axis(6, null);
    const t = layoutThread(done, [k(2, "ser")], null);
    expect(t.pieces.at(-1)).toMatchObject({ to: { x: 6, y: CENTRE }, style: "gap" });
    expect(t.pieces.some((p) => p.style === "future")).toBe(false);
  });

  it("draws once, left to right, within 900 ms, each knot as the line reaches it", () => {
    const t = layoutThread(weeks, [k(1, "ser"), k(2, "oficio"), k(5, "caracter"), k(7, "ser")], 8);
    const solid = t.pieces.filter((p) => p.style !== "future");
    // Where one piece ends and the next begins at the same point, the next starts on time.
    for (let i = 1; i < solid.length; i++)
      if (solid[i]!.from.x === solid[i - 1]!.to.x)
        expect(solid[i]!.delayMs).toBe(solid[i - 1]!.delayMs + solid[i - 1]!.durationMs);
    const end = Math.max(...t.pieces.map((p) => p.delayMs + p.durationMs));
    expect(end).toBeLessThanOrEqual(900);
    expect(end).toBe(DRAW_MS + FADE_MS);
    const delays = t.knots.map((x) => x.delayMs);
    expect([...delays].sort((a, b) => a - b)).toEqual(delays);
    expect(delays[0]).toBeGreaterThan(0);
    expect(Math.max(...delays)).toBeLessThan(DRAW_MS);
  });

  it("eases out: fast first, settling at the end", () => {
    expect(drawEase(0)).toBe(0);
    expect(drawEase(1)).toBe(1);
    expect(drawEase(0.5)).toBeGreaterThan(0.5);
    expect(drawEase(2)).toBe(1);
  });
});

describe("verticalThread", () => {
  const weeks = axis(10, 8, [4]);
  const knots = [k(2, "oficio", { reply: true }), k(3, "ser"), k(6, null)];

  it("is a row per knot with bands that say what happened between them", () => {
    const items = verticalThread(weeks, knots, 8);
    expect(items.map((i) => i.kind)).toEqual([
      "link",
      "knot",
      "link",
      "knot",
      "link",
      "knot",
      "link",
      "today",
      "future",
    ]);
    const links = items.filter((i) => i.kind === "link");
    expect(links.map((l) => [l.style, l.notes])).toEqual([
      ["gap", [`Sem${NBSP}1 · sin Momento`]],
      ["close", []],
      ["gap", [`Sem${NBSP}5 · sin Momento`, `Sem${NBSP}4 · Feriado`]],
      ["gap", [`Sem${NBSP}7 · sin Momento`]], // week 8 is today: not a gap
    ]);
    const today = items.find((i) => i.kind === "today");
    expect(today).toMatchObject({ note: `Hoy · Sem${NBSP}8`, lane: CENTRE });
    expect(items.at(-1)).toMatchObject({ kind: "future", weeks: 2, note: "2 semanas por venir" });
  });

  it("knows which thread enters and leaves each knot row", () => {
    const rows = verticalThread(weeks, knots, 8).filter((i) => i.kind === "knot");
    expect(rows.map((r) => [r.above, r.below])).toEqual([
      ["gap", "close"],
      ["close", "gap"],
      ["gap", "gap"],
    ]);
  });

  it("newest first: the same bands reversed, lanes and thread ends swapped", () => {
    const oldest = verticalThread(weeks, knots, 8);
    const newest = verticalThread(weeks, knots, 8, "newest-first");
    expect(newest.map((i) => i.kind)).toEqual(oldest.map((i) => i.kind).reverse());
    const firstLink = newest.find((i) => i.kind === "link");
    expect(firstLink).toMatchObject({ from: CENTRE, to: CENTRE });
    const rows = newest.filter((i) => i.kind === "knot");
    expect(rows.map((r) => [r.knot.week, r.above, r.below])).toEqual([
      [6, "gap", "gap"],
      [3, "gap", "close"],
      [2, "close", "gap"],
    ]);
  });

  it("draws top to bottom within 900 ms; the por venir tail fades in last", () => {
    const items = verticalThread(weeks, knots, 8);
    const drawn = items.filter((i) => i.kind !== "future");
    drawn.forEach((it, i) => {
      if (i > 0) expect(it.delayMs).toBe(drawn[i - 1]!.delayMs + drawn[i - 1]!.durationMs);
    });
    const future = items.at(-1)!;
    expect(future.delayMs + future.durationMs).toBeLessThanOrEqual(900);
  });

  it("a year with no window yet is one band, Hoy and the tail", () => {
    const items = verticalThread(weeks, [], 8);
    expect(items.map((i) => i.kind)).toEqual(["link", "today", "future"]);
    expect(items[0]).toMatchObject({
      notes: [`Sem${NBSP}1–3 y 5–7 · sin Momento`, `Sem${NBSP}4 · Feriado`],
    });
  });
});

describe("threadKnots", () => {
  it("turns delivered windows into knots with links and casa marks", () => {
    const knots = threadKnots(
      [
        {
          id: "a",
          week: { number: 9 },
          pdp: "oficio",
          moment: "Explicó el gráfico",
          variant: "global_primary",
        },
        { id: "b", week: { number: 10 }, pdp: null, moment: "Le costó", variant: "dificil" },
      ],
      { href: (id) => `/ventana/${id}`, replied: ["b"] },
    );
    expect(knots).toEqual([
      {
        week: 9,
        lane: "oficio",
        variant: "ventana",
        label: "Explicó el gráfico",
        reply: false,
        href: "/ventana/a",
      },
      {
        week: 10,
        lane: null,
        variant: "dificil",
        label: "Le costó",
        reply: true,
        href: "/ventana/b",
      },
    ]);
  });
});
