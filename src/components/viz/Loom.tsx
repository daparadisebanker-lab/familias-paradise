import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import {
  spokenWeek,
  todayColumn,
  type AxisWeek,
  type KnotVariant,
  type StageAttr,
} from "@/lib/viz";

import { cn } from "../ui/cn";
import {
  CasaMark,
  Knot,
  PresenceMark,
  ShareSquare,
  StateMark,
  STATE_LABEL,
  type StateMarkKind,
} from "./marks";

/** A delivered window in a student's row (telar). */
export interface LoomKnotCell {
  week: number;
  kind: "knot";
  /** Default `ventana`; `dificil` draws an open knot. */
  variant?: KnotVariant;
  /** The window, for the tutor. Makes the cell a 44 px link. */
  href?: string;
  /** What the window was about, for the accessible name. */
  label: string;
  /** The family replied: a casa mark under the knot. */
  reply?: boolean;
}

/** The share of a section that received a window (tela): a square that fills by count. */
export interface LoomShareCell {
  week: number;
  kind: "share";
  /** How many received a window. */
  n: number;
  /** Out of how many (enrolled, present). 0 draws a dashed empty square (no classes). */
  of: number;
  /** Where the cell leads (that section's week). */
  href?: string;
  /** Overrides the accessible name's count phrase ("15 de 18 con Momento"). */
  label?: string;
}

/** Where this week's window stands for one student (telar, current week). */
export interface LoomStateCell {
  week: number;
  kind: "state";
  state: StateMarkKind;
  /** Where the tutor acts on it (review, capture). */
  href?: string;
  /** Overrides the accessible name's state phrase. */
  label?: string;
}

/** One cell of the loom, placed by week number. A week with no cell is left blank. */
export type LoomCell = LoomKnotCell | LoomShareCell | LoomStateCell;

/** A trailing summary cell (after the weeks). */
export type LoomAsideCell =
  | { kind: "presence"; present: boolean }
  | { kind: "count"; n: number }
  | { kind: "text"; text: string };

/** A trailing summary column: `label` is read, `short` (≤ 4 characters) is shown. */
export interface LoomAsideColumn {
  key: string;
  /** Full name ("Oficio"). */
  label: string;
  /** Visible header ("Ofi."); default `label`. */
  short?: string;
}

/** One row of the loom: a student (telar) or a section (tela). */
export interface LoomRow {
  /** Stable key. */
  id: string;
  /** "Valentina Q." or "4.º B". */
  label: string;
  /** Where the row header leads (the student, the section). */
  href?: string;
  /** A mono note under the label ("18 estudiantes"). */
  note?: string;
  /** Stage square before the label (the tela lists every stage). */
  stage?: StageAttr;
  /** The cells, by week. */
  cells: LoomCell[];
  /** Summary cells by aside column key. */
  aside?: Record<string, LoomAsideCell>;
}

/** Props of `Loom`. */
export interface LoomProps {
  /** The week columns (`weekAxis(weekRows, today)`). */
  weeks: AxisWeek[];
  /** Week number of today: its column is marked «Hoy». */
  today: number | null;
  /** The rows, in the order to show them. */
  rows: LoomRow[];
  /** Header of the row column ("Estudiante", "Sección"). */
  rowHeader: string;
  /** Names the table for screen readers ("Momentos de 4.º B, semana por semana"). */
  caption: string;
  /** Summary columns after the weeks (the four questions, a count). */
  aside?: LoomAsideColumn[];
  /**
   * Draw each row as a thread (a hairline through past weeks, dotted after today). Default:
   * on when any cell is a knot (the telar), off otherwise (the tela).
   */
  thread?: boolean;
  className?: string;
}

function StageSquare({ stage }: { stage: StageAttr }) {
  return (
    <span data-stage={stage} className="flex shrink-0">
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 100 100"
        className="block size-[10px] fill-stage"
      >
        <path d="M0 0H100V74.7H50V100H0Z" />
      </svg>
    </span>
  );
}

function cellName(week: AxisWeek, cell: LoomCell): string {
  const w = spokenWeek(week);
  if (cell.kind === "knot")
    return [
      w,
      cell.variant === "dificil" ? "Semana difícil" : null,
      cell.label,
      cell.reply ? "La familia respondió" : null,
    ]
      .filter(Boolean)
      .join(" · ");
  if (cell.kind === "share")
    return `${w} · ${cell.label ?? (cell.of > 0 ? `${cell.n} de ${cell.of} con Momento` : "Sin clases")}`;
  return `${w} · ${cell.label ?? STATE_LABEL[cell.state]}`;
}

function Mark({ cell }: { cell: LoomCell }): ReactNode {
  if (cell.kind === "knot")
    return (
      <>
        <Knot variant={cell.variant} />
        {cell.reply ? <CasaMark /> : null}
      </>
    );
  if (cell.kind === "share") return <ShareSquare n={cell.n} of={cell.of} />;
  return <StateMark state={cell.state} />;
}

function Aside({ cell, column }: { cell: LoomAsideCell | undefined; column: LoomAsideColumn }) {
  if (!cell) return null;
  if (cell.kind === "presence")
    return (
      <span className="fp-loom-cell">
        <PresenceMark present={cell.present} size={10} />
        <span className="sr-only">
          {column.label}: {cell.present ? "sí" : "todavía no"}
        </span>
      </span>
    );
  if (cell.kind === "count")
    return <span className="fp-loom-cell text-14 font-medium tabular-nums">{cell.n}</span>;
  return <span className="fp-loom-cell font-mono text-11 text-muted uppercase">{cell.text}</span>;
}

/**
 * The telar and the tela (VISUAL_VISION §2, §6): rows × weeks, with the row header pinned
 * while the weeks scroll inside the loom's own frame (never the page; holds at 320 px).
 * A real `<table>`: row headers, week headers and every cell are read in place; a cell with
 * an `href` is a 44 px link named «Valentina Q. · Semana 9 · 30 abr · …». Week columns
 * share the width (at least 20 px each); feriado columns carry a vertical label; today's
 * column is marked «Hoy». Server component.
 */
export function Loom({
  weeks,
  today,
  rows,
  rowHeader,
  caption,
  aside = [],
  thread,
  className,
}: LoomProps) {
  const t = todayColumn(weeks, today);
  const drawThread = thread ?? rows.some((r) => r.cells.some((c) => c.kind === "knot"));
  const anyLink = rows.some((r) => r.href || r.cells.some((c) => c.href));
  const byWeek = rows.map((r) => new Map(r.cells.map((c) => [c.week, c])));
  return (
    <div
      className={cn("fp-loom-frame", className)}
      tabIndex={anyLink ? undefined : 0}
      role={anyLink ? undefined : "group"}
      aria-label={anyLink ? undefined : caption}
    >
      <table
        className="fp-loom"
        data-thread={drawThread || undefined}
        style={{ "--cols": weeks.length, "--aside": aside.length } as CSSProperties}
      >
        <caption className="sr-only">{caption}</caption>
        <colgroup>
          <col style={{ width: "var(--viz-row-head)" }} />
          {weeks.map((w) => (
            <col key={w.number} />
          ))}
          {aside.map((a) => (
            <col key={a.key} style={{ width: "var(--s-48)" }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="fp-loom-pin">
              {rowHeader}
            </th>
            {weeks.map((w, i) => (
              <th key={w.number} scope="col" data-today={i === t || undefined}>
                <span aria-hidden="true">{i === t ? "Hoy" : w.tick}</span>
                <span className="sr-only">{spokenWeek(w)}</span>
              </th>
            ))}
            {aside.map((a) => (
              <th key={a.key} scope="col" className="fp-loom-num">
                <span aria-hidden="true">{a.short ?? a.label}</span>
                <span className="sr-only">{a.label}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={r.id}>
              <th scope="row" className="fp-loom-pin">
                {(() => {
                  const head = (
                    <span className="flex min-w-0 items-center gap-2">
                      {r.stage ? <StageSquare stage={r.stage} /> : null}
                      <span className="flex min-w-0 flex-col">
                        <span className="text-14 leading-[1.2] font-medium break-words">
                          {r.label}
                        </span>
                        {r.note ? (
                          <span className="font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase">
                            {r.note}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  );
                  return r.href ? (
                    <Link
                      href={r.href}
                      prefetch={false}
                      className="fp-loom-rowlink underline-offset-4 transition-state hover:underline"
                    >
                      {head}
                    </Link>
                  ) : (
                    <span className="flex min-h-(--viz-row) items-center">{head}</span>
                  );
                })()}
              </th>
              {weeks.map((w, i) => {
                if (w.state === "feriado")
                  return ri === 0 ? (
                    <td key={w.number} rowSpan={rows.length} className="fp-loom-feriado">
                      <span aria-hidden="true">Feriado</span>
                      <span className="sr-only">{w.note ?? "Feriado"}</span>
                    </td>
                  ) : null;
                const cell = byWeek[ri]!.get(w.number);
                const name = cell ? cellName(w, cell) : null;
                return (
                  <td key={w.number} data-state={w.state} data-today={i === t || undefined}>
                    {cell && name ? (
                      cell.href ? (
                        <Link
                          href={cell.href}
                          prefetch={false}
                          aria-label={`${r.label} · ${name}`}
                          // A share square's numbers on hover too: the square alone is a fill.
                          title={cell.kind === "share" ? `${r.label} · ${name}` : undefined}
                          className="fp-loom-cell"
                        >
                          <Mark cell={cell} />
                        </Link>
                      ) : (
                        <span className="fp-loom-cell">
                          <Mark cell={cell} />
                          <span className="sr-only">{name}</span>
                        </span>
                      )
                    ) : null}
                  </td>
                );
              })}
              {aside.map((a) => (
                <td key={a.key}>
                  <Aside cell={r.aside?.[a.key]} column={a} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
