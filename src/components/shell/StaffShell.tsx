import type { ReactNode } from "react";

import { LiveArea } from "@/components/live/LiveArea";
import { SkipLink, TopBar, cn } from "@/components/ui";
import type { Actor } from "@/lib/db";

import { hasPhoneBar, type NavItem } from "./staff-nav";
import { StaffNav } from "./StaffNav";

/**
 * The row container every staff screen shares: the bar, the navigation and the page all
 * start at the same left edge: 24 px up to 1023 px, 48 px from 1024 px (the pages of every
 * staff area use these margins). `STAFF_ROW` keeps the content to 1200 px;
 * an area that passes `width="full"` gets 1440 px (the telar's whole year fits on a desktop).
 * Pages put `STAFF_GUTTER` on their <main> so their content lines up with the bar.
 */
export const STAFF_ROW = "mx-auto w-full max-w-[1200px]";
export const STAFF_GUTTER = "px-6 lg:px-12";

/** One navigation entry (staff-nav.ts `NavItem`): `also` lists other path prefixes that belong to it. */
export type StaffNavItem = NavItem;

/**
 * The staff frame on ground: same tokens, density from rows, never cards. The bar, then the
 * navigation (StaffNav): on a phone a bottom bar with the first jobs and «Más» (the page
 * keeps room for it at its foot), from 600 px a row under the bar that wraps, so no link
 * hides off screen (the office has eleven). Host chrome: no stage world ever wraps it.
 */
export function StaffShell({
  area,
  nav,
  who,
  width = "page",
  live,
  children,
}: {
  area: string;
  nav: StaffNavItem[];
  /** Mono label on the right of the bar. Omit it when the area name already says it. */
  who?: string;
  /** `page` (default): bar, navigation and content up to 1200 px. `full`: up to 1440 px. */
  width?: "page" | "full";
  /** The signed-in person: the pages under the shell stay current (LiveArea, v2 §6). */
  live?: Actor;
  children: ReactNode;
}) {
  const row = width === "page" ? STAFF_ROW : "mx-auto w-full max-w-[1440px]";
  const bar = hasPhoneBar(nav);
  return (
    <div
      data-staff-shell
      data-width={width}
      className={cn(
        "relative flex min-h-dvh flex-col bg-ground text-night",
        bar && "max-tablet:pb-[calc(60px+env(safe-area-inset-bottom))]",
      )}
    >
      <SkipLink />
      <div className={row}>
        <TopBar className="lg:px-12" area={area} right={who} />
      </div>
      <StaffNav
        area={area}
        items={nav}
        className={cn(row, bar ? "tablet:px-6 lg:px-12" : STAFF_GUTTER)}
      />
      <div id="contenido" tabIndex={-1} className={cn(row, "flex-1 outline-none")}>
        {live ? (
          <LiveArea actor={live} statusClassName={STAFF_GUTTER}>
            {children}
          </LiveArea>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
