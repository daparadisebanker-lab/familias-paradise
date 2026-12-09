import type { ElementType, ReactNode } from "react";

import { cn } from "./cn";

/**
 * A 20 px hairline, then a mono label. Opens every section (DESIGN_GUIDE §3). Line height
 * 1.5 as in the reference screens (tokens.css says 1.4; V01 inherits the body's 1.5).
 */
export function Eyebrow({
  children,
  tone = "muted",
  as: Tag = "div",
  className,
}: {
  children: ReactNode;
  /** muted on ground/paper, on-night inside a NightBlock, inherit on stage fields. */
  tone?: "muted" | "on-night" | "inherit";
  as?: ElementType;
  className?: string;
}) {
  return (
    <Tag
      className={cn(
        "flex items-center gap-2 font-mono text-11 leading-[1.5] font-medium tracking-[0.1em] uppercase",
        tone === "muted" && "text-muted",
        tone === "on-night" && "text-on-night-muted",
        className,
      )}
    >
      <span aria-hidden="true" className="block h-px w-[20px] shrink-0 bg-current" />
      {children}
    </Tag>
  );
}

/** Mono record line: dates, sources, captions. */
export function Record({
  children,
  className,
  tone = "muted",
}: {
  children: ReactNode;
  className?: string;
  tone?: "muted" | "on-night" | "inherit";
}) {
  return (
    <div
      className={cn(
        "font-mono text-11 leading-[1.5] tracking-[0.06em] uppercase",
        tone === "muted" && "text-muted",
        tone === "on-night" && "text-on-night-muted",
        className,
      )}
    >
      {children}
    </div>
  );
}
