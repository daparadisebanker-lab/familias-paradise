import { describe, expect, it } from "vitest";

import { courseId, courseSlug, missingIn, unitsInWeek, unitsInput } from "@/lib/syllabus/model";
import { assignBimesters, sortSyllabusText } from "@/lib/syllabus/sorter";

const WORD = `Sílabo de Matemática
II BIMESTRE

Unidad 3: Fracciones en la feria (semanas 1 a 4)
Propósitos de aprendizaje:
• Compara fracciones con material concreto
• Suma fracciones de igual denominador
Evaluación
- Una ficha al final de cada semana
- La feria
Recursos: regletas; tarjetas de fracciones

Unidad 4 — «Ángulos a nuestro alrededor»
Semanas 5-8
Desempeños
1. Mide ángulos con transportador y
los clasifica
Traer cuaderno cuadriculado para el
TERCER BIMESTRE
Unidad 5
Decimales y dinero
`;

const MARKDOWN = `## Bimestre 1

### Unidad 1: **Leer para opinar**

| Semanas | Aprendizajes esperados | Contenidos | Evaluación |
|---|---|---|---|
| 1-3 | Opina con una razón; escucha otra | El texto argumentativo | Lista de cotejo |

**Nota:** revisar en marzo
`;

describe("the text sorter", () => {
  const word = sortSyllabusText(WORD);

  it("reads bimesters, units, weeks and each part of a unit", () => {
    expect(word.bimesters.map((b) => b.bimester)).toEqual([null, 2, 3]);
    const [first, second] = word.bimesters[1]!.units;
    expect(first).toEqual({
      title: "Fracciones en la feria",
      from_week: 1,
      to_week: 4,
      can_do: ["Compara fracciones con material concreto", "Suma fracciones de igual denominador"],
      topics: [],
      assessed: ["Una ficha al final de cada semana", "La feria"],
      materials: ["regletas", "tarjetas de fracciones"],
    });
    expect(second).toMatchObject({
      title: "Ángulos a nuestro alrededor",
      from_week: 5,
      to_week: 8,
    });
  });

  it("joins a line broken by the original document", () => {
    expect(word.bimesters[1]!.units[1]!.can_do[0]).toBe(
      "Mide ángulos con transportador y los clasifica",
    );
  });

  it("takes the title from the next line, and leaves what is not there empty", () => {
    const unit = word.bimesters[2]!.units[0]!;
    expect(unit.title).toBe("Decimales y dinero");
    expect(missingIn(unit)).toEqual(["lo que podrán hacer", "cómo se evalúa"]);
  });

  it("keeps every line it cannot place", () => {
    expect(word.bimesters[0]!.leftover).toEqual(["Sílabo de Matemática"]);
    const md = sortSyllabusText(MARKDOWN);
    expect(md.bimesters).toHaveLength(1);
    expect(md.bimesters[0]!.leftover).toEqual(["Nota: revisar en marzo"]);
  });

  it("reads a table, from Markdown or a sheet, into the unit it stands under", () => {
    expect(sortSyllabusText(MARKDOWN).bimesters[0]!.units).toEqual([
      {
        title: "Leer para opinar",
        from_week: 1,
        to_week: 3,
        can_do: ["Opina con una razón", "escucha otra"],
        topics: ["El texto argumentativo"],
        assessed: ["Lista de cotejo"],
        materials: [],
      },
    ]);
    const sheet = sortSyllabusText(
      "Unidad\tLogros\tMateriales\n1. Mi barrio\tDibuja un plano\tPapelotes\n\tUbica su casa\t\nMi ciudad\tLee un mapa\t",
    );
    expect(sheet.bimesters[0]!.units.map((u) => [u.title, u.can_do])).toEqual([
      ["Mi barrio", ["Dibuja un plano", "Ubica su casa"]],
      ["Mi ciudad", ["Lee un mapa"]],
    ]);
  });

  it("does not take a sentence for a heading", () => {
    const t = sortSyllabusText(
      "I bimestre\nUnidad 1: Textos\nEvaluación:\nEvaluación escrita de lectura\nUnidad de medida: el metro",
    );
    expect(t.bimesters[0]!.units).toHaveLength(1);
    expect(t.bimesters[0]!.units[0]!.assessed).toEqual([
      "Evaluación escrita de lectura",
      "Unidad de medida: el metro",
    ]);
  });

  it("never writes a word: every word it returns stands in the original", () => {
    for (const source of [WORD, MARKDOWN]) {
      const flat = source.replace(/\s+/g, " ");
      for (const b of sortSyllabusText(source).bimesters)
        for (const s of [
          ...b.leftover,
          ...b.units.flatMap((u) => [
            u.title,
            ...u.can_do,
            ...u.topics,
            ...u.assessed,
            ...u.materials,
          ]),
        ])
          expect(flat.replace(/\*\*/g, "")).toContain(s);
    }
  });

  it("always returns units the database accepts, whatever is pasted", () => {
    const long = `Unidad 1: ${"a".repeat(400)}\nLogros\n${"b".repeat(700)}\n${"- una\n".repeat(60)}`;
    const many = Array.from({ length: 30 }, (_, i) => `Unidad ${i + 1}: Una`).join("\n");
    for (const text of [long, many, "", "\n\n", "|||", "semanas 20 a 40", "Logros: ;;;"])
      for (const b of sortSyllabusText(text).bimesters)
        expect(unitsInput.safeParse(b.units).success, text.slice(0, 20)).toBe(true);
  });
});

describe("a part that names no bimester", () => {
  it("is a heading when others are named, and the chosen bimester when none is", () => {
    const word = assignBimesters(sortSyllabusText(WORD), 1);
    expect(word.map((b) => b.bimester)).toEqual([2, 3]);
    expect(word[0]!.leftover[0]).toBe("Sílabo de Matemática");
    const bare = assignBimesters(sortSyllabusText("Unidad 1: Una\nLogros: leer"), 4);
    expect(bare).toMatchObject([{ bimester: 4, units: [{ title: "Una", can_do: ["leer"] }] }]);
    expect(assignBimesters(sortSyllabusText("\n"), 1)).toEqual([]);
  });
});

describe("the model", () => {
  it("a course id survives its path; anything else is refused", () => {
    expect(courseId(courseSlug("global_primary:4:mat"))).toBe("global_primary:4:mat");
    for (const bad of ["global_primary:4:mat", "x-4-mat", "global_primary-9-mat", "../4"])
      expect(courseId(bad)).toBeNull();
  });

  it("knows which units a class is in this week", () => {
    const u = (from_week: number | null, to_week: number | null) => ({ from_week, to_week });
    const units = [u(1, 4), u(5, null), u(null, null)];
    // School week 12 is the second week of the second bimester.
    expect(unitsInWeek(units, 2, 12)).toEqual([units[0], units[2]]);
    expect(unitsInWeek(units, 2, 16)).toEqual([units[1], units[2]]);
  });
});
