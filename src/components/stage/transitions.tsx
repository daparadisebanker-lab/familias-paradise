import { ViewTransition, type ReactNode } from "react";

/**
 * The door between the host and a stage world (scoped-experience law 3: a door, not a switch).
 * Links into a world carry the transition type `etapa-entrar`; links back carry `etapa-salir`.
 * The door panel and the world's threshold share a name, so the panel morphs into the
 * threshold; the rest of the world slides in from the side the step faces and slides back
 * out the same way. Without browser support, or with reduced motion, the page simply changes.
 * Browser Back does not animate (React skips view transitions on popstate), by design.
 */

export const ENTER_WORLD = ["etapa-entrar"];
export const LEAVE_WORLD = ["etapa-salir"];

/** The shared name of a child's door and that child's world threshold. */
export function doorName(childId: string): string {
  return `fp-puerta-${childId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

const DIRECTION = {
  "etapa-entrar": "fp-etapa-entrar",
  "etapa-salir": "fp-etapa-salir",
  default: "none",
} as const;

/** Wrap a page's content (host or world) so it takes part in the door's motion. */
export function DoorPage({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={DIRECTION} exit={DIRECTION} default="none">
      {children}
    </ViewTransition>
  );
}

/** The element that morphs: a door on the host, the threshold in the world. One DOM child. */
export function DoorMorph({ childId, children }: { childId: string; children: ReactNode }) {
  return (
    <ViewTransition name={doorName(childId)} share="fp-door" default="none">
      {children}
    </ViewTransition>
  );
}
