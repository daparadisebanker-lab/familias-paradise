import { describe, expect, it } from "vitest";

import { CURRICULUM, curriculumRows, subjectsOf } from "@/lib/academics/curriculum";
import { EXAMPLE_SCALE, GRADING_SCALE, isScaleValue, scaleLevel } from "@/lib/academics/scale";
import {
  BIMESTER_CALENDAR,
  bimesterName,
  bimesterOfWeek,
  isBimester,
} from "@/lib/academics/bimesters";

/**
 * The curriculum data (content/curriculum/*.json) against the school's content rules
 * (CLAUDE.md of the website): names, English targets and hours, the «Trabajado en 2026»
 * label, a source on every item, nothing invented (no units), nothing forbidden.
 */
/** The text families read: everything but the source lines (which name website files). */
const readable = JSON.stringify(CURRICULUM).replace(
  /"(source|summarySource|convertedFrom)":"[^"]*"/g,
  "",
);

const all = CURRICULUM.flatMap((f) =>
  f.grades.flatMap((g) => g.subjects.map((s) => ({ stage: f.stage, grade: g.grade, ...s }))),
);

describe("curriculum content", () => {
  it("covers the three stages with the expected grades", () => {
    expect(CURRICULUM.map((f) => [f.stage, f.grades.map((g) => g.grade)])).toEqual([
      ["early_years", [3, 4, 5]],
      ["global_primary", [1, 2, 3, 4, 5, 6]],
      ["global_secondary", [1, 2, 3, 4, 5]],
    ]);
    expect(all.length).toBe(112);
  });

  it("names the global-perspectives course by stage and grade; the key stays glo", () => {
    const glo = all.filter((s) => s.key === "glo");
    for (const s of glo) {
      const expected =
        s.stage === "global_secondary"
          ? s.grade <= 2
            ? "GP - Social Sciences"
            : "Business"
          : "Perspectivas globales";
      expect(s.name, s.id).toBe(expected);
    }
    expect(glo.length).toBe(14);
  });

  it("English: 7 hours a week in Global Primary and Global Secondary; YLE targets in Primary, level groups in Secondary", () => {
    const yle: Record<number, string> = {
      1: "YLE Starters",
      2: "YLE Starters",
      3: "YLE Movers",
      4: "YLE Movers",
      5: "YLE Flyers",
      6: "A2 Key for Schools",
    };
    for (const g of [1, 2, 3, 4, 5, 6]) {
      const ing = subjectsOf("global_primary", g).find((s) => s.key === "ing")!;
      expect(ing.hoursPerWeek).toBe(7);
      expect(ing.englishTarget).toBe(`Meta de ${g}.º: ${yle[g]}`);
      expect(ing.englishTarget).not.toMatch(/\b(A1|B1|B2|C1)\b/);
    }
    for (const g of [1, 2, 3, 4, 5]) {
      const ing = subjectsOf("global_secondary", g).find((s) => s.key === "ing")!;
      expect(ing.hoursPerWeek).toBe(7);
      expect(ing.englishTarget).toBe(
        g <= 2 ? "Grupos por nivel: A2, B1, B2" : "Grupos por nivel: A2/B1, B1/B2, B2/C1",
      );
    }
  });

  it("uses the stage names, never plain Primary, high school or Paradise Secondary", () => {
    expect(readable).not.toMatch(/high school|Paradise Secondary|(?<!Global )\bPrimary\b/i);
  });

  it("every statement and example has a source; examples carry «Trabajado en 2026»", () => {
    for (const s of all) {
      expect(s.summarySource, s.id).toMatch(/\S/);
      for (const c of s.canDo) expect(c.source, c.id).toMatch(/paradise-tacna/);
      for (const t of s.worked2026) {
        expect(t.label, t.id).toBe("Trabajado en 2026");
        expect(t.source, t.id).toMatch(/paradise-tacna/);
        expect(
          t.bimesters.every((b) => b >= 1 && b <= 4),
          t.id,
        ).toBe(true);
      }
    }
  });

  it("invents no units: there are none until the 2027 syllabi arrive", () => {
    expect(all.every((s) => s.units.length === 0)).toBe(true);
  });

  it("holds nothing the school's rules forbid", () => {
    const text = readable;
    expect(text).not.toMatch(
      /colegio Cambridge|currículo Cambridge|programa Cambridge|centro examinador|bachillerato internacional|\bIB\b/i,
    );
    expect(text).not.toMatch(/\b(religi\w*|dios|biblia|rezar|misa|catequesis|iglesia)\b/i);
    expect(text).not.toMatch(/Hito 2027|Verificado|Nuevo en 2027|Aprendido/);
  });

  it("flattens to rows with unique ids, ready for the database", () => {
    const rows = curriculumRows();
    expect(rows.subjects.length).toBe(112);
    expect(new Set(rows.subjects.map((s) => s.id)).size).toBe(112);
    const statementIds = rows.statements.map((s) => s.id);
    expect(new Set(statementIds).size).toBe(statementIds.length);
    expect(rows.units).toEqual([]);
    expect(rows.statements.every((s) => String(s.source).length >= 3)).toBe(true);
  });
});

describe("grading scale and bimesters", () => {
  it("the scale in use is the labelled example until the Reglamento Interno confirms one", () => {
    expect(GRADING_SCALE).toBe(EXAMPLE_SCALE);
    expect(GRADING_SCALE.confirmed).toBe(false);
    // Families and students never read the document's name (owner's decision 4); staff may.
    expect(GRADING_SCALE.label).toBe("Escala de ejemplo, pendiente de confirmar con el colegio");
    expect(GRADING_SCALE.staffLabel).toBe(
      "Escala de ejemplo, pendiente de confirmar con el Reglamento Interno",
    );
    expect(scaleLevel(GRADING_SCALE.id, "A")).toMatchObject({ step: 3, of: 4 });
    expect(scaleLevel("otra-escala", "A")).toBeNull();
    expect(isScaleValue("AD")).toBe(true);
    expect(isScaleValue("20")).toBe(false);
  });

  it("bimesters are example weeks, labelled as such", () => {
    expect(BIMESTER_CALENDAR.confirmed).toBe(false);
    expect(BIMESTER_CALENDAR.label).toBe("Bimestres de ejemplo");
    expect(BIMESTER_CALENDAR.label).not.toMatch(/Plan Anual|PEI|Reglamento/);
    expect([1, 10, 11, 20, 21, 30, 31, 40].map(bimesterOfWeek)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(bimesterName(2)).toBe("II bimestre");
    expect(isBimester(5)).toBe(false);
  });
});
