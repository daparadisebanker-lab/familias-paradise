/**
 * Data for the Aprendizajes and Bienestar figures. Pure, unit tested; the components in
 * src/components/viz/academico draw what these return and nothing else.
 */
import { numberWord } from "@/lib/format";

import type { AttendanceMonth, MonthDay } from "./attendance";
import { BIMESTERS, BIMESTER_ROMAN, type Bimester } from "./bimesters";
import type { ResultView } from "./learning";
import type { GradingScale } from "./scale";

// ── La forma del año: one subject across the four bimesters ─────────────────────────

export type BimesterState = "resultado" | "en_curso" | "sin_resultado" | "por_venir";

export interface BimesterColumn {
  bimester: Bimester;
  roman: string;
  state: BimesterState;
  /** 1…of on the scale (resultado only). */
  step: number | null;
  value: string | null;
  name: string | null;
  evidence: number;
}

export interface BimesterFormData {
  columns: BimesterColumn[];
  /** Scale levels, highest first (the axis). */
  levels: { value: string; name: string }[];
  steps: number;
  scaleLabel: string;
  /** Text equivalent, one row per bimester. */
  table: { caption: string; columns: string[]; rows: string[][] };
}

/**
 * Four columns: a bimester with a result is a block as tall as its step on the scale; the
 * bimester in progress shows its evidence so far and no block; later ones are to come.
 * Adjacent blocks make one stepped form: the year's shape in a subject, for one child.
 */
export function bimesterForm(
  subject: string,
  results: readonly ResultView[],
  evidenceByBimester: readonly number[],
  current: Bimester,
  scale: GradingScale,
): BimesterFormData {
  const columns = BIMESTERS.map((b): BimesterColumn => {
    const r = results.find((x) => x.bimester === b);
    const evidence = evidenceByBimester[b - 1] ?? 0;
    if (r) {
      return {
        bimester: b,
        roman: BIMESTER_ROMAN[b],
        state: "resultado",
        step: r.step,
        value: r.value,
        name: r.name,
        evidence,
      };
    }
    const state: BimesterState =
      b < current ? "sin_resultado" : b === current ? "en_curso" : "por_venir";
    return {
      bimester: b,
      roman: BIMESTER_ROMAN[b],
      state,
      step: null,
      value: null,
      name: null,
      evidence,
    };
  });
  const word: Record<BimesterState, (c: BimesterColumn) => string> = {
    resultado: (c) => `${c.name} (${c.value})`,
    en_curso: () => "En curso, sin resultado todavía",
    sin_resultado: () => "Sin resultado registrado",
    por_venir: () => "Por venir",
  };
  return {
    columns,
    levels: [...scale.levels].reverse().map((l) => ({ value: l.value, name: l.name })),
    steps: scale.levels.length,
    scaleLabel: scale.label,
    table: {
      caption: `${subject}: resultado y evidencias de cada bimestre`,
      columns: ["Bimestre", "Resultado", "Evidencias"],
      rows: columns.map((c) => [
        `${c.roman} bimestre`,
        word[c.state](c),
        c.evidence === 0 ? "ninguna" : numberWord(c.evidence),
      ]),
    },
  };
}

// ── Bienestar: the month, one mark per school day ───────────────────────────────────

export interface MonthGrid {
  /** Monday-to-Friday rows; null where the day belongs to another month. */
  weeks: (MonthDay | null)[][];
}

/** Calendar rows (Monday first) of a month's school-week days. */
export function monthGrid(days: readonly MonthDay[]): MonthGrid {
  const weeks: (MonthDay | null)[][] = [];
  let row: (MonthDay | null)[] = [];
  for (const d of days) {
    const col = d.weekday - 1; // 0 = Monday
    if (row.length > col) {
      weeks.push(row);
      row = [];
    }
    while (row.length < col) row.push(null);
    row.push(d);
  }
  if (row.length) {
    while (row.length < 5) row.push(null);
    weeks.push(row);
  }
  return { weeks };
}

const days = (n: number) => (n === 1 ? "un día" : `${numberWord(n)} días`);
const times = (n: number) => (n === 1 ? "una vez" : `${numberWord(n)} veces`);

/**
 * The month in words, no percentages: «Asistió dieciséis días. Llegó tarde dos veces.
 * Faltó un día, con justificación.» Each sentence a fact the record holds.
 */
export function attendanceSentences(counts: AttendanceMonth["counts"]): string[] {
  const attended = counts.presente + counts.tardanza;
  const out: string[] = [];
  if (attended + counts.falta + counts.falta_justificada === 0) {
    out.push("Todavía no hay asistencia registrada este mes.");
    return out;
  }
  out.push(`Asistió ${days(attended)}.`);
  if (counts.tardanza > 0) out.push(`Llegó tarde ${times(counts.tardanza)}.`);
  if (counts.falta_justificada > 0) {
    out.push(`Faltó ${days(counts.falta_justificada)}, con justificación.`);
  }
  if (counts.falta > 0) out.push(`Faltó ${days(counts.falta)} sin justificación.`);
  if (counts.falta === 0 && counts.falta_justificada === 0) out.push("No faltó ningún día.");
  if (counts.sin_registro > 0) {
    out.push(
      counts.sin_registro === 1
        ? "Un día de clases quedó sin registro."
        : `${numberWord(counts.sin_registro, true)} días de clases quedaron sin registro.`,
    );
  }
  return out;
}
