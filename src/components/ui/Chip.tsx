import type { ComponentProps } from "react";

import { cn } from "./cn";

/** Filter / pick-a-student toggle: 44 px, 1 px border; selected is filled night. */
export function Chip({
  selected = false,
  className,
  ...props
}: ComponentProps<"button"> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "inline-flex min-h-[44px] items-center rounded-pill border border-night px-4 text-14 font-medium transition-state not-disabled:active:scale-[.98]",
        selected
          ? "bg-night text-on-night active:bg-night-soft"
          : "bg-transparent text-night hover:bg-paper active:bg-paper",
        className,
      )}
      {...props}
    />
  );
}
