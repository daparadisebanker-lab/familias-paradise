import type { ReactNode } from "react";

import { cn } from "@/components/ui";

export type LogoTone = "night" | "paper";

/**
 * The school's logo on a plain panel (SW-01, the owner's choice): white on night for families
 * and students, night on white for the school's team. No photo, no pattern: the inversion is
 * the whole difference. The logo is the official file, unchanged.
 */
export function LogoPanel({
  tone,
  className,
  decorative = false,
  children,
}: {
  tone: LogoTone;
  className?: string;
  /** When the logo is already named on the page. */
  decorative?: boolean;
  /** What stands at the panel's foot. */
  children?: ReactNode;
}) {
  return (
    <div
      data-logo-panel={tone}
      className={cn(
        "flex w-full flex-col rounded-panel p-6 lg:p-8",
        tone === "night"
          ? "bg-night text-on-night shadow-(--shadow-raised)"
          : "surface-paper text-night",
        className,
      )}
    >
      <div className="flex flex-1 items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- a static SVG, no optimiser needed */}
        <img
          src={
            tone === "night"
              ? "/brand/paradise-imagotipo-blanco.svg"
              : "/brand/paradise-imagotipo.svg"
          }
          alt={decorative ? "" : "Paradise International College"}
          width={248}
          height={100}
          className="block h-auto w-[176px] lg:w-[248px]"
        />
      </div>
      {children}
    </div>
  );
}
