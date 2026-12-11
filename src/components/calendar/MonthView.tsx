"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { eventSourceLine, eventTime } from "@/lib/calendar/events";
import {
  addMonths,
  clampDay,
  daysInMonth,
  longDayLabel,
  monthLabel,
  monthName,
  monthOf,
  monthLayout,
  stepDay,
  stepForKey,
  WEEKDAY_HEADERS,
  type DayCell,
} from "@/lib/calendar/month";
import {
  EVENT_KINDS,
  EVENT_KIND_LABEL,
  EVENT_KIND_SHORT,
  type CalendarEvent,
  type SourceAudience,
} from "@/lib/calendar/types";

import { Eyebrow, Record } from "../ui/Eyebrow";
import { cn } from "../ui/cn";
import { DateBlock } from "./DateBlock";
import { KindLegend, KindMark } from "./KindMark";

/**
 * The month view: a month grid with its marked days, a legend, today, the chosen day's
 * dates, and the whole month as a text list (the reading order for screen readers and the
 * main read on a phone). Monday first, es-PE, every day a Lima calendar day.
 *
 * Built by hand like the figures (DESIGN_GUIDE §12): hairlines above each week, a 2 px night
 * rule over today with mono «Hoy», a hatched field on a holiday, and one mark per kind of
 * date, each its own shape (KindMark), so nothing depends on colour. Tokens only, 2 px
 * radius, no shadow, no gradient.
 *
 * Keyboard (WAI-ARIA grid / date picker): one Tab stop in the grid; arrows move a day or a
 * week, Home and End go to the week's ends, Page Up and Page Down change month. Selection
 * follows focus. The buttons above change month too.
 *
 * A client component only for that keyboard and the month state; the props are plain data.
 * `events` should already be filtered for the viewer (src/lib/calendar `forViewer`).
 */
export interface MonthViewProps {
  events: readonly CalendarEvent[];
  /** Who reads it: families never see the names of the school's internal documents. */
  audience: SourceAudience;
  /** Today, a Lima day ("YYYY-MM-DD") from the request clock; null when the view has no "now". */
  today: string | null;
  /** The month to open on ("YYYY-MM"); default today's month. */
  initialMonth?: string;
  /** The day selected at first; default today when it is in the opening month, else the 1st. */
  initialDay?: string;
  /** First and last day the view may move to (the school year); null for no bound. */
  min?: string | null;
  max?: string | null;
  /** School week numbers by the Monday of the week ("2027-05-24" → 13), shown beside each row from 600 px. */
  weekNumbers?: Readonly<Record<string, number>>;
  /** Mono eyebrow over the month's name. */
  title?: string;
  headingLevel?: 2 | 3;
  /**
   * Said under the month's list, whether or not it has dates: for example, that the school's
   * own dates are not loaded yet, so a month with only Momentos is not mistaken for complete.
   */
  note?: string;
  /** The surface the view sits on: selected and hatched days are drawn against it. */
  surface?: "ground" | "paper";
  className?: string;
}

export function MonthView({
  events,
  audience,
  today,
  initialMonth,
  initialDay,
  min = null,
  max = null,
  weekNumbers,
  title = "Calendario",
  headingLevel = 2,
  note,
  surface = "ground",
  className,
}: MonthViewProps) {
  const startMonth = initialMonth ?? (today ? monthOf(today) : monthOf(min ?? "2027-03-01"));
  const startDay =
    initialDay ?? (today && monthOf(today) === startMonth ? today : `${startMonth}-01`);
  const [active, setActive] = useState(() => clampDay(startDay, min, max));
  const month = monthOf(active);
  const layout = useMemo(() => monthLayout(month, events, today), [month, events, today]);
  const grid = useRef<HTMLTableElement>(null);
  const moved = useRef(false);
  const uid = useId();
  const monthId = `${uid}-mes`;
  const helpId = `${uid}-ayuda`;

  // After a keyboard move, the newly active day takes focus (it may be in a new month).
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${active}"]`)?.focus();
  }, [active]);

  const prevMonth = addMonths(month, -1);
  const nextMonth = addMonths(month, 1);
  const canPrev = !min || `${prevMonth}-31` >= min;
  const canNext = !max || `${nextMonth}-01` <= max;

  function goMonth(target: string) {
    // Keep the day of the month where it exists (31 → 30), within the bounds.
    const d = Math.min(Number(active.slice(8)), daysInMonth(target));
    setActive(clampDay(`${target}-${String(d).padStart(2, "0")}`, min, max));
  }

  function onKeyDown(e: KeyboardEvent<HTMLTableElement>) {
    const step = stepForKey(e.key);
    if (!step) return;
    e.preventDefault();
    const next = clampDay(stepDay(active, step), min, max);
    if (next === active) return;
    moved.current = true;
    setActive(next);
  }

  const selected = layout.weeks.flat().find((c) => c.date === active) ?? null;
  const kinds = EVENT_KINDS.filter((k) => layout.events.some((e) => e.kind === k));
  const showsToday = today !== null && monthOf(today) === month;
  const Heading = `h${headingLevel}` as const;
  const label = monthLabel(month);

  return (
    <section
      data-surface={surface}
      className={cn(
        "fp-month @container flex min-w-0 flex-col gap-6",
        surface === "paper" ? "[--viz-bg:var(--paper)] [--viz-hover:var(--ground)]" : "",
        className,
      )}
      aria-labelledby={monthId}
    >
      <div className="flex items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <Eyebrow>{title}</Eyebrow>
          <Heading
            id={monthId}
            aria-live="polite"
            className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em] first-letter:uppercase @min-[600px]:text-38 @min-[600px]:leading-[1.08]"
          >
            {label}
          </Heading>
        </div>
        <div className="flex shrink-0" data-print="hide">
          <MonthButton
            direction="prev"
            disabled={!canPrev}
            label={`Mes anterior: ${monthLabel(prevMonth)}`}
            onClick={() => goMonth(prevMonth)}
          />
          <MonthButton
            direction="next"
            disabled={!canNext}
            label={`Mes siguiente: ${monthLabel(nextMonth)}`}
            onClick={() => goMonth(nextMonth)}
          />
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-6 @min-[900px]:grid @min-[900px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] @min-[900px]:items-start @min-[900px]:gap-12">
        <div className="flex min-w-0 flex-col gap-4">
          <p id={helpId} className="sr-only">
            Use las flechas para moverse por los días, Inicio y Fin para ir al comienzo o al final
            de la semana, y Re Pág o Av Pág para cambiar de mes.
          </p>
          <table
            ref={grid}
            role="grid"
            aria-labelledby={monthId}
            aria-describedby={helpId}
            onKeyDown={onKeyDown}
            className="w-full table-fixed border-collapse border-t-2 border-night"
          >
            <thead>
              <tr>
                {weekNumbers ? (
                  <th scope="col" className="hidden w-12 p-0 @min-[600px]:table-cell">
                    <span className="sr-only">Semana del año escolar</span>
                  </th>
                ) : null}
                {WEEKDAY_HEADERS.map((d) => (
                  <th
                    key={d.long}
                    scope="col"
                    abbr={d.long}
                    className={cn(
                      "px-1 pt-2 pb-2 text-left font-mono text-11 leading-[1.5] font-medium tracking-[0.1em] uppercase",
                      d.long === "sábado" || d.long === "domingo" ? "text-muted" : "text-night",
                    )}
                  >
                    <span aria-hidden="true">{d.short}</span>
                    <span className="sr-only">{d.long}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {layout.weeks.map((week) => (
                <tr key={week[0]!.date}>
                  {weekNumbers ? (
                    <th
                      scope="row"
                      className="hidden border-t border-line px-1 pt-2 text-left align-top font-mono text-11 leading-[1.5] font-normal tracking-[0.06em] text-muted @min-[600px]:table-cell"
                    >
                      {weekNumbers[week[0]!.date] ? (
                        <>
                          <span aria-hidden="true">S{weekNumbers[week[0]!.date]}</span>
                          <span className="sr-only">Semana {weekNumbers[week[0]!.date]}</span>
                        </>
                      ) : null}
                    </th>
                  ) : null}
                  {week.map((cell) =>
                    cell.inMonth ? (
                      <DayCellView
                        key={cell.date}
                        cell={cell}
                        selected={cell.date === active}
                        onSelect={() => setActive(cell.date)}
                      />
                    ) : (
                      <td key={cell.date} className="border-t border-line p-0" />
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <KindLegend kinds={kinds} today={showsToday} />
        </div>

        <div className="flex min-w-0 flex-col gap-8">
          <SelectedDay cell={selected} audience={audience} />
          <MonthList
            month={month}
            events={layout.events}
            audience={audience}
            note={note}
            headingLevel={headingLevel === 2 ? 3 : 4}
          />
        </div>
      </div>
    </section>
  );
}

function MonthButton({
  direction,
  disabled,
  label,
  onClick,
}: {
  direction: "prev" | "next";
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-12 items-center justify-center rounded-pill text-night transition-state hover:bg-(--viz-hover) active:bg-(--viz-hover) disabled:cursor-default disabled:text-line disabled:hover:bg-transparent"
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 16 16"
        width="16"
        height="16"
        className="fill-none stroke-current"
        strokeWidth="2"
      >
        <path d={direction === "prev" ? "M10 3 5 8l5 5" : "M6 3l5 5-5 5"} />
      </svg>
    </button>
  );
}

/** What a screen reader hears for a day: «jueves 27 de mayo de 2027, hoy: Momento de la semana». */
function dayLabel(cell: DayCell): string {
  const parts = [longDayLabel(cell.date)];
  if (cell.isToday) parts.push("hoy");
  const head = parts.join(", ");
  if (cell.events.length === 0) return `${head}: sin fechas`;
  return `${head}: ${cell.events.map((e) => e.title).join("; ")}`;
}

function DayCellView({
  cell,
  selected,
  onSelect,
}: {
  cell: DayCell;
  selected: boolean;
  onSelect: () => void;
}) {
  const holiday = cell.events.some((e) => e.kind === "feriado");
  const kinds = EVENT_KINDS.filter((k) => cell.events.some((e) => e.kind === k));
  const shown = kinds.slice(0, 3);
  const more = kinds.length - shown.length;
  return (
    <td
      role="gridcell"
      data-day={cell.date}
      data-today={cell.isToday || undefined}
      tabIndex={selected ? 0 : -1}
      aria-selected={selected}
      aria-current={cell.isToday ? "date" : undefined}
      onClick={onSelect}
      className={cn(
        "relative h-12 cursor-pointer p-0 align-top outline-offset-[-2px] transition-state @min-[600px]:h-16 @min-[900px]:h-24",
        cell.isToday ? "border-t-2 border-night" : "border-t border-line",
        selected ? "bg-(--viz-hover)" : "hover:bg-(--viz-hover)",
      )}
    >
      {holiday ? <Hatch /> : null}
      <span className="relative flex h-full flex-col gap-1 px-1 pt-1 pb-2" aria-hidden="true">
        <span className="flex items-baseline justify-between gap-1">
          <span
            className={cn(
              "font-mono text-12 leading-[1.5] [font-variant-numeric:tabular-nums]",
              cell.isWeekend && !selected ? "text-muted" : "text-night",
              selected && "font-medium underline decoration-2 underline-offset-4",
            )}
          >
            {cell.day}
          </span>
          {cell.isToday ? (
            <span className="hidden font-mono text-11 leading-[1.5] tracking-[0.06em] uppercase @min-[600px]:inline">
              Hoy
            </span>
          ) : null}
        </span>
        {shown.length ? (
          <span className="flex flex-wrap items-center gap-1 @min-[900px]:hidden">
            {shown.map((k) => (
              <KindMark key={k} kind={k} size={10} className="@min-[600px]:size-3" />
            ))}
            {more > 0 ? (
              <span className="font-mono text-11 leading-none text-muted">+{more}</span>
            ) : null}
          </span>
        ) : null}
        {shown.length ? (
          <span className="hidden min-w-0 flex-col gap-1 @min-[900px]:flex">
            {shown.map((k) => (
              <span key={k} className="flex min-w-0 items-center gap-1">
                <KindMark kind={k} />
                <span className="truncate text-11 leading-[1.5] text-night">
                  {EVENT_KIND_SHORT[k]}
                </span>
              </span>
            ))}
            {more > 0 ? (
              <span className="font-mono text-11 leading-[1.5] text-muted">+{more}</span>
            ) : null}
          </span>
        ) : null}
      </span>
      <span className="sr-only">{dayLabel(cell)}</span>
    </td>
  );
}

/** A holiday's field: hairline hatching across the day, drawn in SVG (no gradients). */
function Hatch() {
  const patternId = `hatch${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg aria-hidden="true" focusable="false" className="absolute inset-0 size-full">
      <defs>
        <pattern
          id={patternId}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="8" className="stroke-line" strokeWidth="2" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}

/** One date as a row: mark and kind, the title, the time, the source line. */
function EventRow({
  event,
  withDate,
  audience,
}: {
  event: CalendarEvent;
  withDate: boolean;
  audience: SourceAudience;
}) {
  const time = eventTime(event);
  return (
    <li data-kind={event.kind} className="flex min-w-0 items-start gap-4 border-t border-line pt-4">
      {withDate ? (
        <DateBlock
          date={event.date}
          end={event.end}
          size="sm"
          surface={event.kind === "momento" ? "stage" : "paper"}
          weekday
          even
        />
      ) : null}
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase">
          <KindMark kind={event.kind} />
          {EVENT_KIND_LABEL[event.kind]}
          {time ? ` · ${time}` : null}
        </div>
        <p className="m-0 font-medium">{event.title}</p>
        {event.body ? (
          <p className="m-0 max-w-[60ch] text-14 leading-[1.45] text-pretty text-muted">
            {event.body}
          </p>
        ) : null}
        <Record>{eventSourceLine(event, audience)}</Record>
      </div>
    </li>
  );
}

/** The chosen day: its date block and its dates. */
function SelectedDay({ cell, audience }: { cell: DayCell | null; audience: SourceAudience }) {
  if (!cell) return null;
  return (
    <div className="flex min-w-0 items-start gap-4" data-selected-day={cell.date}>
      <DateBlock
        date={cell.date}
        size="md"
        weekday
        label={cell.isToday ? "Hoy" : undefined}
        surface={cell.events.some((e) => e.kind === "momento") ? "stage" : "paper"}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {cell.events.length === 0 ? (
          <p className="m-0 pt-2 text-muted">Sin fechas registradas este día.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-4 p-0 [&>li:first-child]:border-t-0 [&>li:first-child]:pt-0">
            {cell.events.map((e) => (
              <EventRow key={e.id} event={e} withDate={false} audience={audience} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The month as text: every date in reading order, each with its source. */
function MonthList({
  month,
  events,
  audience,
  note,
  headingLevel,
}: {
  month: string;
  events: readonly CalendarEvent[];
  audience: SourceAudience;
  note?: string;
  headingLevel: 3 | 4;
}) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Eyebrow as={Heading} className="m-0">
        Fechas de {monthName(month)}
      </Eyebrow>
      {events.length === 0 ? (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <p className="m-0 text-muted">No hay fechas registradas en {monthName(month)}.</p>
        </div>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-4 p-0">
          {events.map((e) => (
            <EventRow key={e.id} event={e} withDate audience={audience} />
          ))}
        </ol>
      )}
      {note ? <p className="m-0 text-14 text-muted">{note}</p> : null}
    </div>
  );
}
