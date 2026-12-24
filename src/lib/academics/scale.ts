/**
 * The grading scale, in one place (v2 §5). Everything that shows or accepts a result reads
 * it from here: the teacher's forms, Aprendizajes, the bimester figure, the seed.
 *
 * AD · A · B · C is the school's scale in every grade for 2027 (owner, 24 Dec 2026). Every
 * screen that shows it carries `GRADING_SCALE.label` (families and students) or `staffLabel`
 * (staff). To change the scale: add the new one here with its own `id` and point
 * `GRADING_SCALE` at it. Records keep the scale id they were written with
 * (learning_*.scale_id), so old values keep their meaning.
 *
 * What this product never does with a scale: rank children, compare them, or average
 * across children. A value describes one child's work in one subject in one bimester.
 */

export interface ScaleLevel {
  /** Stored value ("A"). */
  value: string;
  /** How families read it («Logro esperado»). */
  name: string;
  /** One plain sentence. */
  meaning: string;
}

export interface GradingScale {
  /** Stored with every record. */
  id: string;
  /**
   * Shown wherever a family or a student sees the scale. Never names an internal document
   * (owner's decision 4: «Escala de ejemplo, pendiente de confirmar con el colegio»).
   */
  label: string;
  /** The same, for staff screens, which may name the document it waits for. */
  staffLabel: string;
  /** False until the school's own document confirms it. */
  confirmed: boolean;
  /** From the first step to the highest. */
  levels: readonly ScaleLevel[];
}

/** Before the school confirmed its scale. Kept so older records keep their meaning. */
export const EXAMPLE_SCALE: GradingScale = {
  id: "ejemplo-4-niveles",
  label: "Escala de ejemplo, pendiente de confirmar con el colegio",
  staffLabel: "Escala de ejemplo, pendiente de confirmar con el Reglamento Interno",
  confirmed: false,
  levels: [
    { value: "C", name: "En inicio", meaning: "Empieza a hacerlo con ayuda." },
    { value: "B", name: "En proceso", meaning: "Lo hace en parte; está cerca." },
    { value: "A", name: "Logro esperado", meaning: "Lo hace como se espera en el bimestre." },
    { value: "AD", name: "Logro destacado", meaning: "Lo hace más allá de lo esperado." },
  ],
};

/** The scale in use. The letters are the school's; the sentences are ours, in plain words. */
export const GRADING_SCALE: GradingScale = {
  id: "paradise-2027",
  label: "Escala del colegio",
  staffLabel: "Escala del colegio",
  confirmed: true,
  levels: EXAMPLE_SCALE.levels,
};

const SCALES: readonly GradingScale[] = [GRADING_SCALE, EXAMPLE_SCALE];

/** The level of a stored value, on the scale it was written with. */
export function scaleLevel(
  scaleId: string,
  value: string,
): { level: ScaleLevel; step: number; of: number; scale: GradingScale } | null {
  const scale = SCALES.find((s) => s.id === scaleId);
  if (!scale) return null;
  const i = scale.levels.findIndex((l) => l.value === value);
  if (i < 0) return null;
  return { level: scale.levels[i]!, step: i + 1, of: scale.levels.length, scale };
}

/** True when `value` is a level of the scale in use. */
export function isScaleValue(value: string): boolean {
  return GRADING_SCALE.levels.some((l) => l.value === value);
}
