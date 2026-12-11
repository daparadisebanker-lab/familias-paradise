import { describe, expect, it } from "vitest";

import { formatWeekRun, weekAxis } from "@/lib/viz";

import { yearRows } from "./fixtures";

const NBSP = " ";

describe("weekAxis", () => {
  const weeks = weekAxis(yearRows(), 13);

  it("labels each week with its number and Friday", () => {
    expect(weeks).toHaveLength(40);
    expect(weeks[0]!.label).toBe(`Sem${NBSP}1 · 5${NBSP}mar`);
    expect(weeks[12]!.label).toBe(`Sem${NBSP}13 · 28${NBSP}may`);
  });

  it("states: feriado for the holiday, lectiva up to today, por venir after", () => {
    expect(weeks[3]).toMatchObject({ number: 4, state: "feriado", note: "Feriado largo" });
    expect(weeks[12]!.state).toBe("lectiva");
    expect(weeks[13]!.state).toBe("por_venir");
    expect(weeks.filter((w) => w.state === "lectiva")).toHaveLength(12);
  });

  it("ticks the first week of each month by its Monday, es-PE abbreviations", () => {
    const ticks = weeks.filter((w) => w.tick).map((w) => [w.number, w.tick]);
    expect(ticks.slice(0, 4)).toEqual([
      [1, "mar"],
      [6, "abr"],
      [10, "may"],
      [15, "jun"],
    ]);
    expect(ticks.map((t) => t[1])).toContain("set");
  });

  it("sorts its input and treats a null today as a year without a future", () => {
    const reversed = weekAxis([...yearRows(6)].reverse(), null);
    expect(reversed.map((w) => w.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(reversed.some((w) => w.state === "por_venir")).toBe(false);
  });

  it("refuses a date that is not YYYY-MM-DD", () => {
    expect(() =>
      weekAxis([{ number: 1, starts_on: "1/3/2027", ends_on: "2027-03-05" }], 1),
    ).toThrow(RangeError);
  });
});

describe("formatWeekRun", () => {
  it.each([
    [[6], `Sem${NBSP}6`],
    [[6, 7], `Sem${NBSP}6 y 7`],
    [[6, 7, 8], `Sem${NBSP}6–8`],
    [[2, 3, 5], `Sem${NBSP}2, 3 y 5`],
    [[7, 2, 3, 4], `Sem${NBSP}2–4 y 7`],
    [[], ""],
  ])("%j → %s", (input, out) => {
    expect(formatWeekRun(input)).toBe(out);
  });
});
