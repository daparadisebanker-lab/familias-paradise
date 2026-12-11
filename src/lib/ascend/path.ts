import {
  ASCEND_ROUTES,
  ASCEND_STAGES,
  type AscendKind,
  type AscendRoute,
  type AscendStage,
  type AscendStep,
  type AscendStepKey,
} from "./model";

/**
 * The shape of one student's Paradise Ascend path, for the figure and its words (pure, unit
 * tested). One column per step of the path, in order; on each column a mark where something
 * was recorded: on the trunk when the record names no route, on the lane of its route when
 * it does. The routes are three equal lanes from «Compara» on; none is drawn above another.
 *
 * Where the student is: every step of an earlier year is behind them; in their own year the
 * path is walked up to the last step with a record (an open question does not count); the next step is «lo que sigue»; the rest
 * is «por venir». Nothing here is a score: a column says what was recorded, never how well.
 */

/** A record as the screens read it (public.ascend_records under RLS). */
export interface AscendRecord {
  id: string;
  step: AscendStepKey;
  kind: AscendKind;
  route: AscendRoute | null;
  note: string;
  /** YYYY-MM-DD. */
  on: string;
  byStudent: boolean;
}

/** The marks of the figure. */
export type AscendMark = "knot" | "decision" | "pregunta";

/** Where a column stands for this student. */
export type ColumnState = "hecho" | "siguiente" | "por_venir";

export interface AscendCell {
  marks: AscendMark[];
  records: AscendRecord[];
}

export interface AscendColumn {
  step: AscendStep;
  index: number;
  state: ColumnState;
  /** Every record of the step, oldest first. */
  records: AscendRecord[];
  /** Records without a route. */
  trunk: AscendCell;
  /** Records per route (empty cells when the step has no routes). */
  lanes: Record<AscendRoute, AscendCell>;
}

export interface AscendStageBand {
  stage: AscendStage;
  /** Column indexes [first, last]. */
  from: number;
  to: number;
  /** done: every step of an earlier year · now: the student's year · later. */
  state: "hecho" | "actual" | "pendiente";
}

export interface RouteSummary {
  route: AscendRoute;
  /** Records about the route that are not decisions (explorations, conversations…). */
  explored: number;
  /** The student's decisions about the route (a plan or an alternative), newest first. */
  decisions: AscendRecord[];
}

export interface AscendPath {
  columns: AscendColumn[];
  stages: AscendStageBand[];
  /** Index of the first column with routes: where the three lanes begin. -1 if none. */
  fork: number;
  /** Index of the last column walked (Hoy sits right after it); -1 before the first. */
  walked: number;
  /** The next step («lo que sigue»), or null when every step is walked. */
  next: AscendColumn | null;
  routes: RouteSummary[];
  /** Open questions the student noted, newest first. */
  questions: AscendRecord[];
  /** True when the student has noted a decision about a route. */
  decided: boolean;
  /** Number of records in all. */
  total: number;
  /** The student's Global Secondary year, or null when unknown. */
  grade: number | null;
}

const MARK_ORDER: AscendMark[] = ["decision", "knot", "pregunta"];

function cell(records: AscendRecord[]): AscendCell {
  const present = new Set<AscendMark>(
    records.map((r) =>
      r.kind === "decision" ? "decision" : r.kind === "pregunta" ? "pregunta" : "knot",
    ),
  );
  return { marks: MARK_ORDER.filter((m) => present.has(m)), records };
}

const byDate = (a: AscendRecord, b: AscendRecord) =>
  a.on === b.on ? a.id.localeCompare(b.id) : a.on.localeCompare(b.on);

/** Build the path from the steps (any order), the student's records and their year. */
export function shapeAscendPath(
  stepsIn: readonly AscendStep[],
  recordsIn: readonly AscendRecord[],
  grade: number | null,
): AscendPath {
  const steps = [...stepsIn].sort((a, b) => a.position - b.position);
  const known = new Set(steps.map((s) => s.key));
  const records = recordsIn.filter((r) => known.has(r.step)).sort(byDate);

  // How far the student has walked. An open question is not a step taken: it can be about
  // a step still to come, and it never moves «Hoy».
  let walked = -1;
  steps.forEach((s, i) => {
    const has = records.some((r) => r.step === s.key && r.kind !== "pregunta");
    if (grade !== null ? s.grade < grade || (s.grade === grade && has) : has) walked = i;
  });

  const columns: AscendColumn[] = steps.map((step, index) => {
    const mine = records.filter((r) => r.step === step.key);
    const lanes = Object.fromEntries(
      ASCEND_ROUTES.map((route) => [route, cell(mine.filter((r) => r.route === route))]),
    ) as Record<AscendRoute, AscendCell>;
    return {
      step,
      index,
      state: index <= walked ? "hecho" : index === walked + 1 ? "siguiente" : "por_venir",
      records: mine,
      trunk: cell(mine.filter((r) => r.route === null)),
      lanes,
    };
  });

  const stages: AscendStageBand[] = [];
  for (const stage of ASCEND_STAGES) {
    const idx = columns.filter((c) => c.step.stage === stage).map((c) => c.index);
    if (idx.length === 0) continue;
    const grades = columns.filter((c) => c.step.stage === stage).map((c) => c.step.grade);
    const state =
      grade === null
        ? idx.every((i) => i <= walked)
          ? "hecho"
          : idx.some((i) => i <= walked + 1)
            ? "actual"
            : "pendiente"
        : grades.includes(grade)
          ? "actual"
          : Math.max(...grades) < grade
            ? "hecho"
            : "pendiente";
    stages.push({ stage, from: Math.min(...idx), to: Math.max(...idx), state });
  }

  const routes: RouteSummary[] = ASCEND_ROUTES.map((route) => ({
    route,
    explored: records.filter((r) => r.route === route && r.kind !== "decision").length,
    decisions: records.filter((r) => r.route === route && r.kind === "decision").reverse(),
  }));

  return {
    columns,
    stages,
    fork: columns.findIndex((c) => c.step.routes),
    walked,
    next: columns[walked + 1] ?? null,
    routes,
    questions: records.filter((r) => r.kind === "pregunta").reverse(),
    decided: records.some((r) => r.kind === "decision" && r.route !== null),
    total: records.length,
    grade,
  };
}

/**
 * The four stages as a stepped path for the foundation's `Steps` (state mode): done, now,
 * still to come. The small version of the path, for links to it.
 */
export function stageSteps(path: AscendPath, labels: Record<AscendStage, string>) {
  return path.stages.map((s) => ({
    key: s.stage,
    label: labels[s.stage],
    state: s.state,
  }));
}
