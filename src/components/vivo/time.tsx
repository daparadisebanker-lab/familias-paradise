import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/components/ui/cn";
import { formatTime } from "@/lib/format";

import "./vivo.css";

/**
 * Visible time (DESIGN_GUIDE §15, components 4 and 13): the week as five days with today's
 * column, and a day's agenda with the now line. Server components. Every time on them is one
 * the app itself produces or a person registered (capture closes, Momentos leave, a notice);
 * none is invented.
 */

export interface RailEvent {
  /** A Lima day, "YYYY-MM-DD". */
  day: string;
  /** The instant, for ordering and for the now line. */
  at: string;
  /** «Vie · 3:00 p. m.» */
  when: string;
  text: ReactNode;
}

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
function weekdayOf(day: string): number {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * A rail event from a Lima day and an optional wall-clock time ("16:00"): its instant as an
 * ISO string (so events and the now line order as instants) and its short label («Vie ·
 * 4:00 p. m.», or «Vie» for an untimed date, which sorts at the start of its day).
 */
export function railEvent(day: string, time: string | undefined, text: ReactNode): RailEvent {
  const at = new Date(`${day}T${time ?? "00:00"}:00-05:00`);
  const wd = WEEKDAYS[weekdayOf(day)]!;
  return {
    day,
    at: at.toISOString(),
    when: time ? `${wd} · ${formatTime(at)}` : `${wd} ${Number(day.slice(8))}`,
    text,
  };
}

/** Monday to Friday of the school week that holds `today` (a weekend shows the next one). */
export function schoolDays(today: string): string[] {
  const wd = weekdayOf(today);
  const monday = addDays(today, wd === 0 ? 1 : wd === 6 ? 2 : 1 - wd);
  return [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
}

/**
 * 4. The week rail: five days as large numerals, today's column in night, a short pill under
 * each day for how many timed things fall on it; under it, the week's agenda in order with a
 * night rule at this minute («Ahora · 10:00 a. m.»).
 */
export function WeekRail({
  today,
  nowAt,
  nowLabel,
  events,
  label = "Su semana",
  className,
}: {
  today: string;
  nowAt: string;
  nowLabel: string;
  events: readonly RailEvent[];
  label?: string;
  className?: string;
}) {
  const days = schoolDays(today);
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  const nowIndex = sorted.findIndex((e) => e.at > nowAt);
  const at = nowIndex === -1 ? sorted.length : nowIndex;
  return (
    <section aria-label={label} className={cn("fp-v-rail", className)} data-week-rail>
      <ol className="fp-v-rail-days">
        {days.map((d) => {
          const n = sorted.filter((e) => e.day === d).length;
          const when = d < today ? "pasado" : d === today ? "hoy" : "por_venir";
          return (
            <li
              key={d}
              className="fp-v-rail-day"
              data-when={when}
              aria-current={when === "hoy" ? "date" : undefined}
            >
              <span aria-hidden="true">{WEEKDAYS[weekdayOf(d)]}</span>
              <b aria-hidden="true">{Number(d.slice(8))}</b>
              <i aria-hidden="true" style={{ "--n": n } as CSSProperties} />
              <span className="sr-only">
                {when === "hoy" ? "Hoy, " : ""}
                {LONG[weekdayOf(d)]} {Number(d.slice(8))}
                {n ? `: ${n === 1 ? "una fecha" : `${n} fechas`}` : ""}
              </span>
            </li>
          );
        })}
      </ol>
      <ol className="fp-v-agenda">
        {sorted.slice(0, at).map((e) => (
          <AgendaItem key={e.at + e.when} e={e} />
        ))}
        <li data-now>
          <span className="fp-v-pill">Ahora · {nowLabel}</span>
        </li>
        {sorted.slice(at).map((e) => (
          <AgendaItem key={e.at + e.when} e={e} />
        ))}
      </ol>
    </section>
  );
}

function AgendaItem({ e }: { e: RailEvent }) {
  return (
    <li>
      <time dateTime={e.at}>{e.when}</time>
      <span className="text-14 leading-[1.4]">{e.text}</span>
    </li>
  );
}

/**
 * 13. Today's timeline: an hour rail on the left, each timed thing on a block, the now line
 * as a night rule with the hour on a pill. Things already past are drawn open (dashed).
 */
export function DayTimeline({
  items,
  nowAt,
  nowLabel,
  className,
}: {
  items: readonly { at: string; time: string; title: ReactNode; detail?: ReactNode }[];
  nowAt: string;
  nowLabel: string;
  className?: string;
}) {
  const sorted = [...items].sort((a, b) => a.at.localeCompare(b.at));
  const i = sorted.findIndex((e) => e.at > nowAt);
  const at = i === -1 ? sorted.length : i;
  const row = (e: (typeof sorted)[number], past: boolean) => (
    <li key={e.at + e.time} data-past={past ? "" : undefined}>
      <time dateTime={e.at}>{e.time}</time>
      <span className="text-14 font-semibold">{e.title}</span>
      {e.detail ? <span className="text-14 text-muted">{e.detail}</span> : null}
    </li>
  );
  return (
    <ol className={cn("fp-v-timeline", className)} data-day-timeline>
      {sorted.slice(0, at).map((e) => row(e, true))}
      <li data-now aria-label={`Ahora, ${nowLabel}`}>
        <time dateTime={nowAt}>{nowLabel}</time>
      </li>
      {sorted.slice(at).map((e) => row(e, false))}
    </ol>
  );
}
