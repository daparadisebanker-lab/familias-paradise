import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { countNoun, fillFraction, scaleMax, type Count } from "@/lib/viz";

import { cn } from "../ui/cn";

/** One row of a tally: a `Count` plus an optional note and link. */
export interface TallyItem extends Count {
  /** A mono note under the label ("Ciencia y Tecnología"). */
  note?: string;
  /** Where the row leads. */
  href?: string;
}

/** Props of `Tally`. */
export interface TallyProps {
  /** The rows, in the order to show them (`tallyBy(...)` keeps a fixed order). */
  items: TallyItem[];
  /** The count a full bar stands for; default the largest count. Bars never exceed it. */
  of?: number;
  /** The noun of what is counted, for screen readers: { one: "fila", other: "filas" }. */
  unit: { one: string; other: string };
  /** `stage` (default): bars in the stage colour, for one child's figure. `neutral`: muted, for staff and leadership. */
  tone?: "stage" | "neutral";
  /** Leave out rows whose count is 0 (default false: a zero says something too). */
  hideZero?: boolean;
  /** Names the list for screen readers. */
  label: string;
  className?: string;
}

/**
 * Labelled counts as horizontal bars (the «detrás» rows by kind, learning areas): label
 * and count on one line, the bar under them at full width, so nothing is clipped at
 * 320 px. Counts only. Server component.
 */
export function Tally({
  items,
  of,
  unit,
  tone = "stage",
  hideZero = false,
  label,
  className,
}: TallyProps) {
  const shown = hideZero ? items.filter((i) => i.n > 0) : items;
  const max = of ?? scaleMax(shown.map((i) => i.n));
  return (
    <ul aria-label={label} className={cn("m-0 flex list-none flex-col p-0", className)}>
      {shown.map((it) => {
        const body: ReactNode = (
          <>
            <span className="flex items-baseline justify-between gap-4">
              <span className="flex min-w-0 flex-col">
                <span className="text-14 leading-[1.4] font-medium">{it.label}</span>
                {it.note ? (
                  <span className="font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase">
                    {it.note}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 text-16 font-semibold tabular-nums">
                <span aria-hidden="true">{it.n}</span>
                <span className="sr-only">{countNoun(it.n, unit.one, unit.other)}</span>
              </span>
            </span>
            <span aria-hidden="true" className="block h-2">
              {it.n > 0 ? (
                <span
                  className={cn(
                    "block h-full min-w-[2px] rounded-mark",
                    tone === "stage" ? "border border-stage-deep bg-stage" : "bg-muted",
                  )}
                  style={
                    { width: `${(fillFraction(it.n, max) * 100).toFixed(2)}%` } as CSSProperties
                  }
                />
              ) : null}
            </span>
          </>
        );
        const cls = "flex flex-col gap-2 border-t border-line py-3 text-night no-underline";
        return (
          <li key={it.key}>
            {it.href ? (
              <Link
                href={it.href}
                prefetch={false}
                className={cn(cls, "min-h-[44px] transition-state hover:bg-(--viz-hover)")}
              >
                {body}
              </Link>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
