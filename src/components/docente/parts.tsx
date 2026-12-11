import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { StageIcon, type StageIconName } from "@/components/stage/icons/StageIcon";
import { Eyebrow, cn } from "@/components/ui";
import type { Stage } from "@/lib/domain/enums";
import type { WorkStateKind } from "@/lib/review/week-plan";
import { ArrowCircle, InitialsCluster, Meter } from "@/components/vivo/parts";

import "./docente-worlds.css";

/**
 * The pieces every teacher screen shares (DESIGN_GUIDE «Portal docente»). Server components.
 *
 * - `StaffPageHead`: the screen's own head, on the host: the job's icon (neutral), an
 *   eyebrow, one h1, one line, and where the family meets this job (`MeetLine`).
 * - `MeetLine`: «La familia lo ve en Bienestar», with the icon the family sees for that space.
 * - `WorkState`: a state told by shape and words, the family panels' vocabulary.
 */

/** Filled, outlined (2 px: owed by you), dotted (to come), half (in progress), a rule (up to date), a dashed rule (nothing yet). */
export function WorkState({
  kind,
  children,
  className,
}: {
  kind: WorkStateKind;
  children: ReactNode;
  className?: string;
}) {
  const square = "relative block size-3 shrink-0 overflow-hidden rounded-mark";
  const mark =
    kind === "pendiente" ? (
      <span aria-hidden="true" className={cn(square, "border-2 border-current")} />
    ) : kind === "por_venir" ? (
      <span aria-hidden="true" className={cn(square, "border border-dotted border-current")} />
    ) : kind === "en_curso" ? (
      <span aria-hidden="true" className={cn(square, "border border-current")}>
        <span className="absolute inset-x-0 bottom-0 block h-1/2 bg-current" />
      </span>
    ) : kind === "al_dia" ? (
      <span aria-hidden="true" className="block h-[2px] w-3 shrink-0 bg-current" />
    ) : (
      <span
        aria-hidden="true"
        className="block w-3 shrink-0 border-t border-dashed border-current"
      />
    );
  return (
    <span
      data-work-state={kind}
      className={cn(
        "inline-flex items-center gap-2 font-mono text-11 leading-[1.5] font-medium tracking-[0.06em] uppercase",
        className,
      )}
    >
      {mark}
      {children}
    </span>
  );
}

/**
 * Where the family meets this job: the family space's icon (in the section's stage, as the
 * family sees it; neutral on the host) and one plain line. Never the family's own content.
 */
export function MeetLine({
  icon,
  stage,
  children,
  className,
}: {
  icon: StageIconName;
  stage: Stage | "host";
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      data-meet={icon}
      className={cn("m-0 flex items-center gap-2 text-14 leading-[1.4]", className)}
    >
      <StageIcon name={icon} stage={stage} size={20} />
      <span>{children}</span>
    </p>
  );
}

/**
 * The head of a teacher screen, on the host: the job's icon in the neutral inflection, an
 * eyebrow, the one h1, a line, the meeting point. Children go under it (a section switch).
 */
export function StaffPageHead({
  icon,
  eyebrow,
  title,
  lead,
  meet,
  children,
  className,
  titleClassName,
  liveKinds,
}: {
  icon: StageIconName;
  eyebrow: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  meet?: { icon: StageIconName; words: ReactNode; stage?: Stage | "host" };
  children?: ReactNode;
  className?: string;
  titleClassName?: string;
  /** The change kinds the live demo highlights here (`data-live-kinds`, v2 §6). */
  liveKinds?: string;
}) {
  return (
    <header
      data-staff-head
      data-live-kinds={liveKinds}
      className={cn("flex max-w-[880px] min-w-0 flex-col gap-4", className)}
    >
      <div className="flex items-center gap-3">
        <StageIcon name={icon} stage="host" size={24} />
        <Eyebrow>{eyebrow}</Eyebrow>
      </div>
      <h1
        className={cn(
          "m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere] lg:text-48",
          titleClassName,
        )}
      >
        {title}
      </h1>
      {lead ? <div className="m-0 max-w-[60ch] text-muted">{lead}</div> : null}
      {meet ? (
        <MeetLine icon={meet.icon} stage={meet.stage ?? "host"} className="text-night">
          {meet.words}
        </MeetLine>
      ) : null}
      {children}
    </header>
  );
}

/**
 * A job of the week as a work card inside a section's world (`StaffFrame`; DESIGN_GUIDE §15,
 * component 11): the stage icon and the arrow of a card that opens, the title, one live line,
 * the week's count as a meter when there is one («15 de 18 con momento»), the state as a
 * pill with the initials of who is still missing, and where the family meets it.
 */
export function JobPanel({
  stage,
  icon,
  title,
  line,
  state,
  href,
  meet,
  lead = false,
  index = 0,
  headingLevel = 3,
  dataKey,
  liveKinds,
  progress,
  people,
}: {
  stage: Stage;
  icon: StageIconName;
  title: string;
  line: ReactNode;
  state: { kind: WorkStateKind; words: string };
  href: string;
  meet?: { icon: StageIconName; words: string };
  lead?: boolean;
  index?: number;
  headingLevel?: 2 | 3;
  dataKey?: string;
  /** The change kinds the live demo marks on this panel (`data-live-kinds`, v2 §6). */
  liveKinds?: string;
  /** The week's whole count for this job (work done, never a child's level). */
  progress?: { done: number; of: number; label: string } | null;
  /** Short names the line already says (who is missing): drawn as initials. */
  people?: readonly string[];
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const size = stage === "early_years" ? (lead ? 48 : 32) : stage === "global_primary" ? 24 : 24;
  return (
    <li
      className="fp-job"
      data-lead={lead ? "" : undefined}
      data-job={dataKey}
      data-live-kinds={liveKinds}
      style={{ "--i": index } as CSSProperties}
    >
      <div className="flex items-start justify-between gap-4">
        <span className="fp-job-icon">
          <StageIcon name={icon} stage={stage} size={size} />
        </span>
        <ArrowCircle />
      </div>
      <H className="fp-job-title">
        <Link href={href} prefetch={false} className="fp-job-link no-underline">
          {title}
        </Link>
      </H>
      <p className="fp-job-line">{line}</p>
      {progress && progress.of > 0 ? (
        <Meter done={progress.done} of={progress.of} label={progress.label} />
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <WorkState kind={state.kind} className="fp-job-state">
          {state.words}
        </WorkState>
        {people?.length ? <InitialsCluster names={people} /> : null}
      </div>
      {meet ? (
        <MeetLine icon={meet.icon} stage={stage} className="fp-job-meet fp-job-muted">
          {meet.words}
        </MeetLine>
      ) : null}
    </li>
  );
}

/** The close of a section's frame: a 2 px band of the stage under the work. */
export function FrameFoot() {
  return <span aria-hidden="true" className="fp-frame-foot" />;
}
