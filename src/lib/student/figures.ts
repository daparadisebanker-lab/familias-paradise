import { withActor } from "@/lib/db";
import type { BehindKind, PdpQuestion } from "@/lib/domain/enums";
import { formatThreadLabel } from "@/lib/format";
import {
  tallyBy,
  tallyByQuestion,
  weekAxis,
  type AxisWeek,
  type Count,
  type QuestionCounts,
  type ThreadKnot,
} from "@/lib/viz";

import type { StudentGoal } from "./goals";
import type { StudentRef } from "./submissions";
import { weekAt } from "./week";

/**
 * The student's figures (docs/VISUAL_VISION.md §6, «Estudiante»): Mi hilo and Mi Mapa.
 * Every read runs as the student (withActor), so row-level security decides what is here:
 * their own windows once delivered, the «detrás» rows of those windows, their own goals.
 * Nothing in this file is a score; every value is a record or a count of records.
 */

/** A delivered window as the student's figures need it. */
export interface StudentWindow {
  id: string;
  week: number;
  /** "Sem 12 · 21 may". */
  weekLabel: string;
  pdp: PdpQuestion | null;
  /** The stage variant ("global_secondary", or "dificil" for a hard week). */
  variant: string;
  moment: string | null;
  tutorLine: string | null;
  question: string | null;
  /** True when the student wrote it (drafted_by = 'student'). */
  mine: boolean;
  /** The tutor's display name when the tutor wrote it. */
  author: string | null;
  behind: StudentBehind[];
}

export interface StudentBehind {
  kind: BehindKind;
  label: string;
  text: string;
  /** "mapa:<goal id>", "syllabus:<unit id>"… or null. */
  sourceRef: string | null;
}

/** What /estudiante/ventanas and the mini thread on /estudiante draw. */
export interface StudentThread {
  weeks: AxisWeek[];
  /** Today's school week, or null outside the school year. */
  today: number | null;
  /** Delivered windows, oldest first. */
  windows: StudentWindow[];
}

/** Spanish names of the «detrás» kinds, as the student reads them. */
export const BEHIND_KIND_LABEL: Record<BehindKind, string> = {
  aprendizaje: "Aprendizaje",
  mapa: "Mapa Personal",
  valor: "Un valor",
  ascend: "Paradise Ascend",
  aula: "En el aula",
  propuesta: "Una propuesta",
};

interface WindowRow {
  id: string;
  number: number;
  ends_on: string;
  pdp_question: PdpQuestion | null;
  stage_variant: string;
  moment: string | null;
  tutor_line: string | null;
  question: string | null;
  drafted_by: string | null;
  author: string | null;
}

interface BehindRow {
  window_id: string;
  kind: BehindKind;
  label: string;
  text: string;
  source_ref: string | null;
}

interface WeekRow {
  number: number;
  starts_on: string;
  ends_on: string;
  is_holiday: boolean;
  holiday_label: string | null;
}

/** The student's year: the week axis, today, and their delivered windows with their rows. */
export async function loadStudentThread(actor: StudentRef, now: Date): Promise<StudentThread> {
  return withActor(actor, async (tx) => {
    const current = await weekAt(tx, now);
    const windows = await tx.query<WindowRow & Record<string, unknown>>(
      `select w.id, wk.number, wk.ends_on::text as ends_on, w.pdp_question::text as pdp_question,
              w.stage_variant::text as stage_variant, w.moment, w.tutor_line, w.question,
              w.drafted_by::text as drafted_by, s.display_name as author
         from public.windows w
         join public.weeks wk on wk.id = w.week_id
         left join public.staff s on s.id = w.author_staff_id
        where w.student_id = $1 and w.status in ('entregado', 'abierto', 'respondido')
        order by wk.number`,
      [actor.id],
    );
    // The school year of today's week; outside the year, the latest year on record.
    const year = await tx.maybeOne<{ school_year: number }>(
      current
        ? "select school_year from public.weeks where id = $1"
        : "select school_year from public.weeks order by starts_on desc limit 1",
      current ? [current.id] : [],
    );
    const weekRows = year
      ? await tx.query<WeekRow & Record<string, unknown>>(
          `select number, starts_on::text as starts_on, ends_on::text as ends_on, is_holiday,
                  holiday_label
             from public.weeks where school_year = $1 order by number`,
          [year.school_year],
        )
      : [];
    const behind = windows.length
      ? await tx.query<BehindRow & Record<string, unknown>>(
          `select window_id, kind::text as kind, label, text, source_ref
             from public.window_behind where window_id = any($1::uuid[]) order by position`,
          [windows.map((w) => w.id)],
        )
      : [];
    return shapeThread(weekRows, current?.number ?? null, windows, behind);
  });
}

/** Pure: rows from the database to the thread's shape. Exported for tests. */
export function shapeThread(
  weekRows: readonly WeekRow[],
  today: number | null,
  windows: readonly WindowRow[],
  behind: readonly BehindRow[],
): StudentThread {
  const byWindow = new Map<string, StudentBehind[]>();
  for (const b of behind) {
    const list = byWindow.get(b.window_id) ?? [];
    list.push({ kind: b.kind, label: b.label, text: b.text, sourceRef: b.source_ref });
    byWindow.set(b.window_id, list);
  }
  return {
    weeks: weekAxis(weekRows, today),
    today,
    windows: [...windows]
      .sort((a, b) => a.number - b.number)
      .map((w) => ({
        id: w.id,
        week: w.number,
        weekLabel: formatThreadLabel(w),
        pdp: w.pdp_question,
        variant: w.stage_variant,
        moment: w.moment,
        tutorLine: w.tutor_line,
        question: w.question,
        mine: w.drafted_by === "student",
        author: w.drafted_by === "student" ? null : w.author,
        behind: byWindow.get(w.id) ?? [],
      })),
  };
}

/** Where a knot of the student's thread leads: the window, by its week. */
export const studentWindowHref = (week: number) => `/estudiante/ventanas/${week}`;

/**
 * Knots for the student's YearThread: one per delivered window, on the lane of its question,
 * open for a hard week, linking to the window. The label says who wrote it when it was not
 * the student, so «what is theirs» is read in the knot's name too.
 */
export function studentKnots(windows: readonly StudentWindow[]): ThreadKnot[] {
  return windows.map((w) => ({
    week: w.week,
    lane: w.pdp,
    variant: w.variant === "dificil" ? "dificil" : "ventana",
    label: (w.moment ?? "Ventana de la semana") + (w.mine ? "" : " · La escribió su tutoría"),
    href: studentWindowHref(w.week),
  }));
}

/** The counts under the thread. Counts only: no percentages, no comparison with anyone. */
export interface ThreadCounts {
  total: number;
  /** Windows the student wrote. */
  mine: number;
  questions: QuestionCounts;
  /** «Detrás» rows by kind, in the order of BEHIND_KIND_LABEL; kinds with none left out. */
  behind: Count[];
}

export function threadCounts(windows: readonly StudentWindow[]): ThreadCounts {
  const rows = windows.flatMap((w) => w.behind);
  return {
    total: windows.length,
    mine: windows.filter((w) => w.mine).length,
    questions: tallyByQuestion(windows),
    behind: tallyBy(
      rows,
      (r) => r.kind,
      (k) => BEHIND_KIND_LABEL[k as BehindKind] ?? k,
      Object.keys(BEHIND_KIND_LABEL),
    ).filter((c) => c.n > 0),
  };
}

/** One goal of the Mapa as a path: the weeks a delivered window spoke of it. */
export interface GoalPathData {
  goal: StudentGoal;
  /** Windows whose «detrás» row points at this goal (source_ref "mapa:<id>"), oldest first. */
  marks: { week: number; weekLabel: string; windowLabel: string }[];
}

/**
 * Goals with the weeks a window was connected to them. The link is the «detrás» row of kind
 * `mapa` whose source_ref names the goal: the record the drafting step wrote, never a guess
 * from the wording. A goal with no such row has no marks.
 */
export function goalPaths(
  goals: readonly StudentGoal[],
  windows: readonly StudentWindow[],
): GoalPathData[] {
  return goals.map((goal) => {
    const ref = `mapa:${goal.id}`;
    const marks = windows
      .filter((w) => w.behind.some((b) => b.kind === "mapa" && b.sourceRef === ref))
      .sort((a, b) => a.week - b.week)
      .map((w) => ({
        week: w.week,
        weekLabel: w.weekLabel,
        windowLabel: w.moment ?? "Ventana de la semana",
      }));
    return { goal, marks };
  });
}

/**
 * The columns of a goal path: the school weeks from the first to today (or to the last week
 * when the year is over). Holidays stay as columns so the weeks line up, drawn as breaks.
 */
export function pathWeeks(weeks: readonly AxisWeek[], today: number | null): AxisWeek[] {
  const last = today ?? weeks.at(-1)?.number ?? 0;
  return weeks.filter((w) => w.number <= last);
}

/** Runs of consecutive non-holiday columns, as [first index, last index] pairs. */
export function pathRuns(weeks: readonly AxisWeek[]): [number, number][] {
  const runs: [number, number][] = [];
  weeks.forEach((w, i) => {
    if (w.state === "feriado") return;
    const last = runs.at(-1);
    if (last && last[1] === i - 1) last[1] = i;
    else runs.push([i, i]);
  });
  return runs;
}
