import { describe, expect, it } from "vitest";

import {
  countNoun,
  fillFraction,
  scaleMax,
  seriesByWeek,
  tallyBy,
  tallyByQuestion,
} from "@/lib/viz";

describe("tallyByQuestion", () => {
  it("counts windows per question and those without one", () => {
    const counts = tallyByQuestion([
      { pdp: "oficio" },
      { pdp: "oficio" },
      { pdp: "ser" },
      { pdp: null },
      { pdp: "contribucion" },
    ]);
    expect(counts).toEqual({ ser: 1, oficio: 2, caracter: 0, contribucion: 1, none: 1 });
  });

  it("is all zeros for no windows", () => {
    expect(tallyByQuestion([])).toEqual({
      ser: 0,
      oficio: 0,
      caracter: 0,
      contribucion: 0,
      none: 0,
    });
  });
});

describe("tallyBy", () => {
  const rows = [{ kind: "valor" }, { kind: "aprendizaje" }, { kind: "valor" }, { kind: null }];
  const label = (k: string) => k.toUpperCase();

  it("counts by key in order of appearance, leaving out null keys", () => {
    expect(tallyBy(rows, (r) => r.kind, label)).toEqual([
      { key: "valor", label: "VALOR", n: 2 },
      { key: "aprendizaje", label: "APRENDIZAJE", n: 1 },
    ]);
  });

  it("keeps a fixed order and the zero rows when given keys", () => {
    expect(tallyBy(rows, (r) => r.kind, label, ["aprendizaje", "mapa", "valor"])).toEqual([
      { key: "aprendizaje", label: "APRENDIZAJE", n: 1 },
      { key: "mapa", label: "MAPA", n: 0 },
      { key: "valor", label: "VALOR", n: 2 },
    ]);
  });
});

describe("scales", () => {
  it("fills by count, clamped, never dividing by zero", () => {
    expect(fillFraction(15, 18)).toBeCloseTo(0.8333, 3);
    expect(fillFraction(20, 18)).toBe(1);
    expect(fillFraction(3, 0)).toBe(0);
    expect(fillFraction(-1, 10)).toBe(0);
  });

  it("scaleMax is the largest count, at least the floor", () => {
    expect(scaleMax([3, 9, 4])).toBe(9);
    expect(scaleMax([])).toBe(1);
    expect(scaleMax([0, 0])).toBe(1);
  });

  it("lays a series on the axis with zeros, and never draws the future", () => {
    expect(
      seriesByWeek(
        [1, 2, 3, 4],
        [
          { week: 1, n: 5 },
          { week: 3, n: 7 },
        ],
        3,
      ),
    ).toEqual([5, 0, 7, null]);
    expect(seriesByWeek([1, 2], [{ week: 2, n: 1 }], null)).toEqual([0, 1]);
  });

  it("says a count with its noun", () => {
    expect(countNoun(1, "ventana", "ventanas")).toBe("1 ventana");
    expect(countNoun(11, "ventana", "ventanas")).toBe("11 ventanas");
  });
});
