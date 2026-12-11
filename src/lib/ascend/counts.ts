import { ASCEND_ROUTES, type AscendRoute } from "./model";
import type { AscendPath } from "./path";

/**
 * Whole-number counts of students on the Paradise Ascend path: the same dimensions as
 * app.ascend_counts (migration 0010), computed here for a tutor's own section from the paths
 * they already read. Never a percentage, never a ranking.
 *   byStep     students with at least one record on the step
 *   explored   students with at least one record about the route
 *   decided    students who noted a decision about the route
 *   undecided  students with no decision about a route yet
 */
export interface AscendTally {
  total: number;
  byStep: Record<string, number>;
  explored: Record<AscendRoute, number>;
  decided: Record<AscendRoute, number>;
  undecided: number;
}

const zero = () =>
  Object.fromEntries(ASCEND_ROUTES.map((r) => [r, 0])) as Record<AscendRoute, number>;

export function tallyPaths(paths: readonly AscendPath[]): AscendTally {
  const t: AscendTally = {
    total: paths.length,
    byStep: {},
    explored: zero(),
    decided: zero(),
    undecided: 0,
  };
  for (const p of paths) {
    for (const c of p.columns) {
      t.byStep[c.step.key] = (t.byStep[c.step.key] ?? 0) + (c.records.length > 0 ? 1 : 0);
    }
    for (const r of ASCEND_ROUTES) {
      const all = p.columns.flatMap((c) => c.lanes[r].records);
      if (all.length > 0) t.explored[r] += 1;
      if (all.some((x) => x.kind === "decision")) t.decided[r] += 1;
    }
    if (!p.decided) t.undecided += 1;
  }
  return t;
}
