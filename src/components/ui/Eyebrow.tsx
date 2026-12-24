import type { ElementType, ReactNode } from "react";

import { cn } from "./cn";

/** A quiet label over a title. Opens every section (DESIGN_GUIDE §3). */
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
        "text-14 leading-[1.4] font-semibold",
        tone === "muted" && "text-muted",
        tone === "on-night" && "text-on-night-muted",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

/** Record line: dates, sources, captions. */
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
        "type-record text-12 leading-[1.5]",
        tone === "muted" && "text-muted",
        tone === "on-night" && "text-on-night-muted",
        className,
      )}
    >
      {children}
    </div>
  );
}
