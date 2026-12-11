import type { CSSProperties } from "react";

import { fillFraction } from "@/lib/viz";
import type { KnotVariant } from "@/lib/viz";

import { cn } from "../ui/cn";

/**
 * The marks of every figure (docs/VISUAL_VISION.md §2). Each is a plain, decorative shape
 * (aria-hidden): the figure that uses it carries the words. Styles live in globals.css
 * («Figures»); sizes come from tokens (--viz-knot, --s-8, --s-16).
 */

/** The state of this week's window in the telar. Shapes fill as the work goes. */
export type StateMarkKind = "sin_momento" | "capturado" | "borrador" | "por_revisar" | "aprobado";

/** Spanish names of the state marks, as the legend and accessible names say them. */
export const STATE_LABEL: Record<StateMarkKind, string> = {
  sin_momento: "Sin momento",
  capturado: "Momento capturado",
  borrador: "Borrador",
  por_revisar: "Por revisar",
  aprobado: "Aprobada",
};

/** A knot: a delivered window. Filled stage square with a deep edge; open for «semana difícil». */
export function Knot({
  variant = "ventana",
  size,
  dim = false,
  className,
  style,
}: {
  /** `ventana` (filled) or `dificil` (open, outline only, no stage colour). */
  variant?: KnotVariant;
  /** Side in px; default the --viz-knot token (12 px). */
  size?: number;
  /** De-emphasised (another lane is highlighted). */
  dim?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      aria-hidden="true"
      data-variant={variant}
      data-dim={dim || undefined}
      className={cn("fp-knot", className)}
      style={size ? ({ "--knot": `${size}px`, ...style } as CSSProperties) : style}
    />
  );
}

/** Casa: a family reply. A small night house (8 px; `size` to change it). */
export function CasaMark({
  size,
  className,
  style,
}: {
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 10 10"
      className={cn("fp-casa", className)}
      style={size ? ({ "--casa": `${size}px`, ...style } as CSSProperties) : style}
    >
      <path d="M5 0.5 10 4.5V10H0V4.5Z" />
    </svg>
  );
}

/** This week's state in the telar: empty → half → full night; review is a red-deep box. */
export function StateMark({ state, className }: { state: StateMarkKind; className?: string }) {
  return <span aria-hidden="true" data-state={state} className={cn("fp-state", className)} />;
}

/**
 * A square that fills from the bottom by count, `n` of `of` (the tela). Neutral, never the
 * stage colour. `of` 0 or missing draws a dashed empty square (no classes, no data).
 */
export function ShareSquare({
  n,
  of,
  size,
  className,
}: {
  n: number;
  of: number;
  /** Side in px; default 16. */
  size?: number;
  className?: string;
}) {
  const style = {
    "--fill": fillFraction(n, of).toFixed(3),
    ...(size ? { "--share": `${size}px` } : {}),
  } as CSSProperties;
  return (
    <span
      aria-hidden="true"
      data-none={of > 0 ? undefined : true}
      className={cn("fp-share", className)}
      style={style}
    />
  );
}

/** Presence: a small knot when a question was touched, an empty outline when not yet. */
export function PresenceMark({ present, size = 8 }: { present: boolean; size?: number }) {
  return present ? (
    <Knot size={size} />
  ) : (
    <span
      aria-hidden="true"
      className="fp-absent"
      style={{ "--knot": `${size}px` } as CSSProperties}
    />
  );
}
