import type { ReactNode } from "react";

import type { StageAttr } from "@/lib/viz";

import { Eyebrow, Record } from "../ui/Eyebrow";
import { cn } from "../ui/cn";
import { Legend, type LegendItem } from "./Legend";

/** A visually hidden table: the text equivalent of a figure (VISUAL_VISION §3, rule 5). */
export interface FigureTable {
  /** Names the table for screen readers ("Momentos por pregunta"). */
  caption: string;
  /** Column headers. */
  columns: string[];
  /** Rows of cells; the first cell of each row is its header. */
  rows: (string | number)[][];
}

/** Props of `Figure`. */
export interface FigureProps {
  /** Mono eyebrow naming the figure ("Las cuatro preguntas"). */
  eyebrow: string;
  /** Render the eyebrow as a heading of this level when the figure opens a section. */
  headingLevel?: 2 | 3 | 4;
  /** Optional large summary in the serif (one figure per screen at most: "Once Momentos"). */
  lead?: string;
  /**
   * One line in plain Spanish that says what the figure counts, and for a child that it is not
   * a grade: «De qué han hablado sus once ventanas. No es una calificación.» Required.
   */
  caption: string;
  /** Source line in small record type under the figure ("Momentos entregados · al vie 28 may"). */
  source?: string;
  /** The marks this figure draws, explained under it. */
  legend?: readonly LegendItem[];
  /** Hidden table with the figure's numbers, when the figure has no list or links of its own. */
  table?: FigureTable;
  /** Sets data-stage on the figure (one stage per screen: usually inherited instead). */
  stage?: StageAttr;
  /** The surface under the figure: ground (default) or a paper panel with 24 px padding. */
  surface?: "ground" | "paper";
  className?: string;
  /** The figure itself: YearThread, Loom, QuestionTally… */
  children: ReactNode;
}

/**
 * The frame of every figure: a `<figure>` whose `<figcaption>` holds the eyebrow, an
 * optional serif lead and the one-line caption; then the figure, its legend, its source line
 * and, if given, a visually hidden table. Server component.
 */
export function Figure({
  eyebrow,
  headingLevel,
  lead,
  caption,
  source,
  legend,
  table,
  stage,
  surface = "ground",
  className,
  children,
}: FigureProps) {
  return (
    <figure
      data-stage={stage}
      data-surface={surface}
      className={cn(
        "fp-figure m-0 flex min-w-0 flex-col gap-4",
        surface === "paper" && "rounded-panel surface-paper p-6",
        className,
      )}
    >
      <figcaption className="flex flex-col gap-2">
        <Eyebrow as={headingLevel ? (`h${headingLevel}` as const) : "div"} className="m-0">
          {eyebrow}
        </Eyebrow>
        {lead ? (
          <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em] [font-variant-numeric:lining-nums]">
            {lead}
          </p>
        ) : null}
        <p className="m-0 max-w-[60ch] text-14 text-muted">{caption}</p>
      </figcaption>
      <div className="min-w-0">{children}</div>
      {legend?.length ? <Legend items={legend} /> : null}
      {source ? <Record>{source}</Record> : null}
      {table ? (
        <div className="sr-only">
          <table>
            <caption>{table.caption}</caption>
            <thead>
              <tr>
                {table.columns.map((c) => (
                  <th key={c} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((cell, j) =>
                    j === 0 ? (
                      <th key={j} scope="row">
                        {cell}
                      </th>
                    ) : (
                      <td key={j}>{cell}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </figure>
  );
}
