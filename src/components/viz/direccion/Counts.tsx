import type { CSSProperties, ReactNode } from "react";

import { cn } from "@/components/ui/cn";

/**
 * Whole numbers for leadership (the owner's request, 11 Dec 2026: «números reales para que
 * entendamos qué queremos decir»). A measure is always a count and the whole it is counted
 * out of, read as one unit («99 de 150»), with a small mark that draws the same two numbers.
 * Never a percentage, never a rank. The marks are decoration for sighted readers: the text
 * beside them is their equivalent. Server components, tokens only.
 */

/**
 * One square per unit of the whole, the counted ones in night (or outlined, `tone="gap"`,
 * for students waiting: the equity mark), the rest in hairline colour. Squares keep their
 * size whatever the whole, so a section of 15 and a section of 19 draw at their real sizes
 * and compare by count, not by rate.
 */
export function UnitMarks({
  n,
  of,
  size = 6,
  tone = "count",
  className,
}: {
  n: number;
  of: number;
  /** Square side in px: 6 (default) in rows and tables, 8 for the one large figure. */
  size?: 6 | 8;
  /** `count`: counted units filled in night. `gap`: outlined, as in the equity figure. */
  tone?: "count" | "gap";
  className?: string;
}) {
  if (of <= 0) return null;
  const counted = Math.min(n, of);
  return (
    <span
      aria-hidden="true"
      className={cn("flex flex-wrap gap-[2px]", className)}
      style={{ "--u": `${size}px` } as CSSProperties}
    >
      {Array.from({ length: of }, (_, i) => (
        <span
          key={i}
          className={cn(
            "block size-(--u) shrink-0 rounded-[1px]",
            i < counted ? (tone === "gap" ? "border border-night" : "bg-night") : "bg-line",
          )}
        />
      ))}
    </span>
  );
}

/**
 * A count on a shared scale: the pale track is the whole (`of`), the night fill the count
 * (`n`), both measured against `scale` (the school's students), so two bars on one screen
 * compare as numbers of people. 8 px high.
 */
export function CountBar({
  n,
  of,
  scale,
  className,
}: {
  n: number;
  of: number;
  /** What the full width stands for (the students of the stages shown). */
  scale: number;
  className?: string;
}) {
  if (of <= 0 || scale <= 0) return null;
  const w = (v: number) => `${((Math.min(v, scale) / scale) * 100).toFixed(2)}%`;
  return (
    <span aria-hidden="true" className={cn("relative block h-2", className)}>
      <span className="absolute inset-y-0 left-0 rounded-mark bg-line" style={{ width: w(of) }} />
      {n > 0 ? (
        <span
          className="absolute inset-y-0 left-0 min-w-[2px] rounded-mark bg-night"
          style={{ width: w(n) }}
        />
      ) : null}
    </span>
  );
}

/** «99 de 150» as one unit: the count strong, «de N» lighter. `—` when there is no whole. */
export function CountOf({
  n,
  of,
  className,
  wholeClassName,
  tabular = true,
  ...rest
}: {
  n: number;
  of: number;
  className?: string;
  /** Tabular figures (default), for columns; off for the one large serif figure. */
  tabular?: boolean;
  /** Classes for «de N» (default: muted). */
  wholeClassName?: string;
  /** The end-to-end tests read a measure's value here (`[data-measure-value]`). */
  "data-measure-value"?: boolean;
}): ReactNode {
  if (of <= 0)
    return (
      <span {...rest} className={className}>
        —
      </span>
    );
  return (
    <span {...rest} className={cn(tabular && "[font-variant-numeric:tabular-nums]", className)}>
      {n}
      <span className={wholeClassName ?? "font-medium text-muted"}> de {of}</span>
    </span>
  );
}
