import Link from "next/link";
import type { ReactNode } from "react";

import { LiveRefresh } from "@/components/live/LiveRefresh";
import { HostIsland } from "@/components/stage/StageScope";
import type { StageIconName } from "@/components/stage/icons/StageIcon";
import { STAGE_ATTR, type Stage } from "@/lib/domain/enums";
import type { SpaceKey } from "@/lib/family/spaces/types";
import type { ChangeKind } from "@/lib/live/types";

import { Eyebrow, Record } from "../ui/Eyebrow";
import { BackArrow } from "../ui/Icons";
import { Page } from "../ui/Layout";
import { ChildSwitch, SpacesNav } from "./SpaceNav";
import { WorldBody, WorldIntro, WorldSection } from "./World";

/**
 * The frame of every space page, phone first: an eyebrow and a title, the records that say
 * what is an example, a quiet live refresh where rows can change, and the page itself. With
 * several children, a switch under the title opens the same space for another child. A space
 * of one child lives in that child's stage world (`world`); the spaces that cover the whole
 * family stay on the host, with the bar back to Inicio and the spaces nav at the foot.
 */
export interface SpaceChildRef {
  id: string;
  firstName: string;
  stage: Stage;
}

export function SpaceFrame({
  space,
  child,
  siblings = [],
  hrefFor,
  eyebrow,
  title,
  lede,
  records = [],
  bar,
  live,
  offsetMs = 0,
  world = false,
  children,
}: {
  space: SpaceKey;
  child: SpaceChildRef;
  /** Every child of the family, for the switch (shown with two or more). */
  siblings?: SpaceChildRef[];
  /** The same space for another child. */
  hrefFor?: (id: string) => string;
  eyebrow: string;
  title: string;
  lede?: ReactNode;
  /** Mono lines under the lede: examples, sources, the last record. */
  records?: string[];
  /** The record line at the right of the bar (year, section). */
  bar?: string;
  /** Change kinds that refresh this page (none: the page does not change on its own). */
  live?: readonly ChangeKind[];
  offsetMs?: number;
  /**
   * A space of one child, inside that child's stage world (the route's layout renders the
   * world: WorldLayout). The intro stands in the world's field, the body on its reading
   * sheet; the world's own tiles lead to the other spaces. Without it: a host page (the
   * spaces that cover the whole family), with at most one small stage mark per child.
   */
  world?: boolean;
  children: ReactNode;
}) {
  const switcher =
    hrefFor && siblings.length > 1 ? (
      <ChildSwitch
        items={siblings}
        selectedId={child.id}
        hrefFor={hrefFor}
        label="Ver este espacio de"
        tone={world ? "inherit" : "muted"}
        className={world ? undefined : "pt-4"}
      />
    ) : null;
  const refresh = live ? (
    <LiveRefresh
      kinds={live}
      studentId={child.id}
      offsetMs={offsetMs}
      className="min-h-[20px] pt-2"
    />
  ) : null;
  // In a world the line reads in the world's own muted ink (AA on every ground).
  const worldRefresh = live ? (
    <LiveRefresh
      kinds={live}
      studentId={child.id}
      offsetMs={offsetMs}
      tone="inherit"
      className="fp-muted min-h-[20px]"
    />
  ) : null;
  if (world) {
    return (
      <main className="flex flex-1 flex-col" data-space-page={space}>
        <WorldIntro
          stage={child.stage}
          icon={space}
          eyebrow={eyebrow}
          title={title}
          lede={lede}
          records={records}
        >
          {switcher ? (
            // Host chrome inside the world: the switch keeps the host's own ground and ink.
            <HostIsland className="mt-4 self-start rounded-block p-3" data-print="hide">
              {switcher}
            </HostIsland>
          ) : null}
        </WorldIntro>
        <WorldBody>
          {worldRefresh ? <div className="-my-6 lg:-my-8">{worldRefresh}</div> : null}
          {children}
        </WorldBody>
      </main>
    );
  }
  // The host page keeps the child's stage tokens for the marks inside its figures (a kind
  // mark, a knot): accents only, on a neutral host frame.
  return (
    <Page stage={STAGE_ATTR[child.stage]} width="page">
      <header className="flex h-[56px] items-center justify-between gap-4" data-print="hide">
        <Link
          href="/"
          prefetch={false}
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline transition-state hover:underline active:underline"
        >
          <BackArrow />
          Inicio
        </Link>
        {bar ? (
          <div className="truncate type-record text-12 font-medium text-muted">{bar}</div>
        ) : null}
      </header>
      <main className="flex flex-1 flex-col pt-2 pb-16" data-space-page={space}>
        <div
          data-space-intro
          className="-mx-6 flex flex-col gap-4 surface-paper px-6 pt-8 pb-8 text-night max-tablet:rounded-b-panel tablet:mx-0 tablet:rounded-panel tablet:px-8 lg:px-12 lg:pt-12 lg:pb-12 print:mx-0 print:bg-transparent print:px-0 print:pt-0"
        >
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="m-0 max-w-[18ch] font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance break-words lg:text-60">
            {title}
          </h1>
          {lede ? <div className="m-0 max-w-[56ch] lg:text-20 lg:leading-[1.4]">{lede}</div> : null}
          {records.length ? (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 pt-2">
              {records.map((r) => (
                <li key={r}>
                  <Record>{r}</Record>
                </li>
              ))}
            </ul>
          ) : null}
          {switcher}
        </div>
        {refresh}
        <div className="flex flex-col gap-16 pt-8 lg:gap-24 lg:pt-12">{children}</div>
        <SpacesNav child={child} current={space} className="mt-16 lg:mt-24" />
      </main>
    </Page>
  );
}

/** A section of a space page: a serif heading and its lede beside or above the body. */
export function SpaceSection({
  id,
  title,
  lede,
  icon,
  liveKinds,
  liveStudent,
  children,
  className,
}: {
  id: string;
  title: string;
  lede?: ReactNode;
  /** The change kinds the live demo marks on this section (`data-live-kinds`, v2 §6). */
  liveKinds?: string;
  /** With `liveKinds`: only this child's changes mark it. */
  liveStudent?: string;
  /**
   * Inside a child's world: the stage icon of what the section holds, in the child's
   * inflection; the heading takes the world's voice and the rule the world's line.
   */
  icon?: { name: StageIconName; stage: Stage };
  children: ReactNode;
  className?: string;
}) {
  const live = {
    "data-live-kinds": liveKinds,
    "data-live-student": liveKinds ? liveStudent : undefined,
  };
  // Inside a child's world: the heading on the world's ground, the body on a small sheet.
  if (icon) {
    return (
      <WorldSection
        id={id}
        stage={icon.stage}
        icon={icon.name}
        title={title}
        lede={lede}
        className={className}
        {...live}
      >
        {children}
      </WorldSection>
    );
  }
  return (
    <section
      aria-labelledby={id}
      {...live}
      className={
        "grid grid-cols-1 gap-6 border-t border-line pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:pt-12" +
        (className ? ` ${className}` : "")
      }
    >
      <div className="flex flex-col gap-3">
        <h2
          id={id}
          className="m-0 font-voice text-30 leading-[1.1] font-semibold tracking-[-0.01em] lg:text-38 lg:leading-[1.08]"
        >
          {title}
        </h2>
        {lede ? <div className="m-0 max-w-[44ch] text-muted">{lede}</div> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </section>
  );
}

/**
 * The skeleton of a space page while it loads: the same frame (the bar, the intro block
 * in paper, as on the page), the title's shape and
 * two sections in the page's grid.
 */
export function SpacePageSkeleton() {
  return (
    <Page width="page">
      <div className="flex h-[56px] items-center" aria-hidden="true">
        <span className="block h-4 w-24 rounded-pill bg-line" />
      </div>
      <div
        role="status"
        aria-label="Cargando"
        className="fp-delayed flex flex-1 flex-col pt-2 pb-16"
        data-skeleton
      >
        <div className="-mx-6 flex flex-col gap-4 surface-paper px-6 pt-8 pb-8 max-tablet:rounded-b-panel tablet:mx-0 tablet:rounded-panel tablet:px-8 lg:px-12 lg:pt-12 lg:pb-12">
          <span className="block h-3 w-1/3 max-w-[240px] rounded-pill bg-line" />
          <span className="block h-12 w-4/5 max-w-[560px] rounded-block bg-line lg:h-16" />
          <span className="block h-4 w-3/5 max-w-[480px] rounded-pill bg-line" />
          <span className="block h-4 w-2/5 max-w-[360px] rounded-pill bg-line" />
        </div>
        <div className="flex flex-col gap-16 pt-8 lg:gap-24 lg:pt-12">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="grid grid-cols-1 gap-6 border-t border-line pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:pt-12"
            >
              <span className="block h-8 w-1/2 rounded-block bg-line" />
              <span className="block h-24 w-full rounded-block bg-paper lg:h-[192px]" />
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}
