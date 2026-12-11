import type { ReactNode } from "react";

import { LiveArea } from "@/components/live/LiveArea";
import { SkipLink, TopBar, cn } from "@/components/ui";
import type { Actor } from "@/lib/db";

import { StaffNavLinks } from "./StaffNavLinks";

/**
 * The row container every staff screen shares: the bar, the navigation and the page all
 * start at the same left edge: 24 px up to 1023 px, 48 px from 1024 px (the pages of every
 * staff area use these margins). `STAFF_ROW` keeps the content to 1200 px;
 * an area that passes `width="full"` gets 1440 px (the telar's whole year fits on a desktop).
 * Pages put `STAFF_GUTTER` on their <main> so their content lines up with the bar.
 */
export const STAFF_ROW = "mx-auto w-full max-w-[1200px]";
export const STAFF_GUTTER = "px-6 lg:px-12";

/** One navigation entry; `also` lists other path prefixes that belong to it. */
export interface StaffNavItem {
  href: string;
  label: string;
  also?: readonly string[];
}

/**
 * The staff frame on ground: same tokens, density from rows, never cards. The bar, then the
 * navigation: one row that scrolls sideways on a phone, wrapping lines from 600 px so no
 * link hides off screen (the office has eleven). The capture screen switches the frame to
 * night and narrows it to its column (captura/theme.ts, which relies on this structure:
 * bar row, nav > ul, content row).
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
  return (
    <div
      data-staff-shell
      data-width={width}
      className="relative flex min-h-dvh flex-col bg-ground text-night"
    >
      <SkipLink />
      <div className={row}>
        <TopBar className="lg:px-12" area={area} right={who} />
      </div>
      <nav aria-label={area} className="border-t border-line">
        <StaffNavLinks
          className={cn(row, STAFF_GUTTER)}
          items={[...nav, { href: "/cuenta", label: "Cuenta", end: true }]}
        />
      </nav>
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
