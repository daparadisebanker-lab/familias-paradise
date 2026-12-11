import Link from "next/link";
import type { ReactNode } from "react";

import {
  DoorPage,
  StageIcon,
  StageLogo,
  StageScope,
  StageStep,
  STAGE_WORLDS,
  WorldThreshold,
  type StageIconName,
} from "@/components/stage";
import type { Stage } from "@/lib/domain/enums";
import { spaceName, type SpaceKey } from "@/lib/family/spaces/types";
import { formatSection } from "@/lib/format";

import { Record as RecordLine } from "../ui/Eyebrow";
import { BackArrow } from "../ui/Icons";
import { TopBar } from "../ui/Frame";
import { cn } from "../ui/cn";
import { SpacesNav } from "./SpaceNav";

/**
 * A child's stage world in the family area (DESIGN_GUIDE §13): the frame every per-child
 * page lives in. The host bar (wordmark, account) stays outside the world; under it, one
 * `StageScope variant="familia"` holds everything about this child. The world's own pages:
 *
 *   /espacios/[id]       the world itself: the threshold (the door's other side), this
 *                        week's Momento, the eight spaces as the stage's panels, the year.
 *   /bienestar/[id] …    a space: a band of the world's field (the way back to the world,
 *                        the space's icon and name), the page's own intro in the field
 *                        (WorldIntro), its body on a reading sheet (WorldSheet), and the
 *                        spaces as the world's tiles at the foot.
 *
 * Rendered by each route's layout, above the loading boundary, so a loading skeleton
 * already stands inside the world (no flash of the host's cream before a night world).
 */
export interface WorldChild {
  id: string;
  firstName: string;
  stage: Stage;
  sectionName: string;
  schoolYear: number;
}

/** The icon of each place in a world: the space keys are icon names. */
export type WorldPlace = SpaceKey | "hilo";

export function ChildWorldShell({
  child,
  place,
  enter = false,
  children,
}: {
  child: WorldChild;
  /** The space this route is (null: the world itself). */
  place: WorldPlace | null;
  /** Play the stage's entry motion (the world itself, entered through a door). */
  enter?: boolean;
  children: ReactNode;
}) {
  return (
    <DoorPage>
      <div className="flex min-h-dvh flex-col bg-ground text-night" data-child-world={child.id}>
        <div
          className="mx-auto w-full max-w-(--container-page) px-6 tablet:px-8 lg:px-12"
          data-host-bar
          data-print="hide"
        >
          <TopBar
            home="/"
            right={`${child.schoolYear} · ${formatSection(child.sectionName)}`}
            className="px-0"
          />
        </div>
        <StageScope
          stage={child.stage}
          variant="familia"
          enter={enter}
          data-world-root
          data-world-place={place ?? "mundo"}
          className="flex flex-1 flex-col"
        >
          {place === null ? (
            <WorldThreshold
              stage={child.stage}
              childId={child.id}
              name={child.firstName}
              section={formatSection(child.sectionName)}
              backHref="/"
            />
          ) : (
            <WorldBand child={child} place={place} />
          )}
          {children}
          <div
            className="mx-auto w-full max-w-(--container-page) px-6 pb-16 tablet:px-8 lg:px-12 lg:pb-24"
            data-print="hide"
          >
            {/* The world itself shows the spaces as its panels: no second list there. */}
            {place === null ? null : (
              <SpacesNav child={child} current={place} world className="mt-12 lg:mt-16" />
            )}
          </div>
        </StageScope>
      </div>
    </DoorPage>
  );
}

/** The world's band above a space: the way back to the world, and where you are. */
function WorldBand({ child, place }: { child: WorldChild; place: WorldPlace }) {
  const world = STAGE_WORLDS[child.stage];
  const name = place === "hilo" ? "El hilo" : spaceName(place, child.stage);
  return (
    <div className="fp-threshold" data-world-band data-print="hide">
      <div className="mx-auto flex w-full max-w-(--container-page) items-start justify-between gap-4 px-6 pt-4 tablet:px-8 lg:px-12 lg:pt-6">
        <div className="flex min-w-0 flex-col gap-2">
          <Link
            href={`/espacios/${child.id}`}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center gap-2 self-start text-[15px] font-medium underline decoration-1 underline-offset-4"
          >
            <BackArrow />
            Los espacios de {child.firstName}
          </Link>
          <p className="m-0 flex min-w-0 items-center gap-2 font-mono text-12 leading-[1.4] font-medium tracking-[0.08em] uppercase">
            <StageIcon name={place} stage={child.stage} size={20} className="shrink-0" />
            <span className="min-w-0">
              {name} · {world.label} · {formatSection(child.sectionName)}
            </span>
          </p>
        </div>
        <span className="fp-plate flex shrink-0 items-center justify-center rounded-sm p-1.5">
          <StageLogo stage={child.stage} height={48} />
        </span>
      </div>
    </div>
  );
}

/**
 * A space's intro, in the world's field under the band: an eyebrow, the page's title (the
 * one h1, in the world's voice), a lede, the records that say what is an example, and any
 * extra (the sibling switch). It closes with the stage mark's step.
 */
export function WorldIntro({
  stage,
  icon,
  eyebrow,
  title,
  lede,
  records = [],
  children,
}: {
  stage: Stage;
  icon: StageIconName;
  eyebrow: ReactNode;
  title: ReactNode;
  lede?: ReactNode;
  records?: string[];
  children?: ReactNode;
}) {
  return (
    <div className="fp-threshold flex flex-col" data-space-intro>
      <div className="mx-auto flex w-full max-w-(--container-page) flex-col gap-4 px-6 pt-6 pb-8 tablet:px-8 lg:px-12 lg:pt-8 lg:pb-12">
        <div className="flex items-start gap-4">
          <span className="fp-intro-icon flex shrink-0 items-center justify-center">
            <StageIcon name={icon} stage={stage} size={stage === "early_years" ? 48 : 32} />
          </span>
          <p className="m-0 self-center font-mono text-12 leading-[1.4] font-medium tracking-[0.08em] uppercase">
            {eyebrow}
          </p>
        </div>
        <h1 className="fp-space-title max-w-[20ch] text-balance [overflow-wrap:anywhere]">
          {title}
        </h1>
        {lede ? <div className="m-0 max-w-[56ch] text-16 lg:text-20 lg:leading-[1.4]">{lede}</div> : null}
        {records.length ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 pt-2">
            {records.map((r) => (
              <li key={r}>
                <RecordLine tone="inherit">{r}</RecordLine>
              </li>
            ))}
          </ul>
        ) : null}
        {children}
      </div>
      <div className="relative h-(--world-step-h)" data-print="hide">
        <StageStep />
      </div>
    </div>
  );
}

/**
 * The reading sheet of a space: the host's ground and ink, so every figure, table and
 * sentence reads exactly as it was designed (AA in every world), laid on the world's ground
 * like a page on a table. On a phone it nearly fills the width; from 600 px the world shows
 * around it.
 */
export function WorldSheet({
  children,
  className,
  ...rest
}: {
  children: ReactNode;
  className?: string;
} & Record<`data-${string}`, string | undefined>) {
  return (
    <div className="px-2 pt-2 tablet:px-6 tablet:pt-4 lg:px-12" data-print-sheet>
      <div
        data-sheet="page"
        className={cn(
          "mx-auto flex w-full max-w-[calc(var(--container-page)+96px)] flex-col rounded-sm px-4 pt-8 pb-12 tablet:px-8 lg:px-12 lg:pt-12 lg:pb-16",
          className,
        )}
        {...rest}
      >
        {children}
      </div>
    </div>
  );
}

/** A section heading inside a world: the stage's icon and the world's voice. */
export function WorldHeading({
  stage,
  icon,
  id,
  children,
  as: H = "h2",
  className,
}: {
  stage: Stage;
  /** The stage icon before the title (none for a heading that names no one place). */
  icon?: StageIconName;
  id?: string;
  children: ReactNode;
  as?: "h2" | "h3";
  className?: string;
}) {
  return (
    <H id={id} className={cn("fp-section-title flex items-center gap-3", className)}>
      {icon ? (
        <span
          className="fp-section-icon flex shrink-0 items-center justify-center"
          aria-hidden="true"
        >
          <StageIcon name={icon} stage={stage} size={stage === "early_years" ? 32 : 24} />
        </span>
      ) : null}
      <span className="min-w-0">{children}</span>
    </H>
  );
}

/** The skeleton of a space page inside its world: the field's intro and the sheet, no words. */
export function WorldSpaceSkeleton() {
  return (
    <div role="status" aria-label="Cargando" className="fp-delayed flex flex-col" data-skeleton>
      <div className="fp-threshold flex flex-col">
        <div className="mx-auto flex w-full max-w-(--container-page) flex-col gap-4 px-6 pt-6 pb-8 tablet:px-8 lg:px-12 lg:pt-8 lg:pb-12">
          <span className="block h-3 w-1/3 max-w-[240px] rounded-sm bg-current opacity-15" />
          <span className="block h-12 w-4/5 max-w-[560px] rounded-sm bg-current opacity-15 lg:h-16" />
          <span className="block h-4 w-3/5 max-w-[480px] rounded-sm bg-current opacity-10" />
        </div>
        <div className="relative h-(--world-step-h)">
          <StageStep />
        </div>
      </div>
      <WorldSheet>
        <div className="flex flex-col gap-16">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="grid grid-cols-1 gap-6 border-t border-line pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16"
            >
              <span className="block h-8 w-1/2 rounded-sm bg-line" />
              <span className="block h-24 w-full rounded-sm bg-paper lg:h-[192px]" />
            </div>
          ))}
        </div>
      </WorldSheet>
    </div>
  );
}
