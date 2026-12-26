/**
 * The data every figure speaks (docs/VISUAL_VISION.md §2, §7). Plain serialisable shapes:
 * a server page builds them with the helpers in this folder and passes them as props.
 * Nothing here is a score: every value is a record the system holds or a count of records.
 */
import type { PdpQuestion } from "@/lib/domain/enums";

/** The `data-stage` value that resolves the stage tokens (design/tokens.css). */
export type StageAttr = "early-years" | "global-primary" | "global-secondary";

/**
 * What a school week is on the axis.
 * - `lectiva`: a school week up to and including today (it has, or could have had, a window).
 * - `feriado`: a week without a cycle (drawn as a break with a record label).
 * - `por_venir`: a week after today (a dotted hairline, never knots).
 */
export type WeekState = "lectiva" | "feriado" | "por_venir";

/** One school week on a figure's axis. Build the array with `weekAxis()`. */
export interface AxisWeek {
  /** School week number, 1-based (1…40 in the seed's year). */
  number: number;
  /** Full label for accessible names and hidden tables: "Sem 9 · 30 abr". */
  label: string;
  /** Short axis tick shown at this week (the month, "may", at its first week), or null. */
  tick: string | null;
  /** Lectiva, feriado or por venir (see `WeekState`). */
  state: WeekState;
  /** The holiday's name for a `feriado` week ("Feriado largo"); null otherwise. */
  note: string | null;
}

/**
 * The lane a knot sits on: one of the four questions of the Programa de Desarrollo Personal
 * Paradise, or `null` for a window without a question (it sits on the centre line).
 */
export type Lane = PdpQuestion | null;

/** `ventana`: a delivered window (filled knot). `dificil`: «semana difícil» (open knot). */
export type KnotVariant = "ventana" | "dificil";

/** One delivered window on a student's thread. At most one knot per week. */
export interface ThreadKnot {
  /** School week number of the window. */
  week: number;
  /** The question it speaks to, or null (centre line). */
  lane: Lane;
  /** Default `ventana`. A `dificil` knot is drawn open; it is not a warning. */
  variant?: KnotVariant;
  /** Where the knot leads (the window). When set the knot is a real link with a 44 px target. */
  href?: string;
  /**
   * What the window was about, one line (usually the moment). Shown in the vertical thread
   * rows and read as the end of the knot's accessible name.
   */
  label: string;
  /** The family replied to this window: a casa mark under the knot. */
  reply?: boolean;
}

/** The four counts of `tallyByQuestion()`, plus the windows without a question. */
export type QuestionCounts = Record<PdpQuestion, number> & { none: number };

/** One labelled count (Tally rows, Steps, SmallMultiples values). */
export interface Count {
  /** Stable key (React key, anchors). */
  key: string;
  /** What is counted, in Spanish ("Aprendizaje", "Mapa Personal"). */
  label: string;
  /** The count: a whole number of records. */
  n: number;
}

/** A count per week (SmallMultiples series values). */
export interface WeekCount {
  week: number;
  n: number;
}
