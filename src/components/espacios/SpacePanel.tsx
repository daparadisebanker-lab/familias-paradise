import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { StageIcon } from "@/components/stage/icons/StageIcon";
import { StageStep } from "@/components/stage/StageScope";
import type { Stage } from "@/lib/domain/enums";

import {
  SPACE_SURFACE,
  type SpacePanelData,
  type SpaceStateKind,
  type SpaceSurface,
} from "@/lib/family/spaces/types";

import { cn } from "../ui/cn";
import { SOFT_INK, SpaceFigure } from "./SpaceFigures";

/**
 * A space on the family's Inicio (docs/DESIGN_GUIDE.md «Espacios y paneles»): a panel with
 * real area, one link from edge to edge. Its anatomy, top to bottom:
 *
 *   name (interface, 20)            state (mark + record)
 *   the lead figure (64 px; 96 px from 1024)
 *   one live sentence about this child (voice, 24; 30 from 1024)
 *   where the sentence comes from and when (record)
 *
 * The surface is paper, night or the child's stage tint (SPACE_SURFACE: a three-step
 * rhythm, so no two panels that touch share one). No shadow, no border, no gradient; 2 px
 * radius. Hover underlines the name; focus is the global 2 px night ring, outside the panel.
 * The stage tint carries night text only (muted is under 4.5:1 on a tint).
 */

const SURFACE: Record<SpaceSurface, string> = {
  paper: "bg-paper text-night",
  stage: "bg-stage-tint text-night",
  night: "bg-night text-on-night",
};

const PRESSED: Record<SpaceSurface, string> = {
  paper: "active:bg-ground",
  stage: "active:bg-stage",
  night: "active:bg-night-soft",
};

export function SpacePanel({
  panel,
  surface = SPACE_SURFACE[panel.key],
  headingLevel = 3,
  className,
}: {
  panel: SpacePanelData;
  surface?: SpaceSurface;
  /** The heading level of the panel's name (3 under a section heading, the default). */
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <Link
      href={panel.href}
      prefetch={false}
      data-space={panel.key}
      data-space-state={panel.state.kind}
      data-surface={surface}
      className={cn(
        "group @container flex min-h-[160px] min-w-0 flex-col gap-4 rounded-panel p-6 no-underline transition-state lg:min-h-[320px] lg:gap-6 lg:p-8",
        SURFACE[surface],
        PRESSED[surface],
        className,
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <Heading className="m-0 font-ui text-20 leading-[1.2] font-semibold tracking-[-0.005em] underline decoration-transparent decoration-1 underline-offset-[6px] transition-state group-hover:decoration-current">
          {panel.name}
        </Heading>
        <SpaceState kind={panel.state.kind} surface={surface}>
          {panel.state.label}
        </SpaceState>
      </div>
      <SpaceFigure figure={panel.figure} surface={surface} />
      <p
        data-space-sentence
        className="m-0 mt-auto font-voice text-24 leading-[1.2] font-medium tracking-[-0.005em] lg:text-30 lg:leading-[1.15]"
      >
        {panel.sentence}
      </p>
      <p
        data-space-source
        className={cn(
          "m-0 font-mono text-11 leading-[1.5] tracking-[0.06em] uppercase",
          SOFT_INK[surface],
        )}
      >
        {panel.source}
      </p>
    </Link>
  );
}

/** The state: a 12 px mark told by shape, then its words in the record voice. */
export function SpaceState({
  kind,
  surface,
  children,
}: {
  kind: SpaceStateKind;
  surface: SpaceSurface;
  children: ReactNode;
}) {
  return (
    <span
      data-state-kind={kind}
      className={cn(
        "inline-flex items-center gap-2 font-mono text-11 leading-[1.5] font-medium tracking-[0.06em] uppercase",
        kind === "sin_registros" && SOFT_INK[surface],
      )}
    >
      <StateShape kind={kind} />
      {children}
    </span>
  );
}

/** Filled (nuevo), outlined (pendiente), dotted (por venir), half (en curso), a rule (al día), a dashed rule (sin registros). */
export function StateShape({ kind }: { kind: SpaceStateKind }) {
  const square = "relative block size-3 shrink-0 overflow-hidden rounded-mark";
  switch (kind) {
    case "nuevo":
      return <span aria-hidden="true" className={cn(square, "bg-current")} />;
    case "pendiente":
      return <span aria-hidden="true" className={cn(square, "border-2 border-current")} />;
    case "por_venir":
      return (
        <span aria-hidden="true" className={cn(square, "border border-dotted border-current")} />
      );
    case "en_curso":
      return (
        <span aria-hidden="true" className={cn(square, "border border-current")}>
          <span className="absolute inset-x-0 bottom-0 block h-1/2 bg-current" />
        </span>
      );
    case "al_dia":
      return <span aria-hidden="true" className="block h-[2px] w-3 shrink-0 bg-current" />;
    case "sin_registros":
      return (
        <span
          aria-hidden="true"
          className="block w-3 shrink-0 border-t border-dashed border-current"
        />
      );
  }
}

/**
 * The panels as a grid: one column on a phone, two from 768 px (each panel keeps a real
 * width), the same two at 1440 within the 1200 px page.
 */
export function SpaceGrid({
  children,
  className,
  label,
}: {
  children: ReactNode;
  className?: string;
  /** Accessible name of the list. */
  label?: string;
}) {
  return (
    <ul
      aria-label={label}
      className={cn("m-0 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2 lg:gap-3", className)}
    >
      {children}
    </ul>
  );
}

/** The panel's skeleton while the spaces load: the same box, surface and rhythm, no words. */
export function SpacePanelSkeleton({ surface }: { surface: SpaceSurface }) {
  return (
    <div
      aria-hidden="true"
      data-skeleton
      className={cn(
        "flex min-h-[160px] flex-col gap-4 rounded-panel p-6 lg:min-h-[320px] lg:gap-6 lg:p-8",
        SURFACE[surface],
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <span className="block h-4 w-1/3 rounded-pill bg-current opacity-15" />
        <span className="block h-3 w-24 rounded-pill bg-current opacity-15" />
      </div>
      <span className="block h-16 w-full border-b border-dashed border-current opacity-30 lg:h-24" />
      <span className="mt-auto flex flex-col gap-2">
        <span className="block h-6 w-full rounded-block bg-current opacity-10" />
        <span className="block h-6 w-2/3 rounded-block bg-current opacity-10" />
      </span>
      <span className="block h-3 w-1/2 rounded-pill bg-current opacity-15" />
    </div>
  );
}

/** The panel's icon size in each world (DESIGN_GUIDE §13 «Icons»). */
const WORLD_ICON_SIZE: Record<Stage, number> = {
  early_years: 48,
  global_primary: 32,
  global_secondary: 24,
};

/**
 * The figure's ink per world surface: which SpaceFigure surface each world panel is. Early
 * Years: paper, or full jade (night ink); Global Primary: the red tint, or the ground;
 * Global Secondary: night.
 */
function worldSurface(stage: Stage, alt: boolean): SpaceSurface {
  if (stage === "global_secondary") return "night";
  if (stage === "early_years") return alt ? "stage" : "paper";
  return alt ? "paper" : "stage";
}

/**
 * A space inside the child's stage world (DESIGN_GUIDE §13): the same data as the host's
 * panel, in the world's own panel (`fp-panel`): the stage's icon in its inflection, the name
 * in the world's voice (serif in Early Years, the interface in Global Primary, the record in
 * Global Secondary), the lead figure, the live sentence and its source, and the visible
 * state. The name is the link and the whole panel its target. `tone="alt"` takes the world's
 * second surface; `step` cuts the stage mark's corner.
 */
export function WorldSpacePanel({
  panel,
  stage,
  tone,
  step = false,
  index = 0,
  className,
}: {
  panel: SpacePanelData;
  stage: Stage;
  tone?: "alt";
  step?: boolean;
  index?: number;
  className?: string;
}) {
  const surface = worldSurface(stage, tone === "alt");
  const size = WORLD_ICON_SIZE[stage];
  const icon =
    stage === "global_primary" ? (
      <span className="fp-tile flex size-12 shrink-0 items-center justify-center rounded-block">
        <StageIcon name={panel.key} stage={stage} size={size} />
      </span>
    ) : (
      <StageIcon name={panel.key} stage={stage} size={size} />
    );
  return (
    <section
      data-space={panel.key}
      data-space-state={panel.state.kind}
      data-tone={tone}
      aria-labelledby={`espacio-${panel.key}`}
      className={cn(
        "fp-panel fp-enter @container flex min-w-0 flex-col gap-4 p-(--world-pad)",
        step && "pb-[calc(var(--world-pad)+var(--world-step-h))]",
        className,
      )}
      style={{ "--i": index } as CSSProperties}
    >
      <div className="flex items-start justify-between gap-4">
        {icon}
        <SpaceState kind={panel.state.kind} surface={surface}>
          {panel.state.label}
        </SpaceState>
      </div>
      <h3 id={`espacio-${panel.key}`} className="fp-panel-title">
        <Link href={panel.href} prefetch={false} className="fp-panel-link no-underline">
          {panel.name}
        </Link>
      </h3>
      <SpaceFigure figure={panel.figure} surface={surface} />
      <p data-space-sentence className="fp-panel-line mt-auto">
        {panel.sentence}
      </p>
      <p
        data-space-source
        className="fp-muted m-0 font-mono text-11 leading-[1.5] tracking-[0.06em] uppercase"
      >
        {panel.source}
      </p>
      {step ? <StageStep /> : null}
    </section>
  );
}

/** A world panel's skeleton: the same surface and size, no words. */
export function WorldSpacePanelSkeleton({ tone, className }: { tone?: "alt"; className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-skeleton
      data-tone={tone}
      className={cn("fp-panel flex flex-col gap-4 p-(--world-pad)", className)}
    >
      <div className="flex items-center justify-between gap-4">
        <span className="block size-8 rounded-block bg-current opacity-15" />
        <span className="block h-3 w-24 rounded-pill bg-current opacity-15" />
      </div>
      <span className="block h-[20px] w-1/3 rounded-pill bg-current opacity-15" />
      <span className="block h-16 w-full border-b border-dashed border-current opacity-30" />
      <span className="mt-auto block h-6 w-2/3 rounded-block bg-current opacity-10" />
    </div>
  );
}
