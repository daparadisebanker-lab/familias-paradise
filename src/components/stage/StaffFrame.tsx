import type { ReactNode } from "react";

import type { Stage } from "@/lib/domain/enums";

import { cn } from "../ui/cn";
import { StageIcon, type StageIconName } from "./icons/StageIcon";
import { STAGE_WORLDS } from "./identity";
import { StageLogo } from "./StageLogo";
import { StageScope, StageStep } from "./StageScope";

/**
 * The staff side of a stage world (DESIGN_GUIDE §13, «Docentes»): the section a teacher is
 * working in belongs to one stage, and the stage is the calm frame around the work, never its
 * ground. An 8 px band of the stage colour, a header plate in the world's field (jade tint,
 * red tint, night) with the section's name, the stage logo and the week's counts, then the
 * work on the host's own ground, dense and in rows. A teacher with sections in two stages
 * moves between two frames by section; each frame is its own scope and leaves nothing.
 */
export function StaffFrame({
  stage,
  section,
  role,
  counts,
  children,
  className,
}: {
  stage: Stage;
  /** «4.º B», «Sala de 4 años». */
  section: string;
  /** Mono line under the section («Su sección · Sem 12 · 17–21 may»). */
  role: string;
  /** The week's counts as words, from the rows («12 de 18 listos»). */
  counts?: { icon: StageIconName; text: string }[];
  children?: ReactNode;
  className?: string;
}) {
  const world = STAGE_WORLDS[stage];
  return (
    <StageScope stage={stage} variant="personal" className={cn("flex flex-col", className)}>
      <div className="fp-band" aria-hidden="true" />
      <header className="fp-threshold flex flex-col">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 px-6 py-4 lg:px-8">
          <span className="fp-plate flex shrink-0 items-center justify-center rounded-block p-1">
            <StageLogo stage={stage} height={44} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="m-0 font-mono text-11 leading-[1.4] font-medium tracking-[0.08em] uppercase">
              {world.label} · {world.nature}
            </p>
            <h2 className="fp-world-name">{section}</h2>
            <p className="m-0 font-mono text-11 leading-[1.4] tracking-[0.06em] uppercase">
              {role}
            </p>
          </div>
          {counts?.length ? (
            <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0">
              {counts.map((c) => (
                <li key={c.text} className="flex items-center gap-2 text-14 font-medium">
                  <StageIcon name={c.icon} stage={stage} size={20} />
                  {c.text}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="relative h-(--world-step-h)">
          <StageStep />
        </div>
      </header>
      {children ? <div className="flex flex-col">{children}</div> : null}
    </StageScope>
  );
}

/**
 * One working row inside a staff frame: the stage icon of the step, who, what, its state and
 * one action. Rows, never cards (DESIGN_GUIDE §5, staff screens): a divider above, paper on
 * hover and selection.
 */
export function StaffRow({
  stage,
  icon,
  who,
  what,
  state,
  action,
  selected = false,
}: {
  stage: Stage;
  icon: StageIconName;
  who: string;
  what: ReactNode;
  state: string;
  action?: ReactNode;
  selected?: boolean;
}) {
  return (
    <div
      data-selected={selected || undefined}
      className="grid grid-cols-[24px_minmax(0,1fr)] items-start gap-x-4 gap-y-2 border-t border-line px-6 py-4 data-selected:bg-paper lg:grid-cols-[24px_160px_minmax(0,1fr)_auto_auto] lg:items-center lg:px-8"
    >
      <StageIcon name={icon} stage={stage} size={24} />
      <p className="m-0 text-16 font-semibold">{who}</p>
      <div className="col-start-2 m-0 text-14 leading-[1.45] lg:col-start-auto">{what}</div>
      <p className="col-start-2 m-0 font-mono text-11 tracking-[0.08em] text-muted uppercase lg:col-start-auto">
        {state}
      </p>
      {action ? <div className="col-start-2 lg:col-start-auto">{action}</div> : null}
    </div>
  );
}
