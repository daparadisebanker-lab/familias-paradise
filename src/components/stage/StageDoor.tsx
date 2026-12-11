import Link from "next/link";
import type { ReactNode } from "react";

import type { Stage } from "@/lib/domain/enums";

import { cn } from "../ui/cn";
import { DoorFigure, type DoorFigureData } from "./DoorFigure";
import { StageIcon, type StageIconName } from "./icons/StageIcon";
import { STAGE_WORLDS } from "./identity";
import { StageLogo } from "./StageLogo";
import { StageScope, StageStep } from "./StageScope";
import { DoorMorph, ENTER_WORLD } from "./transitions";

export type { DoorFigureData } from "./DoorFigure";

/** The state of this week's Momento, as the door says it. */
export interface DoorMomento {
  /**
   * `nuevo`: this week's Momento arrived and is not opened yet · `visto`: arrived and opened ·
   * `en_camino`: it arrives later this week · `sin_momento`: no Momento this week (holiday,
   * absence, none): the text says why.
   */
  state: "nuevo" | "visto" | "en_camino" | "sin_momento";
  /** One short line («Llegó el vie 21 may · todavía no lo abren»). */
  text: string;
  /**
   * The Momento itself, one tap from the door (a second target above the door's own: the
   * name enters the world, this opens the Momento). With `href`, `action` is the visible
   * label («Ver el Momento») and `actionFor` the child's name, added for screen readers.
   */
  href?: string;
  action?: string;
  actionFor?: string;
}

/** One live line about the child, from a real row, with its source and date (mono). */
export interface DoorLine {
  text: string;
  /** «Asistencia · Jue 20 may» */
  source: string;
}

export interface StageDoorProps {
  stage: Stage;
  /** The student's id: the door's morph name and the world's address. */
  childId: string;
  href: string;
  name: string;
  /** «4.º B», «Sala de 4 años». */
  section: string;
  line: DoorLine | null;
  momento: DoorMomento;
  /** The door's lead figure, from real rows (DoorFigure). Each stage has its natural one. */
  figure?: DoorFigureData | null;
  /** Heading level of the name (2 on Inicio). */
  level?: 2 | 3;
  /**
   * Morph into the world's threshold (default). A page may show a child's door only once
   * with the morph: view-transition names must be unique on a page.
   */
  morph?: boolean;
  className?: string;
}

const MOMENTO_ICON: Record<DoorMomento["state"], StageIconName | null> = {
  nuevo: "momento",
  visto: "momento",
  en_camino: "calendario",
  sin_momento: null,
};

/**
 * A door into a child's stage world (DESIGN_GUIDE §13, «Puertas»). A real panel with area,
 * shaped like the stage mark: its lower-right step is missing and the host shows through, and
 * the step is where the handle is («Entrar»). It carries the child's name (the link; the whole
 * door is its target), the stage's official logo on its plate, the world's nature, one live
 * line from real rows, a lead figure and this week's Momento. Each stage builds the door in
 * its own way:
 *
 * - Early Years: one full jade field, generous, the week as five pebbles.
 * - Global Primary: built from modules on an 8 px gutter: the stage mark made of tiles, the
 *   year's Momentos as red-tile modules.
 * - Global Secondary: a ruled night sheet, the record in columns, the Paradise Ascend path as
 *   a fine line; the step is traced, not cut.
 *
 * Entering morphs the door into the world's threshold (transitions.tsx).
 */
export function StageDoor(props: StageDoorProps) {
  const { stage, childId, morph = true, className } = props;
  const headingId = `puerta-${childId}`;
  const body =
    stage === "early_years" ? (
      <EarlyYearsDoor {...props} headingId={headingId} />
    ) : stage === "global_primary" ? (
      <PrimaryDoor {...props} headingId={headingId} />
    ) : (
      <SecondaryDoor {...props} headingId={headingId} />
    );
  const door = (
    <StageScope
      as="article"
      stage={stage}
      variant="puerta"
      aria-labelledby={headingId}
      // The live demo (v2 §6) marks the door when this child's attendance, evidence or
      // Momento changes: the door says all three.
      data-live-kinds="asistencia evidencia resultado ascend ventana_entregada ventana_retirada"
      data-live-student={childId}
      className={cn("@container flex min-w-0 flex-col", className)}
    >
      {body}
    </StageScope>
  );
  return morph ? <DoorMorph childId={childId}>{door}</DoorMorph> : door;
}

type BodyProps = StageDoorProps & { headingId: string };

/** The child's name: the door's link. */
function DoorName({
  id,
  name,
  href,
  level = 2,
  className,
}: {
  id: string;
  name: string;
  href: string;
  level?: 2 | 3;
  className?: string;
}) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <H id={id} className={cn("fp-world-name [overflow-wrap:anywhere]", className)}>
      <Link href={href} transitionTypes={ENTER_WORLD} className="fp-door-link no-underline">
        <span className="sr-only">Entrar a los espacios de </span>
        {name}
      </Link>
    </H>
  );
}

function StageLine({ stage, section }: { stage: Stage; section: string }) {
  const world = STAGE_WORLDS[stage];
  return (
    <div className="flex min-w-0 flex-col gap-1 pt-1">
      <p className="m-0 font-mono text-12 leading-[1.4] font-medium tracking-[0.08em] uppercase">
        {world.label} · {section}
      </p>
      <p className="fp-muted m-0 font-mono text-11 leading-[1.4] tracking-[0.08em] uppercase">
        {world.nature}
      </p>
    </div>
  );
}

function LiveLine({ line, className }: { line: DoorLine | null; className?: string }) {
  if (!line) return null;
  return (
    <div className={cn("flex max-w-[46ch] flex-col gap-1", className)}>
      <p className="fp-door-line m-0">{line.text}</p>
      <p className="fp-muted m-0 font-mono text-11 leading-[1.4] tracking-[0.06em] uppercase">
        {line.source}
      </p>
    </div>
  );
}

function MomentoLine({ stage, momento }: { stage: Stage; momento: DoorMomento }) {
  const icon = MOMENTO_ICON[momento.state];
  return (
    <div className="flex min-w-0 flex-col gap-1" data-door-momento={momento.state}>
      <p className="m-0 flex min-w-0 items-start gap-2 text-14 leading-[1.35]">
        {icon ? <StageIcon name={icon} stage={stage} size={20} className="mt-[-1px]" /> : null}
        <span className={momento.state === "nuevo" ? "font-semibold" : undefined}>
          {momento.text}
        </span>
      </p>
      {momento.href && momento.action ? (
        <Link
          href={momento.href}
          prefetch={false}
          className="fp-door-action relative z-[1] inline-flex min-h-[44px] items-center self-start pl-[28px] text-14 font-semibold underline decoration-1 underline-offset-4"
        >
          {momento.action}
          {momento.actionFor ? <span className="sr-only"> de {momento.actionFor}</span> : null}
        </Link>
      ) : null}
    </div>
  );
}

/** The handle, in the step: the host shows through, so it is host ink. */
function Handle({ children = "Entrar" }: { children?: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="fp-handle flex items-center justify-end gap-2 text-14 font-semibold"
    >
      {children}
      <svg
        viewBox="0 0 16 16"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="square"
        className="fp-handle-arrow shrink-0"
      >
        <path d="M2 8H13M8.5 3.5 13 8l-4.5 4.5" />
      </svg>
    </span>
  );
}

/**
 * The step row: content on the left, the cut-out step with the handle on the right. In a
 * narrow door (a phone, or one of two doors on a tablet) the step is too narrow to share its
 * row, so the content takes the whole row and the step sits under it. The content is
 * rendered once (a container query moves it), never duplicated.
 */
function StepRow({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_var(--world-step-w)] items-end">
      <div className="col-span-2 min-w-0 @lg:col-span-1">{children}</div>
      <div className="relative col-start-2 flex h-(--world-step-h) items-center justify-end pr-4 @lg:row-start-1">
        <StageStep className="h-full w-full" />
        <span className="relative">
          <Handle />
        </span>
      </div>
    </div>
  );
}

/* ── Early Years: one full field, generous; the week as pebbles ─────────────────────── */
function EarlyYearsDoor(p: BodyProps) {
  return (
    <div className="fp-door-field flex flex-1 flex-col">
      <div className="flex items-start justify-between gap-4 p-6 pb-0 lg:p-8 lg:pb-0">
        <StageLine stage={p.stage} section={p.section} />
        <span className="fp-plate flex shrink-0 items-center justify-center rounded-block p-2">
          <StageLogo stage={p.stage} height={64} />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-6 px-6 pt-2 lg:px-8">
        <DoorName id={p.headingId} name={p.name} href={p.href} level={p.level} />
        <div className="flex flex-col gap-6 @lg:flex-row @lg:items-end @lg:justify-between">
          <LiveLine line={p.line} />
          {p.figure ? <DoorFigure stage={p.stage} figure={p.figure} /> : null}
        </div>
      </div>
      <StepRow>
        <div className="px-6 pt-6 pb-4 lg:px-8 @lg:pb-6">
          <MomentoLine stage={p.stage} momento={p.momento} />
        </div>
      </StepRow>
    </div>
  );
}

/* ── Global Primary: the stage mark built from tiles ────────────────────────────────── */
function PrimaryDoor(p: BodyProps) {
  return (
    <div className="grid flex-1 grid-cols-2 gap-2">
      <div className="fp-door-tile col-span-2 flex flex-col gap-4 p-6 lg:p-8">
        <div className="flex items-start justify-between gap-4">
          <StageLine stage={p.stage} section={p.section} />
          <span className="fp-plate flex shrink-0 items-center justify-center rounded-block p-2">
            <StageLogo stage={p.stage} height={56} />
          </span>
        </div>
        <DoorName id={p.headingId} name={p.name} href={p.href} level={p.level} />
        <LiveLine line={p.line} />
        <MomentoLine stage={p.stage} momento={p.momento} />
      </div>
      <div
        className="fp-door-tile flex min-h-[96px] flex-col justify-between gap-3 p-4"
        data-tile="red"
      >
        {p.figure ? <DoorFigure stage={p.stage} figure={p.figure} /> : null}
      </div>
      {/* The missing module: the stage mark's step. The host shows through. */}
      <div className="flex items-end justify-end p-4">
        <Handle />
      </div>
    </div>
  );
}

/* ── Global Secondary: a ruled night sheet; the step is traced ──────────────────────── */
function SecondaryDoor(p: BodyProps) {
  return (
    <div className="fp-door-field flex flex-1 flex-col">
      <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 lg:px-8">
        <StageLine stage={p.stage} section={p.section} />
        <span className="fp-plate flex shrink-0 items-center justify-center rounded-block">
          <StageLogo stage={p.stage} height={52} />
        </span>
      </div>
      <hr className="fp-rule mx-6 lg:mx-8" />
      <div className="grid flex-1 grid-cols-1 gap-6 px-6 pt-6 lg:px-8 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <DoorName id={p.headingId} name={p.name} href={p.href} level={p.level} />
          <LiveLine line={p.line} />
        </div>
        {p.figure ? (
          <div className="flex min-w-0 flex-col justify-end">
            <DoorFigure stage={p.stage} figure={p.figure} />
          </div>
        ) : null}
      </div>
      <StepRow>
        <div className="px-6 pt-6 pb-4 lg:px-8 @lg:pb-6">
          <MomentoLine stage={p.stage} momento={p.momento} />
        </div>
      </StepRow>
    </div>
  );
}

/**
 * The family menu as doors: one per child, in the children's order. Phone: full-width
 * blocks. From 768 px: a 2-column grid; an odd last door takes the whole row, so three
 * children read as two doors and a wide third (owner's brief §3).
 */
export function StageDoors({
  doors,
  morph = true,
  className,
}: {
  doors: StageDoorProps[];
  /** See StageDoor `morph`. */
  morph?: boolean;
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "m-0 grid list-none grid-cols-1 gap-4 p-0 md:gap-6",
        doors.length > 1 && "md:grid-cols-2",
        className,
      )}
    >
      {doors.map((d, i) => (
        <li
          key={d.childId}
          className={cn(
            "flex min-w-0",
            doors.length > 1 && doors.length % 2 === 1 && i === doors.length - 1 && "md:col-span-2",
          )}
        >
          <StageDoor {...d} morph={morph} className="w-full" />
        </li>
      ))}
    </ul>
  );
}
