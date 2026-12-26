import { z } from "zod";

import { BIMESTER_CALENDAR, type Bimester } from "@/lib/academics/bimesters";
import type { Stage } from "@/lib/domain/enums";

/**
 * A syllabus as this system keeps it (SIEWEB_REGISTER SW-08): one per course, grade and year;
 * four bimesters, each with its units. Shared by the server, the editor and the text sorter.
 */
export const UNIT_FIELDS = ["can_do", "topics", "assessed", "materials"] as const;
export type UnitField = (typeof UNIT_FIELDS)[number];

export const FIELD_LABEL: Record<UnitField, string> = {
  can_do: "Lo que podrán hacer",
  topics: "Temas",
  assessed: "Cómo se evalúa",
  materials: "Materiales",
};

export const MAX_UNITS = 12;
export const MAX_ITEMS = 20;
export const MAX_ITEM = 300;
export const MAX_TITLE = 160;
/** School weeks a bimester may have; a unit's weeks count from the bimester's first. */
export const MAX_WEEK = 12;
export const MAX_PASTE = 40_000;
export const MAX_LEFTOVER = 8_000;

export interface Unit {
  title: string;
  from_week: number | null;
  to_week: number | null;
  can_do: string[];
  topics: string[];
  assessed: string[];
  materials: string[];
}

export const emptyUnit = (): Unit => ({
  title: "",
  from_week: null,
  to_week: null,
  can_do: [],
  topics: [],
  assessed: [],
  materials: [],
});

const items = (name: string) =>
  z
    .array(z.string().trim().min(1).max(MAX_ITEM, `${name}: cada línea, hasta ${MAX_ITEM} letras.`))
    .max(MAX_ITEMS, `${name}: hasta ${MAX_ITEMS} líneas por unidad.`);
const week = z
  .number()
  .int()
  .min(1)
  .max(MAX_WEEK, `Las semanas van de la 1 a la ${MAX_WEEK}.`)
  .nullable();

export const unitInput = z
  .object({
    title: z.string().trim().max(MAX_TITLE, `El título: hasta ${MAX_TITLE} letras.`),
    from_week: week,
    to_week: week,
    can_do: items(FIELD_LABEL.can_do),
    topics: items(FIELD_LABEL.topics),
    assessed: items(FIELD_LABEL.assessed),
    materials: items(FIELD_LABEL.materials),
  })
  .refine((u) => u.from_week === null || u.to_week === null || u.from_week <= u.to_week, {
    message: "La unidad termina antes de empezar. Revise sus semanas.",
  });
export const unitsInput = z.array(unitInput).max(MAX_UNITS, `Hasta ${MAX_UNITS} unidades.`);
export const bimesterInput = z.coerce
  .number()
  .int()
  .min(1)
  .max(4)
  .transform((n) => n as Bimester);
export const voiceInput = z
  .string()
  .trim()
  .min(3, "Escriba una frase.")
  .max(160, "La frase: hasta 160 letras.");
export const returnNoteInput = z
  .string()
  .trim()
  .min(3, "Escriba qué falta o qué cambiaría.")
  .max(600, "La nota: hasta 600 letras.");

/** What a unit still needs before someone can review it, in the words the screen shows. */
export function missingIn(u: Unit): string[] {
  const out: string[] = [];
  if (u.title.trim().length < 3) out.push("el título");
  if (u.can_do.length === 0) out.push("lo que podrán hacer");
  if (u.assessed.length === 0) out.push("cómo se evalúa");
  return out;
}

export type BimesterState = "vacio" | "borrador" | "en_revision" | "publicado";
export const STATE_LABEL: Record<BimesterState, string> = {
  vacio: "Sin empezar",
  borrador: "Borrador",
  en_revision: "En revisión",
  publicado: "Publicado",
};

/** «global_primary:4:mat» in a path: «global_primary-4-mat». */
export const courseSlug = (id: string) => id.replaceAll(":", "-");
export function courseId(slug: string): string | null {
  const m = /^(early_years|global_primary|global_secondary)-([1-6])-([a-z]{3})$/.exec(slug);
  return m ? `${m[1]}:${m[2]}:${m[3]}` : null;
}

/** «4.º de primaria», as the school names a grade; Early Years by age. */
export function gradeWords(stage: Stage, grade: number): string {
  if (stage === "early_years") return `${grade} años`;
  return `${grade}.º de ${stage === "global_primary" ? "primaria" : "secundaria"}`;
}

/** «Semanas 1 a 4», «Desde la semana 5», or null when the teacher gave none. */
export function weeksWords(u: Pick<Unit, "from_week" | "to_week">): string | null {
  const { from_week: a, to_week: b } = u;
  if (a && b) return a === b ? `Semana ${a}` : `Semanas ${a} a ${b}`;
  if (a) return `Desde la semana ${a}`;
  if (b) return `Hasta la semana ${b}`;
  return null;
}

/** The units a class is in this school week: those whose weeks hold it, and those without weeks. */
export function unitsInWeek<T extends Pick<Unit, "from_week" | "to_week">>(
  units: readonly T[],
  bimester: Bimester,
  schoolWeek: number,
): T[] {
  const n = schoolWeek - BIMESTER_CALENDAR.weeks[bimester - 1]![0] + 1;
  return units.filter((u) => (u.from_week ?? 1) <= n && n <= (u.to_week ?? Infinity));
}
