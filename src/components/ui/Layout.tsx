import type { ElementType, ReactNode } from "react";

import { cn } from "./cn";

type Stage = "early-years" | "global-primary" | "global-secondary";

/**
 * The page at every width (docs/VISUAL_VISION.md §5): ground, the stage of the screen, and
 * side margins of 24 px up to 599 px, 32 px up to 1023 px, then 48 px with the content
 * centred up to 1200 px (`page`), up to 560 px (`column`, the family window) or across the
 * whole width (`full`, staff and leadership tools). Children need no side padding of their
 * own (a `TopBar` inside a Page takes `className="px-0"`). `FamilyScreen` stays as it was for
 * the screens that still use it.
 */
export function Page({
  stage,
  width = "page",
  as: Tag = "div",
  className,
  children,
}: {
  /** data-stage for the whole screen: one stage colour per screen. */
  stage?: Stage;
  /** Content width: `page` (≤ 1200 px, default), `column` (≤ 560 px) or `full`. */
  width?: "page" | "column" | "full";
  /** Root element (default div; a page usually puts its own `<main>` inside). */
  as?: ElementType;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag data-stage={stage} className={cn("min-h-dvh bg-ground text-night", className)}>
      <div
        className={cn(
          "mx-auto box-content flex min-h-dvh flex-col px-6 tablet:px-8 lg:px-12",
          width === "page" && "max-w-(--container-page)",
          width === "column" && "max-w-(--container-column)",
        )}
      >
        {children}
      </div>
    </Tag>
  );
}

/**
 * A figure beside its reading column (VISUAL_VISION §5). Under 600 px: stacked, figure
 * first. From 600 px: side by side when both get 280 px, otherwise still stacked. From
 * 1024 px: two panes in a fixed ratio; the figure pane stays in view (sticky) while the
 * reading column scrolls.
 */
export function Panes({
  figure,
  children,
  side = "start",
  ratio = "figure",
  sticky = true,
  stackReading = "after",
  className,
}: {
  /** The figure pane (a Figure, or a Stack of them). */
  figure: ReactNode;
  /** The reading column. */
  children: ReactNode;
  /** Where the figure sits from 600 px: left (`start`, default) or right (`end`). */
  side?: "start" | "end";
  /** From 1024 px: the wider pane. `figure` (7:5, default), `reading` (5:7) or `even`. */
  ratio?: "figure" | "reading" | "even";
  /** Keep the figure in view from 1024 px (default true). */
  sticky?: boolean;
  /** Under 600 px: the reading column after the figure (default) or before it. */
  stackReading?: "after" | "before";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-1 gap-12 tablet:grid-cols-[repeat(auto-fit,minmax(min(100%,var(--pane-min)),1fr))] tablet:gap-8 lg:gap-12",
        ratio === "even"
          ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
          : (ratio === "figure") === (side === "start")
            ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
            : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]",
        className,
      )}
    >
      <div
        className={cn(
          "min-w-0",
          stackReading === "before" && "order-last tablet:order-none",
          side === "end" && "tablet:order-last",
          sticky && "lg:sticky lg:top-6 lg:self-start",
        )}
      >
        {figure}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const GAP = {
  4: "gap-1",
  8: "gap-2",
  12: "gap-3",
  16: "gap-4",
  24: "gap-6",
  32: "gap-8",
  48: "gap-12",
  64: "gap-16",
  96: "gap-24",
} as const;

const LG_GAP = {
  4: "lg:gap-1",
  8: "lg:gap-2",
  12: "lg:gap-3",
  16: "lg:gap-4",
  24: "lg:gap-6",
  32: "lg:gap-8",
  48: "lg:gap-12",
  64: "lg:gap-16",
  96: "lg:gap-24",
} as const;

/** A value of the spacing scale (DESIGN_GUIDE §2). */
export type Space = keyof typeof GAP;

/**
 * A vertical stack with a gap from the spacing scale: 48 px between sections on a phone,
 * `wide` (e.g. 64) from 1024 px.
 */
export function Stack({
  gap = 48,
  wide,
  as: Tag = "div",
  className,
  children,
}: {
  /** Gap in px, on the scale (4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96). Default 48. */
  gap?: Space;
  /** Gap from 1024 px, if different. */
  wide?: Space;
  /** Element (default div; section, main, ol…). */
  as?: ElementType;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag className={cn("flex min-w-0 flex-col", GAP[gap], wide && LG_GAP[wide], className)}>
      {children}
    </Tag>
  );
}
