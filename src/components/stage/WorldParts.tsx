import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import type { Stage } from "@/lib/domain/enums";

import { BackArrow } from "../ui/Icons";
import { cn } from "../ui/cn";
import { StageIcon, type StageIconName } from "./icons/StageIcon";
import { STAGE_WORLDS } from "./identity";
import { StageLogo } from "./StageLogo";
import { StageStep, enterIndex } from "./StageScope";
import { DoorMorph, LEAVE_WORLD } from "./transitions";

/**
 * The world's threshold: the other side of the child's door (they share a morph name). The
 * stage's field, the child's name in the world's voice, the official logo on its plate, the
 * world's line, and the way back, always visible and labelled («Volver a Inicio»). Render
 * inside a `StageScope variant="familia"`.
 */
export function WorldThreshold({
  stage,
  childId,
  name,
  section,
  backHref,
  backLabel = "Volver a Inicio",
  line,
}: {
  stage: Stage;
  childId: string;
  name: string;
  section: string;
  backHref: string;
  backLabel?: string;
  /** The world's sentence; defaults to the stage's own line. */
  line?: string;
}) {
  const world = STAGE_WORLDS[stage];
  return (
    <DoorMorph childId={childId}>
      <header className="fp-threshold flex flex-col">
        <div className="mx-auto flex w-full max-w-page flex-col gap-6 px-6 pt-4 pb-6 tablet:px-8 lg:px-12 lg:pt-6">
          <Link
            href={backHref}
            transitionTypes={LEAVE_WORLD}
            className="inline-flex min-h-[44px] items-center gap-2 self-start text-[15px] font-medium underline decoration-1 underline-offset-4"
          >
            <BackArrow />
            {backLabel}
          </Link>
          <div className="flex items-start justify-between gap-6">
            <div className="fp-enter flex min-w-0 flex-col gap-3" style={enterIndex(0)}>
              <p className="m-0 font-mono text-12 leading-[1.4] font-medium tracking-[0.08em] uppercase">
                {world.label} · {section}
              </p>
              <h1 className="fp-world-name [overflow-wrap:anywhere]">{name}</h1>
              <p className="m-0 max-w-[40ch] text-16 leading-[1.5]">{line ?? world.line}</p>
            </div>
            <span
              className="fp-plate fp-enter flex shrink-0 items-center justify-center rounded-block p-2 tablet:p-3"
              style={enterIndex(1)}
            >
              <StageLogo stage={stage} height={72} className="tablet:hidden" />
              <StageLogo stage={stage} height={112} className="hidden tablet:block" />
            </span>
          </div>
        </div>
        <div className="relative h-(--world-step-h)">
          <StageStep />
        </div>
      </header>
    </DoorMorph>
  );
}

const PANEL_ICON_SIZE: Record<Stage, number> = {
  early_years: 48,
  global_primary: 32,
  global_secondary: 24,
};

/**
 * A panel inside a world (owner's brief §3): real area, the world's surface, the stage's
 * icon in its inflection, a title, one live sentence and a visible state. With `href`, the
 * title is the link and the whole panel its target. `tone="alt"` takes the world's second
 * surface (full jade in Early Years, ground in Global Primary). `step` cuts the stage mark's
 * corner. This is the surface `SpacePanel` adopts inside a world (phase B).
 */
export function StagePanel({
  stage,
  icon,
  title,
  line,
  state,
  href,
  tone,
  step = false,
  figure,
  index = 0,
  className,
  children,
}: {
  stage: Stage;
  icon: StageIconName;
  title: string;
  line?: ReactNode;
  /** A visible state, in words (mono): «Al día», «Nueva evidencia», «Sin datos todavía». */
  state?: string;
  href?: string;
  tone?: "alt";
  step?: boolean;
  /**
   * The panel's lead figure (owner's brief §3), from real rows. Beside the words when the
   * panel is wide enough (a container query), under them otherwise.
   */
  figure?: ReactNode;
  /** Entry order (the world's stagger). */
  index?: number;
  className?: string;
  children?: ReactNode;
}) {
  const size = PANEL_ICON_SIZE[stage];
  const iconEl =
    stage === "global_primary" ? (
      <span className="fp-tile flex size-12 shrink-0 items-center justify-center rounded-block">
        <StageIcon name={icon} stage={stage} size={size} />
      </span>
    ) : (
      <StageIcon name={icon} stage={stage} size={size} />
    );
  return (
    <section
      data-tone={tone}
      className={cn(
        "fp-panel fp-enter @container flex min-w-0 flex-col gap-4 p-(--world-pad)",
        step && "pb-[calc(var(--world-pad)+var(--world-step-h))]",
        className,
      )}
      style={enterIndex(index) as CSSProperties}
    >
      <div className="flex items-start justify-between gap-4">
        {iconEl}
        {state ? (
          <p className="fp-muted m-0 pt-1 text-right font-mono text-11 leading-[1.4] tracking-[0.08em] uppercase">
            {state}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-4 @xl:flex-row @xl:items-end @xl:justify-between @xl:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <h3 className="fp-panel-title">
            {href ? (
              <Link href={href} prefetch={false} className="fp-panel-link no-underline">
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
          {line ? <div className="fp-panel-line">{line}</div> : null}
        </div>
        {figure ? <div className="shrink-0">{figure}</div> : null}
      </div>
      {children}
      {step ? <StageStep /> : null}
    </section>
  );
}
