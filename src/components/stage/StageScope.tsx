import type { ComponentPropsWithoutRef, CSSProperties, ElementType, ReactNode } from "react";

import type { Stage } from "@/lib/domain/enums";

import { cn } from "../ui/cn";
import { STAGE_WORLDS, type WorldVariant } from "./identity";
import "./stage-worlds.css";

/**
 * The scope of a stage world (DESIGN_GUIDE §13; scoped-experience law 1: containment is
 * structural). It renders ONE element and sets the world on that subtree only:
 * `data-stage` (the stage colour variables of design/tokens.css), `data-stage-world` (the
 * world's variables and rules, stage-worlds.css) and `data-world-variant`. It writes nothing
 * to <html>, <body> or :root, adds no class or style anywhere else, locks no scroll and opens
 * no layer, so when it unmounts nothing is left (tests/e2e/stage-worlds.e2e.mjs proves the
 * host's computed styles and pixels are identical before and after).
 *
 * - `familia`: a child's stage world (the family side), immersive, entered through a door.
 * - `puerta`: the door itself, a panel on the host that previews the world (StageDoor).
 * - `personal`: staff. Denser and work-first: the stage is a calm frame around the section a
 *   teacher is working in, and the work keeps the host's ground. A teacher with sections in
 *   two stages changes world by section (one scope per section, never one per page).
 *
 * Server component. `enter` plays the stage's entry motion once on mount (reduced motion:
 * none); give entering children the class `fp-enter` and an index in `--i`.
 */
export function StageScope<T extends ElementType = "div">({
  stage,
  variant = "familia",
  as,
  enter = false,
  className,
  style,
  children,
  ...rest
}: {
  stage: Stage;
  variant?: WorldVariant;
  as?: T;
  enter?: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "children" | "className" | "style">) {
  const world = STAGE_WORLDS[stage];
  const Tag: ElementType = as ?? "div";
  const surface = variant === "personal" ? "light" : world.surface;
  return (
    <Tag
      data-stage={world.attr}
      data-stage-world={world.attr}
      data-world-variant={variant}
      data-surface={surface}
      data-enter={enter ? "" : undefined}
      className={className}
      style={style}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/**
 * A neutral island inside a world: the host's surface, ink and focus ring, unchanged (the
 * top bar and its wordmark, the demo bar, the account link). Nothing of the world reaches it.
 */
export function HostIsland<T extends ElementType = "div">({
  as,
  className,
  children,
  ...rest
}: {
  as?: T;
  className?: string;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "children" | "className">) {
  const Tag: ElementType = as ?? "div";
  return (
    <Tag data-host="" className={className} {...rest}>
      {children}
    </Tag>
  );
}

/** The stage mark's step, cut out of (or, in Global Secondary, traced on) a surface. */
export function StageStep({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("fp-step", className)} />;
}

/** The index of an entering child, for its stagger (`--i`). */
export function enterIndex(i: number): CSSProperties {
  return { "--i": i } as CSSProperties;
}
