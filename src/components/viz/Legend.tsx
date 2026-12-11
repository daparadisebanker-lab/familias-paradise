import type { ReactNode } from "react";

import { cn } from "../ui/cn";
import { CasaMark, Knot, PresenceMark, ShareSquare, StateMark, type StateMarkKind } from "./marks";

/** Every mark a legend can show. The same mark means the same thing in every figure. */
export type LegendMark =
  | "knot"
  | "open-knot"
  | "casa"
  | "thread"
  | "gap"
  | "feriado"
  | "por-venir"
  | "hoy"
  | "lane"
  | "share"
  | "share-empty"
  | "presence"
  | "absence"
  | "bar"
  | "bar-current"
  | `state-${StateMarkKind}`;

/** One entry: a mark and what it means, in Spanish ("Semana difícil"). */
export interface LegendItem {
  mark: LegendMark;
  label: string;
}

function Line({ kind }: { kind: "thread" | "gap" | "feriado" | "por-venir" | "lane" }) {
  return (
    <svg aria-hidden="true" focusable="false" width="24" height="12" className="block shrink-0">
      {kind === "thread" ? (
        <line x1="0" y1="6" x2="24" y2="6" className="stroke-night" strokeWidth="2" />
      ) : kind === "gap" ? (
        <line x1="0" y1="6" x2="24" y2="6" className="stroke-muted" strokeWidth="1" />
      ) : kind === "lane" ? (
        <line x1="0" y1="6" x2="24" y2="6" className="stroke-line" strokeWidth="1" />
      ) : kind === "por-venir" ? (
        <line
          x1="0"
          y1="6"
          x2="24"
          y2="6"
          className="stroke-muted"
          strokeWidth="1"
          strokeDasharray="2 3"
        />
      ) : (
        <>
          <line x1="0" y1="6" x2="8" y2="6" className="stroke-night" strokeWidth="2" />
          <line x1="16" y1="6" x2="24" y2="6" className="stroke-night" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

function Specimen({ mark }: { mark: LegendMark }): ReactNode {
  switch (mark) {
    case "knot":
      return <Knot />;
    case "open-knot":
      return <Knot variant="dificil" />;
    case "casa":
      return <CasaMark />;
    case "thread":
    case "gap":
    case "feriado":
    case "por-venir":
    case "lane":
      return <Line kind={mark} />;
    case "hoy":
      return <span aria-hidden="true" className="block h-3 w-px shrink-0 bg-night" />;
    case "share":
      return <ShareSquare n={2} of={3} size={12} />;
    case "share-empty":
      return <ShareSquare n={0} of={3} size={12} />;
    case "presence":
      return <PresenceMark present size={10} />;
    case "absence":
      return <PresenceMark present={false} size={10} />;
    case "bar":
      return <span aria-hidden="true" className="block h-3 w-1 shrink-0 bg-muted" />;
    case "bar-current":
      return <span aria-hidden="true" className="block h-3 w-1 shrink-0 bg-night" />;
    default:
      return <StateMark state={mark.slice(6) as StateMarkKind} />;
  }
}

/**
 * The marks and their names, as a list. Put it under the figure it explains (Figure's
 * `legend` prop does that). Mono 11 px labels; each specimen is drawn with the real mark.
 */
export function Legend({
  items,
  label = "Leyenda",
  className,
}: {
  /** The marks to explain, in reading order. Presets: THREAD_LEGEND, TELAR_LEGEND, TELA_LEGEND… */
  items: readonly LegendItem[];
  /** Accessible name of the list. */
  label?: string;
  className?: string;
}) {
  return (
    <ul
      aria-label={label}
      className={cn("m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0", className)}
    >
      {items.map((it) => (
        <li
          key={`${it.mark}-${it.label}`}
          className="flex min-h-[16px] items-center gap-2 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase"
        >
          <span className="flex w-6 shrink-0 items-center justify-center">
            <Specimen mark={it.mark} />
          </span>
          {it.label}
        </li>
      ))}
    </ul>
  );
}
