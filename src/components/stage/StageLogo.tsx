import type { Stage } from "@/lib/domain/enums";

import { cn } from "../ui/cn";
import { STAGE_WORLDS } from "./identity";

/**
 * The stage's official logo (public/brand/etapas/*-logo.svg), shown as the school's file:
 * never redrawn, recoloured or cropped. It always stands on a plate where it reads (paper for
 * Early Years and Global Primary, night for Global Secondary); never on its own stage colour.
 * Decorative by default, because the stage's name is always written next to it.
 */
export function StageLogo({
  stage,
  height,
  decorative = true,
  className,
}: {
  stage: Stage;
  /** Height in px. The logos hold from 40 px (the wording stays readable). */
  height: number;
  decorative?: boolean;
  className?: string;
}) {
  const { logo } = STAGE_WORLDS[stage];
  const width = Math.round((height * logo.width) / logo.height);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the school's static SVG, as it is
    <img
      src={logo.src}
      alt={decorative ? "" : logo.alt}
      width={width}
      height={height}
      decoding="async"
      className={cn("block shrink-0", className)}
      style={{ height, width }}
    />
  );
}
