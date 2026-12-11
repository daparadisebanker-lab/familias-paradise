import type { CSSProperties } from "react";

import {
  fillFraction,
  scaleMax,
  seriesByWeek,
  spokenWeek,
  todayColumn,
  type AxisWeek,
  type WeekCount,
} from "@/lib/viz";

import { cn } from "../ui/cn";

/** One small multiple: a weekly count series. */
export interface Series {
  key: string;
  /** "Momentos entregados". */
  label: string;
  /** Counts by week (weeks with no row count as 0; weeks after `today` are never drawn). */
  values: WeekCount[];
  /**
   * Optional whole per week (enrolled, or the windows delivered): drawn as a pale column
   * behind each bar, and written beside the shown week's count («99 de 150»).
   */
  of?: WeekCount[];
}

/** Props of `SmallMultiples`. */
export interface SmallMultiplesProps {
  /** The shared week axis (`weekAxis(weekRows, today)`). */
  weeks: AxisWeek[];
  /** Today's week: later weeks are drawn as a dotted baseline only. */
  today: number | null;
  /** The series, one small figure each, in reading order. */
  series: Series[];
  /**
   * The week whose count is written beside each label and drawn in night. Default: the last
   * week up to `today` with any data.
   */
  current?: number | null;
  /** `shared` (default): one scale for all, so heights compare. `own`: each its own. */
  scale?: "shared" | "own";
  /** Names the figure's hidden table ("Momentos por semana"). */
  label: string;
  className?: string;
}

/**
 * Several tiny count series on one week axis (VISUAL_VISION §6, Tendencia): a row per
 * series with its label and the current week's count, then one bar per week; weeks to come
 * are a dotted baseline, feriados an empty column. Month ticks under the last row. Counts
 * only, no targets. A hidden table carries every number. Server component.
 */
export function SmallMultiples({
  weeks,
  today,
  series,
  current,
  scale = "shared",
  label,
  className,
}: SmallMultiplesProps) {
  const numbers = weeks.map((w) => w.number);
  const lastWeek = today ?? weeks.at(-1)?.number ?? null;
  const rows = series.map((s) => ({
    s,
    values: seriesByWeek(numbers, s.values, lastWeek),
    of: s.of ? seriesByWeek(numbers, s.of, lastWeek) : null,
  }));
  const tIndex = todayColumn(weeks, today);
  const withData = weeks
    .map((w, i) => ({ w, i }))
    .filter(({ w, i }) => w.state !== "feriado" && (tIndex === null || i <= tIndex))
    .filter(({ i }) => rows.some((r) => (r.values[i] ?? 0) > 0));
  const currentWeek = current ?? withData.at(-1)?.w.number ?? null;
  const ci = currentWeek === null ? -1 : numbers.indexOf(currentWeek);
  const sharedMax = scaleMax(
    rows.flatMap((r) => [...r.values, ...(r.of ?? [])].map((v) => v ?? 0)),
  );
  const cols = weeks.length;

  return (
    <div className={cn("flex min-w-0 flex-col gap-6", className)}>
      {rows.map(({ s, values, of }) => {
        const max =
          scale === "shared" ? sharedMax : scaleMax([...values, ...(of ?? [])].map((v) => v ?? 0));
        const now = ci >= 0 ? values[ci] : null;
        const whole = ci >= 0 && of ? of[ci] : null;
        return (
          <div key={s.key} aria-hidden="true" className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-14 leading-[1.4] font-medium">{s.label}</span>
              {now !== null && now !== undefined && ci >= 0 ? (
                <span className="flex shrink-0 items-baseline gap-2">
                  <span className="font-mono text-11 tracking-[0.06em] text-muted uppercase">
                    {weeks[ci]!.label}
                  </span>
                  <span className="text-16 font-semibold tabular-nums">
                    {now}
                    {whole !== null && whole !== undefined && whole > 0 ? (
                      <span className="text-14 font-medium text-muted"> de {whole}</span>
                    ) : null}
                  </span>
                </span>
              ) : null}
            </div>
            <div className="fp-sm-plot" style={{ "--cols": cols } as CSSProperties}>
              {weeks.map((w, i) => {
                const v = values[i];
                const o = of?.[i];
                return (
                  <span
                    key={w.number}
                    className="fp-sm-col"
                    data-state={w.state}
                    data-current={i === ci || undefined}
                  >
                    {w.state !== "feriado" && o !== null && o !== undefined && o > 0 ? (
                      <span
                        className="fp-sm-of"
                        style={{ "--of": fillFraction(o, max).toFixed(3) } as CSSProperties}
                      />
                    ) : null}
                    {w.state !== "feriado" && v !== null && v !== undefined && v > 0 ? (
                      <span
                        className="fp-sm-bar"
                        style={{ "--v": fillFraction(v, max).toFixed(3) } as CSSProperties}
                      />
                    ) : null}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
      <div
        aria-hidden="true"
        className="fp-sm-axis -mt-4"
        style={{ "--cols": cols } as CSSProperties}
      >
        {weeks.map((w, i) =>
          w.tick ? (
            <span
              key={w.number}
              className="absolute top-0 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase"
              style={{ left: `${((i / cols) * 100).toFixed(3)}%` }}
            >
              {w.tick}
            </span>
          ) : null,
        )}
      </div>
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">Semana</th>
              {rows.map(({ s }) => (
                <th key={s.key} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((w, i) =>
              w.state === "lectiva" ? (
                <tr key={w.number}>
                  <th scope="row">{spokenWeek(w)}</th>
                  {rows.map(({ s, values, of }) => (
                    <td key={s.key}>
                      {values[i] ?? 0}
                      {of?.[i] ? ` de ${of[i]}` : ""}
                    </td>
                  ))}
                </tr>
              ) : null,
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
