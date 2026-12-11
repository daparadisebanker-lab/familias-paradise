import type { PdpQuestion } from "@/lib/domain/enums";

import type { ThreadKnot } from "./types";

/** The fields of a delivered window the thread needs. `ThreadItem` (family queries) fits. */
export interface WindowLike {
  id: string;
  week: { number: number };
  pdp: PdpQuestion | null;
  moment: string;
  /** Stage variant of the window; "dificil" draws an open knot. */
  variant: string;
}

/**
 * Knots from delivered windows: lane from the question, open knot for «semana difícil», the
 * moment as the label, a casa mark for the windows in `replied`, and a link from `href(id)`.
 */
export function threadKnots(
  windows: readonly WindowLike[],
  options: { href?: (id: string) => string; replied?: Iterable<string> } = {},
): ThreadKnot[] {
  const replied = new Set(options.replied ?? []);
  return windows.map((w) => ({
    week: w.week.number,
    lane: w.pdp,
    variant: w.variant === "dificil" ? "dificil" : "ventana",
    label: w.moment,
    reply: replied.has(w.id),
    ...(options.href ? { href: options.href(w.id) } : {}),
  }));
}
