import Link from "next/link";
import type { CSSProperties } from "react";

import { cn } from "@/components/ui/cn";
import type { AxisWeek } from "@/lib/viz";

import { Knot } from "../marks";

/**
 * Mi Mapa (docs/VISUAL_VISION.md §6, Estudiante): one goal of the Mapa Personal as a path
 * across the school weeks so far, with a knot at each week a delivered window spoke of it.
 * A goal the family sees is a solid line; a goal only the student and their teachers see
 * is a dashed line: the two differ in shape, not only in colour. Weeks after today are a
 * short dotted tail; a holiday week is a break. The marks are decorative (aria-hidden): the
 * weeks are listed after the path as real links, each 44 px tall. Server component.
 */
export interface GoalPathProps {
  /** The columns: school weeks from week 1 to today (`pathWeeks`). */
  weeks: AxisWeek[];
  /** Runs of non-holiday columns as [first, last] indexes (`pathRuns`). */
  runs: [number, number][];
  /** Week numbers with a window connected to the goal. */
  marked: number[];
  /** Today's week number (the Hoy rule), or null when the year is over. */
  today: number | null;
  /** True when the family sees the goal (solid path); false: dashed. */
  shared: boolean;
  className?: string;
}

const TRACK = 40; // px: the path's height, room for a 12 px knot and the Hoy rule
const pct = (i: number, cols: number) => `${((i / cols) * 100).toFixed(3)}%`;

export function GoalPath({ weeks, runs, marked, today, shared, className }: GoalPathProps) {
  const cols = Math.max(1, weeks.length);
  const marks = new Set(marked);
  const todayIndex = today === null ? -1 : weeks.findIndex((w) => w.number === today);
  return (
    <div aria-hidden="true" className={cn("flex min-w-0 flex-col gap-1", className)}>
      <div className="flex items-stretch">
        <div className="relative min-w-0 flex-1" style={{ height: `${TRACK}px` }}>
          <svg className="absolute inset-0 block h-full w-full overflow-visible" focusable="false">
            {runs.map(([a, b]) => (
              <line
                key={a}
                x1={pct(a, cols)}
                x2={pct(b + 1, cols)}
                y1={TRACK / 2}
                y2={TRACK / 2}
                className="stroke-night"
                strokeWidth={2}
                strokeDasharray={shared ? undefined : "4 3"}
              />
            ))}
          </svg>
          {todayIndex >= 0 ? (
            <span
              className="absolute inset-y-0 w-px bg-night"
              style={{ left: pct(todayIndex + 0.5, cols) }}
            />
          ) : null}
          {weeks.map((w, i) =>
            marks.has(w.number) ? (
              <span
                key={w.number}
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                style={{ left: pct(i + 0.5, cols) }}
              >
                <Knot />
              </span>
            ) : null,
          )}
        </div>
        {/* Weeks still to come: a dotted tail, never knots. */}
        {today !== null ? (
          <div className="relative w-8 shrink-0 tablet:w-12" style={{ height: `${TRACK}px` }}>
            <span className="absolute inset-x-1 top-1/2 border-t border-dotted border-muted" />
          </div>
        ) : null}
      </div>
      <div className="flex">
        <div className="relative h-4 min-w-0 flex-1">
          {weeks.map((w, i) =>
            w.tick ? (
              <span
                key={w.number}
                className="absolute top-0 font-mono text-11 leading-4 tracking-[0.06em] text-muted uppercase"
                style={{ left: pct(i, cols) }}
              >
                {w.tick}
              </span>
            ) : null,
          )}
          {todayIndex >= 0 ? (
            <span
              className="absolute top-0 -translate-x-full pr-1 font-mono text-11 leading-4 font-medium tracking-[0.06em] text-night uppercase"
              style={{ left: pct(todayIndex + 0.5, cols) } as CSSProperties}
            >
              Hoy
            </span>
          ) : null}
        </div>
        {today !== null ? <div className="w-8 shrink-0 tablet:w-12" /> : null}
      </div>
    </div>
  );
}

/** The weeks a window spoke of the goal, as links to those windows (the path's words). */
export function GoalWeeks({
  marks,
  href,
  goalLabel,
}: {
  marks: { week: number; weekLabel: string; windowLabel: string }[];
  href: (week: number) => string;
  /** Read after each link by screen readers: which goal this week belongs to. */
  goalLabel: string;
}) {
  if (marks.length === 0)
    return <p className="m-0 text-14 text-muted">Ninguna ventana habló todavía de esta meta.</p>;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={`Ventanas de ${goalLabel}`}>
      {marks.map((m) => (
        <li key={m.week}>
          <Link
            href={href(m.week)}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-line px-3 font-mono text-11 tracking-[0.06em] text-night uppercase no-underline transition-state hover:border-night hover:bg-paper"
          >
            <Knot size={8} />
            {m.weekLabel}
            <span className="sr-only">: {m.windowLabel}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The marks of Mi Mapa, explained. Only what the figure draws. */
export function GoalLegend({ today, holiday }: { today: boolean; holiday: boolean }) {
  const item =
    "flex min-h-[16px] items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase";
  const line = (dash?: string, cls = "stroke-night", w = 2) => (
    <svg aria-hidden="true" focusable="false" width="24" height="12" className="block shrink-0">
      <line x1="0" y1="6" x2="24" y2="6" className={cls} strokeWidth={w} strokeDasharray={dash} />
    </svg>
  );
  return (
    <ul aria-label="Leyenda" className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0">
      <li className={item}>
        <span className="flex w-6 justify-center">
          <Knot />
        </span>
        Una ventana habló de la meta
      </li>
      <li className={item}>
        {line()}
        Su familia la ve
      </li>
      <li className={item}>
        {line("4 3")}
        Solo usted y sus profesores
      </li>
      {holiday ? (
        <li className={item}>
          <svg aria-hidden="true" focusable="false" width="24" height="12" className="block">
            <line x1="0" y1="6" x2="8" y2="6" className="stroke-night" strokeWidth={2} />
            <line x1="16" y1="6" x2="24" y2="6" className="stroke-night" strokeWidth={2} />
          </svg>
          Feriado
        </li>
      ) : null}
      {today ? (
        <>
          <li className={item}>
            <span className="flex w-6 justify-center">
              <span aria-hidden="true" className="block h-3 w-px bg-night" />
            </span>
            Hoy
          </li>
          <li className={item}>
            {line("1 2", "stroke-muted", 1)}
            Por venir
          </li>
        </>
      ) : null}
    </ul>
  );
}
