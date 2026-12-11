import Link from "next/link";
import type { ReactNode } from "react";

import { PDP_LABEL, PDP_QUESTIONS, type PdpQuestion } from "@/lib/domain/enums";
import type { QuestionCounts } from "@/lib/viz";

import { cn } from "../ui/cn";
import { Knot } from "./marks";

/** Props of `QuestionTally`. */
export interface QuestionTallyProps {
  /** Windows per question (`tallyByQuestion(items)`). */
  counts: QuestionCounts;
  /** Each question's row links here (the `?pregunta=` filter of the hilo). */
  hrefs?: Partial<Record<PdpQuestion, string>>;
  /** The question shown now (aria-current, paper row). */
  current?: PdpQuestion | null;
  /** Add a row for windows without a question when there are any (default true). */
  showNone?: boolean;
  /** Draw one small knot per window beside each count (default true; false for a compact row). */
  units?: boolean;
  /** Names the list for screen readers ("Ventanas por pregunta"). */
  label?: string;
  className?: string;
}

function Row({
  name,
  n,
  href,
  current,
  units,
}: {
  name: string;
  n: number;
  href?: string;
  current: boolean;
  units: boolean;
}) {
  const word = n === 1 ? "ventana" : "ventanas";
  const body: ReactNode = (
    <>
      <span className="flex min-w-0 flex-col gap-2">
        <span className="font-mono text-11 leading-[1.5] tracking-[0.06em] uppercase">{name}</span>
        {units ? (
          n > 0 ? (
            <span aria-hidden="true" className="flex flex-wrap gap-1">
              {Array.from({ length: n }, (_, i) => (
                <Knot key={i} size={10} />
              ))}
            </span>
          ) : (
            <span className="text-14 text-muted">Todavía ninguna</span>
          )
        ) : null}
      </span>
      <span className="text-right font-voice text-30 leading-none font-semibold [font-variant-numeric:lining-nums]">
        {n}
        <span className="sr-only"> {word}</span>
      </span>
    </>
  );
  const cls = cn(
    "grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-t border-line py-3 text-night no-underline",
    current && "bg-(--viz-hover)",
  );
  return (
    <li>
      {href ? (
        <Link
          href={href}
          prefetch={false}
          scroll={false}
          aria-current={current ? "true" : undefined}
          className={cn(cls, "transition-state hover:bg-(--viz-hover)")}
        >
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

/**
 * The four questions of the Programa de Desarrollo Personal Paradise with how many windows
 * spoke of each: the question in mono, one small knot per window, the count in the serif.
 * A count of records, never a score; caption it so (e.g. «De qué han hablado sus once
 * ventanas. No es una calificación.»). Server component.
 */
export function QuestionTally({
  counts,
  hrefs,
  current = null,
  showNone = true,
  units = true,
  label = "Ventanas por pregunta",
  className,
}: QuestionTallyProps) {
  return (
    <ul aria-label={label} className={cn("m-0 flex list-none flex-col p-0", className)}>
      {PDP_QUESTIONS.map((q) => (
        <Row
          key={q}
          name={PDP_LABEL[q]}
          n={counts[q]}
          href={hrefs?.[q]}
          current={current === q}
          units={units}
        />
      ))}
      {showNone && counts.none > 0 ? (
        <Row name="Sin pregunta" n={counts.none} current={false} units={units} />
      ) : null}
    </ul>
  );
}
