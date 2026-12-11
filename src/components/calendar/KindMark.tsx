import type { ReactNode } from "react";

import { EVENT_KIND_LABEL, type EventKind } from "@/lib/calendar/types";

import { cn } from "../ui/cn";

/**
 * The mark of each kind of date, drawn by hand in a 12-unit box. Each kind has its own
 * silhouette, so the marks read without colour (VISUAL_VISION §3): only the Momento uses the
 * stage colour, as a fill, and it is also the only window (a square with its mullion cross).
 * Decorative (aria-hidden): the day or row that uses a mark carries the words.
 */
const SHAPES: Record<EventKind, ReactNode> = {
  // The window: stage fill, deep edge, cream mullion cross.
  momento: (
    <>
      <rect
        x="0.5"
        y="0.5"
        width="11"
        height="11"
        rx="1"
        className="fill-stage stroke-stage-deep"
      />
      <path d="M6 1v10M1 6h10" className="stroke-ground" strokeWidth="1.5" />
    </>
  ),
  // A milestone: a diamond outline.
  revision_bimestre: (
    <path
      d="M6 0.9 11.1 6 6 11.1 0.9 6Z"
      className="fill-(--viz-bg) stroke-night"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  ),
  // A page with a folded corner and two lines of text.
  informe: (
    <>
      <path
        d="M1.75 0.75H7.5L10.25 3.5V11.25H1.75Z"
        className="fill-(--viz-bg) stroke-night"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M4 6.5h4M4 9h4" className="stroke-night" strokeWidth="1" />
    </>
  ),
  // Two people: the student in front (filled), the family beside (outline).
  conferencia: (
    <>
      <rect
        x="5.75"
        y="2.75"
        width="5.5"
        height="6.5"
        rx="1"
        className="fill-(--viz-bg) stroke-night"
        strokeWidth="1.5"
      />
      <rect x="0.5" y="2" width="6.5" height="8" rx="1" className="fill-night" />
    </>
  ),
  // A triangle: a set task.
  evaluacion: <path d="M6 0.75 11.5 11.25H0.5Z" className="fill-night" />,
  // A hatched square: a day without classes (the figures' «Feriado» break, as a field).
  feriado: (
    <>
      <rect
        x="0.5"
        y="0.5"
        width="11"
        height="11"
        rx="1"
        className="fill-(--viz-bg) stroke-muted"
        strokeWidth="1"
      />
      <path d="M0.5 5.5 5.5 0.5M0.5 11.5 11.5 0.5M6.5 11.5 11.5 6.5" className="stroke-muted" />
    </>
  ),
  // A pennant on its pole: the school gathers.
  actividad: (
    <>
      <path d="M1.75 0.5V11.5" className="stroke-night" strokeWidth="1.5" />
      <path d="M2.5 1H11L8.5 4.25 11 7.5H2.5Z" className="fill-night" />
    </>
  ),
  // Three lines of a note.
  aviso: (
    <>
      <rect x="0.5" y="1.5" width="11" height="2" rx="0.5" className="fill-night" />
      <rect x="0.5" y="5" width="11" height="2" rx="0.5" className="fill-night" />
      <rect x="0.5" y="8.5" width="6.5" height="2" rx="0.5" className="fill-night" />
    </>
  ),
};

export function KindMark({
  kind,
  size = 12,
  className,
}: {
  kind: EventKind;
  /** Side in px (default 12, the knot). */
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 12 12"
      width={size}
      height={size}
      data-kind={kind}
      className={cn("block shrink-0 overflow-visible", className)}
    >
      {SHAPES[kind]}
    </svg>
  );
}

/** The kinds a calendar draws, each with its mark and name, as a list (mono 11 px). */
export function KindLegend({
  kinds,
  today = false,
  label = "Leyenda del calendario",
  className,
}: {
  /** The kinds the calendar actually draws, in legend order. */
  kinds: readonly EventKind[];
  /** Add the «Hoy» mark. */
  today?: boolean;
  label?: string;
  className?: string;
}) {
  if (kinds.length === 0 && !today) return null;
  return (
    <ul
      aria-label={label}
      className={cn("m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0", className)}
    >
      {kinds.map((k) => (
        <li
          key={k}
          className="flex min-h-[16px] items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase"
        >
          <KindMark kind={k} />
          {EVENT_KIND_LABEL[k]}
        </li>
      ))}
      {today ? (
        <li className="flex min-h-[16px] items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase">
          <span aria-hidden="true" className="flex size-3 shrink-0 items-start">
            <span className="block h-[2px] w-full bg-night" />
          </span>
          Hoy
        </li>
      ) : null}
    </ul>
  );
}
