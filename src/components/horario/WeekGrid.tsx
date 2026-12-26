import type { ReactNode } from "react";

import { Record, cn } from "@/components/ui";
import { formatTime } from "@/lib/format";
import {
  bellInstant,
  dayPlan,
  WEEKDAY_NAMES,
  WEEKDAYS,
  type Block,
  type Period,
  type Timetable,
} from "@/lib/timetable/model";

import "./horario.css";

/** Today's column and the hour that is running, if the bell is. */
export interface NowMark {
  weekday: number;
  position: number | null;
}

const hour = (h: string) => formatTime(bellInstant("2027-01-04", h));

/**
 * SW-07 · a section's week, always drawn the same way for everyone: rows are the bell, columns
 * the days. A real table from 700 px of container; under that, one list per day. The hour that
 * is running is on night.
 */
export function WeekGrid({
  t,
  now,
  cell,
  caption,
}: {
  t: Pick<Timetable, "periods" | "blocks">;
  now: NowMark | null;
  /** Draws a cell's content (the editor makes it a link). */
  cell?: (block: Block | null, at: { weekday: number; position: number }) => ReactNode;
  caption: string;
}) {
  const draw = cell ?? ((b: Block | null) => <BlockWords block={b} />);
  const running = (weekday: number, p: Period) =>
    now?.weekday === weekday && now.position === p.position;
  return (
    <div className="@container" data-week-grid>
      <table className="fp-week-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Hora</span>
            </th>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" data-today={now?.weekday === d ? "" : undefined}>
                {WEEKDAY_NAMES[d]}
                {now?.weekday === d ? <span className="sr-only"> (hoy)</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.periods.map((p) =>
            p.kind === "clase" ? (
              <tr key={p.position}>
                <th scope="row">
                  <span className="block font-medium">{hour(p.start)}</span>
                  <Record>{p.label}</Record>
                </th>
                {WEEKDAYS.map((d) => (
                  <td key={d} data-now={running(d, p) ? "" : undefined}>
                    {draw(
                      t.blocks.find((b) => b.weekday === d && b.position === p.position) ?? null,
                      { weekday: d, position: p.position },
                    )}
                  </td>
                ))}
              </tr>
            ) : (
              <tr key={p.position} data-break>
                <th scope="row">{hour(p.start)}</th>
                <td colSpan={5}>
                  {p.label} · hasta las {hour(p.end)}
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      <div className="fp-week-days">
        {[...WEEKDAYS]
          .sort((a, b) => order(a, now) - order(b, now))
          .map((d) => (
            <section key={d} aria-label={WEEKDAY_NAMES[d]}>
              <h3 className="m-0 pb-2 text-20 font-semibold">
                {WEEKDAY_NAMES[d]}
                {now?.weekday === d ? " · hoy" : ""}
              </h3>
              <ol className="m-0 list-none p-0">
                {dayPlan(t, d).map(({ period: p, block }) => (
                  <li
                    key={p.position}
                    data-break={p.kind === "clase" ? undefined : ""}
                    data-now={running(d, p) ? "" : undefined}
                  >
                    <span className="type-record text-12">{hour(p.start)}</span>
                    {p.kind === "clase" ? (
                      <div className="min-w-0">
                        {draw(block, { weekday: d, position: p.position })}
                      </div>
                    ) : (
                      <span>{p.label}</span>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))}
      </div>
    </div>
  );
}

/** On a phone today comes first, then the days that follow. */
function order(d: number, now: NowMark | null): number {
  return now && now.weekday <= 5 ? (d - now.weekday + 5) % 5 : d;
}

export function BlockWords({ block: b }: { block: Block | null }) {
  if (!b) return <span className="text-muted">Libre</span>;
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="leading-[1.25] font-semibold">{b.title}</span>
      {b.teacher || b.room || b.section ? (
        <span className={cn("text-14 leading-[1.3]", "fp-week-detail")}>
          {[b.section, b.teacher, b.room].filter(Boolean).join(" · ")}
        </span>
      ) : null}
    </span>
  );
}
