import { z } from "zod";

import plan from "../../../content/activities/plan-actividades-2027.json";
import { STAGE_ATTR, STAGES, type Stage } from "@/lib/domain/enums";

import type { SourceAudience } from "./types";

/**
 * «Actividades del colegio»: the school's 2027 plan of institutional activities
 * (content/activities/plan-actividades-2027.json, sent by the school on 11 Dec 2026). The
 * plan gives each activity its area, how often it happens and the stages it is for, and NO
 * dates (owner's decision 3): these are never placed on a day of the calendar, only listed by
 * stage with their frequency. When the school gives a date, it enters the calendar as an
 * `actividad` event from its own source.
 *
 * The file's words are the school's; the screens follow the school's naming rules: stage
 * names Early Years · Global Primary · Global Secondary; the area «Global Perspectives» is
 * «Perspectivas globales» in Early Years and Global Primary, «GP - Social Sciences» in Global
 * Secondary 1.º–2.º and «Business» in 3.º–5.º (`activitiesFor` names it per stage and grade);
 * and the Cambridge English exams always with the exact BEST English Centre sentence
 * (Paradise is not an exam centre). Pure: no request, no database.
 */

const STAGE_KEYS = Object.fromEntries(STAGES.map((s) => [STAGE_ATTR[s], s])) as Record<
  string,
  Stage
>;

const fileSchema = z.strictObject({
  _source: z.string().min(10),
  _notes: z.array(z.string()),
  activities: z
    .array(
      // Strict: an entry with a date (or any field the plan does not have) is refused.
      z.strictObject({
        n: z.number().int().min(1),
        area: z.string().trim().min(3),
        name: z.string().trim().min(3),
        frequency: z.string().trim().min(3),
        stages: z.array(z.enum(Object.values(STAGE_ATTR) as [string, ...string[]])).min(1),
      }),
    )
    .min(1),
});

/** One activity of the plan, in the words the screens use. */
export interface SchoolActivity {
  /** Its number in the school's plan (1–14). */
  n: number;
  name: string;
  /**
   * The area, as the school's naming rules say it. For the Global Perspectives area this is
   * the Early Years and Global Primary name; `activitiesFor` gives each stage its own.
   */
  area: string;
  /** The plan's «Global Perspectives» area, whose name changes by stage and grade. */
  perspectives: boolean;
  /** How often it happens: «Una vez al año», «Un día a la semana», «Cada dos años». */
  frequency: string;
  /** True for «Una vez al año» (most of the list), so a compact list may leave it unsaid. */
  yearly: boolean;
  stages: Stage[];
  /** A sentence that must go with the activity whenever it is named (the exams' centre). */
  note?: string;
}

/** The exact wording the school requires for its Cambridge English exams. */
export const BEST_SENTENCE =
  "a través de BEST English Centre (PE030), nuestro Centro Examinador Autorizado de Cambridge English";

const AREA: Record<string, string> = {
  "Global Perspectives": "Perspectivas globales",
  "Nivel Inicial": "Early Years",
};

const FREQUENCY: Record<string, string> = {
  Anual: "Una vez al año",
  "1 día a la semana": "Un día a la semana",
  "Cada 2 años": "Cada dos años",
};

/** Activity names in the school's naming rules, where the plan's own words need it. */
const NAME: Record<number, { name: string; note?: string }> = {
  3: {
    name: "Exámenes internacionales de Cambridge English",
    note: `Se rinden ${BEST_SENTENCE}.`,
  },
};

/** Parse the plan (throws on a malformed file, or on a date: the plan has none). */
export function parseActivities(raw: unknown): SchoolActivity[] {
  const file = fileSchema.parse(raw);
  return file.activities
    .map((a) => {
      const frequency = FREQUENCY[a.frequency] ?? a.frequency;
      const named = NAME[a.n];
      return {
        n: a.n,
        name: named?.name ?? a.name,
        area: AREA[a.area] ?? a.area,
        perspectives: a.area === "Global Perspectives",
        frequency,
        yearly: frequency === FREQUENCY.Anual,
        stages: STAGES.filter((s) => a.stages.some((k) => STAGE_KEYS[k] === s)),
        ...(named?.note ? { note: named.note } : {}),
      };
    })
    .sort((a, b) => a.n - b.n);
}

/** Every activity of the 2027 plan, in the plan's order. */
export const SCHOOL_ACTIVITIES: readonly SchoolActivity[] = parseActivities(plan);

/**
 * The Global Perspectives area by stage and grade: «Perspectivas globales» in Early Years and
 * Global Primary; in Global Secondary «GP - Social Sciences» in 1.º–2.º and «Business» in
 * 3.º–5.º. Without grades (or with grades on both sides) Global Secondary names both.
 */
export function perspectivesArea(stage: Stage, grades: readonly number[] = []): string {
  if (stage !== "global_secondary") return "Perspectivas globales";
  const known = grades.filter((g) => g >= 1 && g <= 5);
  if (known.length > 0 && known.every((g) => g <= 2)) return "GP - Social Sciences";
  if (known.length > 0 && known.every((g) => g >= 3)) return "Business";
  return "GP - Social Sciences (1.º–2.º) y Business (3.º–5.º)";
}

/**
 * The activities of one stage, in the plan's order, each area named for that stage (and for
 * the grades given: the grades of the family's children in that stage).
 */
export function activitiesFor(stage: Stage, grades: readonly number[] = []): SchoolActivity[] {
  return SCHOOL_ACTIVITIES.filter((a) => a.stages.includes(stage)).map((a) =>
    a.perspectives ? { ...a, area: perspectivesArea(stage, grades) } : a,
  );
}

/**
 * The source line under the list. Families read a generic line (owner's decision 2: never
 * the name of an internal document); staff read the document's name.
 */
export function activitySourceLine(audience: SourceAudience): string {
  return audience === "familia"
    ? "Fuente: plan de actividades del colegio 2027"
    : "Fuente: Plan Internacional de Actividades y Proyectos Institucionales 2027";
}

/**
 * The year as a family reads it: each activity once, under what it is about, with the children
 * it is for. The groups are the interface's, for reading; the plan's own areas stay in `area`.
 */
const THEMES = [
  { key: "aula", title: "Más allá del aula", mark: "tut", of: [13, 1, 14] },
  { key: "ciencia", title: "Ciencia", mark: "cie", of: [8, 6, 7, 9] },
  { key: "mundo", title: "El mundo", mark: "glo", of: [2, 12, 5] },
  { key: "ingles", title: "Inglés", mark: "ing", of: [4, 3] },
  { key: "matematica", title: "Matemática", mark: "mat", of: [10, 11] },
] as const;

export interface ActivityTheme<C> {
  key: string;
  title: string;
  /** Its drawing (SubjectArt). */
  mark: string;
  activities: { activity: SchoolActivity; children: C[] }[];
}

export function activityYear<C extends { stage: Stage }>(
  children: readonly C[],
): ActivityTheme<C>[] {
  return THEMES.map(({ key, title, mark, of }) => ({
    key,
    title,
    mark,
    activities: of.flatMap((n) => {
      const activity = SCHOOL_ACTIVITIES.find((a) => a.n === n);
      const whose = activity ? children.filter((c) => activity.stages.includes(c.stage)) : [];
      return activity && whose.length ? [{ activity, children: whose }] : [];
    }),
  })).filter((t) => t.activities.length > 0);
}
