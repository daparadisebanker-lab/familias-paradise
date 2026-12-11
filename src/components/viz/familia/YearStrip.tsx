import type { CSSProperties, ReactNode } from "react";

import type { AxisWeek, ThreadKnot } from "@/lib/viz";

import { Record } from "../../ui/Eyebrow";
import { cn } from "../../ui/cn";
import { YearThread } from "../YearThread";

/**
 * The year at a glance for the family screens (VISUAL_VISION §6): the mini hilo as one link
 * to the year thread, an optional mark under the week being read ("where this week sits in
 * the year") and a mono line that says it in words. Server component; the strip itself is
 * the foundation's `YearThread size="mini"`.
 */
export function YearStrip({
  weeks,
  knots,
  today,
  href,
  label,
  mark,
  caption,
  animate = true,
  className,
}: {
  /** The school year's axis (`weekAxis(weeks, today)`). */
  weeks: AxisWeek[];
  knots: ThreadKnot[];
  today: number | null;
  /** The year thread of this child ("/hilo/…"): the whole strip links there. */
  href: string;
  /** The link's accessible name ("Ver el hilo de Valentina"). */
  label: string;
  /** A week to point at under the strip, with its words ("Este Momento"). */
  mark?: { week: number; label: string } | null;
  /** A mono line under the strip (what it shows, in words). */
  caption?: ReactNode;
  /** Draw the thread once on load (default true). The window page keeps its one animation. */
  animate?: boolean;
  className?: string;
}) {
  const at = mark ? weeks.findIndex((w) => w.number === mark.week) : -1;
  const frac = at >= 0 ? (at + 0.5) / Math.max(1, weeks.length) : null;
  return (
    <div
      // The mini strip sizes its knots from the width of the strip (100cqw / weeks); the
      // foundation sets that on the thread itself, where cqw resolves against an outer
      // container. This wrapper is the container, so the knots shrink with a narrow strip.
      className={cn(
        "@container flex min-w-0 flex-col gap-2",
        "[&_.fp-thread]:[--casa:clamp(4px,calc(100cqw/var(--strip-cols)_-_3px),6px)] [&_.fp-thread]:[--knot:clamp(5px,calc(100cqw/var(--strip-cols)_-_2px),8px)]",
        className,
      )}
      style={{ "--strip-cols": Math.max(1, weeks.length) } as CSSProperties}
    >
      <YearThread
        weeks={weeks}
        knots={knots}
        today={today}
        size="mini"
        href={href}
        label={label}
        animate={animate}
      />
      {frac !== null && mark ? (
        // The mini strip pads its plot by half a knot (4 px) on each side: so does this row,
        // so the tick sits under the knot's column.
        <div aria-hidden="true" className="relative mx-1 h-6">
          <span
            className="absolute top-0 block h-2 w-px -translate-x-1/2 bg-night"
            style={{ left: `${(frac * 100).toFixed(3)}%` } as CSSProperties}
          />
          <span
            className={cn(
              "absolute top-3 font-mono text-11 leading-none font-medium tracking-[0.06em] whitespace-nowrap text-night uppercase",
              frac < 0.2 ? "-translate-x-1" : frac > 0.8 ? "-translate-x-full" : "-translate-x-1/2",
            )}
            style={
              {
                left:
                  frac > 0.8
                    ? `calc(${(frac * 100).toFixed(3)}% + 4px)`
                    : `${(frac * 100).toFixed(3)}%`,
              } as CSSProperties
            }
          >
            {mark.label}
          </span>
        </div>
      ) : null}
      {/* The strip's link already says this to screen readers (YearThread's summary). */}
      {caption ? (
        <div aria-hidden="true">
          <Record>{caption}</Record>
        </div>
      ) : null}
    </div>
  );
}
