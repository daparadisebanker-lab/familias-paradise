import { describe, expect, it } from "vitest";

import {
  addMonths,
  clampDay,
  compareEvents,
  daysInMonth,
  inMonth,
  isoWeekday,
  longDayLabel,
  monthLabel,
  monthLayout,
  monthOf,
  occursOn,
  stepDay,
  stepForKey,
  type CalendarEvent,
} from "@/lib/calendar";

const ev = (over: Partial<CalendarEvent> & Pick<CalendarEvent, "id" | "date">): CalendarEvent => ({
  kind: "aviso",
  title: over.id,
  audience: { scope: "all" },
  source: { kind: "demo" },
  ...over,
});

describe("months", () => {
  it("adds months across years, both ways", () => {
    expect(addMonths("2027-12", 1)).toBe("2028-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(addMonths("2027-05", 0)).toBe("2027-05");
    expect(addMonths("2027-05", -17)).toBe("2025-12");
    expect(addMonths("2027-05", 24)).toBe("2029-05");
  });

  it("counts days, leap years included", () => {
    expect(daysInMonth("2027-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2100-02")).toBe(28);
    expect(daysInMonth("2027-04")).toBe(30);
    expect(daysInMonth("2027-12")).toBe(31);
  });

  it("refuses malformed keys", () => {
    expect(() => addMonths("2027-13", 1)).toThrow(RangeError);
    expect(() => monthOf("2027-5-1")).toThrow(RangeError);
    expect(() => stepDay("27/05/2027", "next-day")).toThrow(RangeError);
  });

  it("names months and days in es-PE", () => {
    expect(monthLabel("2027-09")).toBe("setiembre de 2027");
    expect(longDayLabel("2027-05-27")).toBe("jueves 27 de mayo de 2027");
    expect(isoWeekday("2027-05-30")).toBe(7);
    expect(isoWeekday("2027-05-31")).toBe(1);
  });
});

describe("monthLayout", () => {
  it("May 2027: Monday first, padded to whole weeks, today marked", () => {
    const m = monthLayout("2027-05", [], "2027-05-27");
    // 1 May 2027 is a Saturday: the grid opens on Monday 26 April.
    expect(m.weeks[0]![0]!.date).toBe("2027-04-26");
    expect(m.weeks[0]![5]).toMatchObject({ date: "2027-05-01", inMonth: true, isWeekend: true });
    expect(m.weeks).toHaveLength(6); // 31 May is a Monday: a sixth row
    expect(m.weeks.at(-1)!.at(-1)!.date).toBe("2027-06-06");
    expect(m.weeks.every((w) => w.length === 7)).toBe(true);
    expect(m.weeks.flat().filter((c) => c.inMonth)).toHaveLength(31);
    expect(
      m.weeks
        .flat()
        .filter((c) => c.isToday)
        .map((c) => c.date),
    ).toEqual(["2027-05-27"]);
    expect(
      m.weeks
        .flat()
        .map((c) => c.weekday)
        .slice(0, 7),
    ).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("February 2027 starts on a Monday and fits four rows exactly", () => {
    const m = monthLayout("2027-02", [], null);
    expect(m.weeks).toHaveLength(4);
    expect(m.weeks[0]![0]).toMatchObject({ date: "2027-02-01", inMonth: true });
    expect(m.weeks[3]![6]).toMatchObject({ date: "2027-02-28", inMonth: true });
    expect(m.weeks.flat().some((c) => c.isToday)).toBe(false);
  });

  it("a leap February and a month that ends on a Sunday", () => {
    const leap = monthLayout("2028-02", [], null);
    expect(leap.weeks.flat().filter((c) => c.inMonth)).toHaveLength(29);
    const oct = monthLayout("2027-10", [], null); // 31 Oct 2027 is a Sunday
    expect(oct.weeks.at(-1)!.at(-1)).toMatchObject({ date: "2027-10-31", inMonth: true });
  });

  it("puts events on their days, ranges on every day they span, in reading order", () => {
    const events = [
      ev({ id: "b", date: "2027-05-27", kind: "evaluacion" }),
      ev({ id: "a", date: "2027-05-27", kind: "momento", time: "16:00" }),
      ev({ id: "c", date: "2027-05-27", kind: "actividad", time: "09:00" }),
      ev({ id: "range", date: "2027-05-31", end: "2027-06-04" }),
      ev({ id: "april", date: "2027-04-26" }),
    ];
    const m = monthLayout("2027-05", events, null);
    const day = (d: string) => m.weeks.flat().find((c) => c.date === d)!;
    expect(day("2027-05-27").events.map((e) => e.id)).toEqual(["b", "c", "a"]);
    expect(day("2027-05-31").events.map((e) => e.id)).toEqual(["range"]);
    // Padding days carry nothing, even when an event falls on them.
    expect(day("2027-04-26").events).toEqual([]);
    expect(day("2027-06-01").events).toEqual([]);
    expect(m.events.map((e) => e.id)).toEqual(["b", "c", "a", "range"]);
    const june = monthLayout("2027-06", events, null);
    expect(june.events.map((e) => e.id)).toEqual(["range"]);
    expect(
      june.weeks
        .flat()
        .filter((c) => c.events.length)
        .map((c) => c.date),
    ).toEqual(["2027-06-01", "2027-06-02", "2027-06-03", "2027-06-04"]);
  });

  it("range helpers treat a reversed end as a single day", () => {
    const odd = { date: "2027-05-10", end: "2027-05-01" };
    expect(occursOn(odd, "2027-05-10")).toBe(true);
    expect(occursOn(odd, "2027-05-05")).toBe(false);
    expect(inMonth({ date: "2027-04-28", end: "2027-05-03" }, "2027-05")).toBe(true);
    expect(inMonth({ date: "2027-04-28", end: "2027-05-03" }, "2027-06")).toBe(false);
  });

  it("orders untimed before timed on the same day, then by kind, then title", () => {
    const list = [
      ev({ id: "z", date: "2027-05-02", kind: "aviso", title: "B" }),
      ev({ id: "y", date: "2027-05-02", kind: "aviso", title: "A" }),
      ev({ id: "x", date: "2027-05-02", kind: "momento", time: "16:00" }),
      ev({ id: "w", date: "2027-05-02", kind: "feriado" }),
      ev({ id: "v", date: "2027-05-01" }),
    ].sort(compareEvents);
    expect(list.map((e) => e.id)).toEqual(["v", "w", "y", "z", "x"]);
  });
});

describe("keyboard moves", () => {
  it("maps the keys of the grid pattern", () => {
    expect(stepForKey("ArrowLeft")).toBe("prev-day");
    expect(stepForKey("ArrowDown")).toBe("next-week");
    expect(stepForKey("Home")).toBe("week-start");
    expect(stepForKey("PageDown")).toBe("next-month");
    expect(stepForKey("Enter")).toBeNull();
  });

  it("moves across month and year edges", () => {
    expect(stepDay("2027-05-31", "next-day")).toBe("2027-06-01");
    expect(stepDay("2027-06-01", "prev-day")).toBe("2027-05-31");
    expect(stepDay("2027-12-31", "next-day")).toBe("2028-01-01");
    expect(stepDay("2027-05-27", "next-week")).toBe("2027-06-03");
    expect(stepDay("2027-03-03", "prev-week")).toBe("2027-02-24");
  });

  it("Home and End stay in the Monday-to-Sunday week", () => {
    expect(stepDay("2027-05-27", "week-start")).toBe("2027-05-24");
    expect(stepDay("2027-05-27", "week-end")).toBe("2027-05-30");
    expect(stepDay("2027-05-30", "week-start")).toBe("2027-05-24"); // Sunday belongs to its Monday
    expect(stepDay("2027-05-24", "week-end")).toBe("2027-05-30");
  });

  it("a month move keeps the day where it exists, else the last day", () => {
    expect(stepDay("2027-05-27", "next-month")).toBe("2027-06-27");
    expect(stepDay("2027-01-31", "next-month")).toBe("2027-02-28");
    expect(stepDay("2028-01-31", "next-month")).toBe("2028-02-29");
    expect(stepDay("2027-03-31", "prev-month")).toBe("2027-02-28");
    expect(stepDay("2027-01-15", "prev-month")).toBe("2026-12-15");
  });

  it("clamps to the school year", () => {
    expect(clampDay("2027-02-20", "2027-03-01", "2027-12-03")).toBe("2027-03-01");
    expect(clampDay("2027-12-20", "2027-03-01", "2027-12-03")).toBe("2027-12-03");
    expect(clampDay("2027-05-27", null, null)).toBe("2027-05-27");
  });
});
