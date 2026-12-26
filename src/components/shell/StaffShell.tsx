import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { LiveArea } from "@/components/live/LiveArea";
import { SkipLink, StaffMark, TopBar, cn } from "@/components/ui";
import type { StaffActor } from "@/lib/auth/guards";
import { STAFF_TEAM } from "@/lib/brand";

import { RAIL_COOKIE, hasPhoneBar, type NavItem } from "./staff-nav";
import { STAFF_GUTTER, STAFF_ROW } from "./staff-row";
import { StaffNav } from "./StaffNav";

export { STAFF_GUTTER, STAFF_ROW } from "./staff-row";

/** One navigation entry (staff-nav.ts `NavItem`): `also` lists other path prefixes that belong to it. */
export type StaffNavItem = NavItem;

/**
 * The staff frame on ground: same tokens, density from rows, never cards. The bar, then the
 * navigation (StaffNav): on a phone a bottom bar with the first jobs and «Más» (the page
 * keeps room for it at its foot), from 600 px a row under the bar that wraps, so no link
 * hides off screen (the office has eleven). Host chrome: no stage world ever wraps it.
 */
export async function StaffShell({
  area,
  nav,
  width = "page",
  live,
  children,
}: {
  /** The navigation's name («Docentes»). The bar shows the person's own team instead. */
  area: string;
  nav: StaffNavItem[];
  /** `page` (default): bar, navigation and content up to 1200 px. `full`: up to 1440 px. */
  width?: "page" | "full";
  /** The signed-in person: the pages under the shell stay current (LiveArea, v2 §6). */
  live: StaffActor;
  children: ReactNode;
}) {
  const row = width === "page" ? STAFF_ROW : "mx-auto w-full max-w-[1440px]";
  const bar = hasPhoneBar(nav);
  // The rail as this person left it on this device (SW-02): read here, so nothing jumps.
  const slim = (await cookies()).get(RAIL_COOKIE)?.value === "corta";
  return (
    <div
      data-staff-shell
      data-width={width}
      data-dock={bar ? "" : undefined}
      className={cn(
        "relative flex min-h-dvh flex-col bg-ground text-night",
        bar && "max-tablet:pb-[calc(60px+env(safe-area-inset-bottom))]",
      )}
    >
      <SkipLink />
      <div className={row}>
        <TopBar className="lg:px-12" left={<StaffMark team={STAFF_TEAM[live.role]} />} />
      </div>
      <StaffNav
        area={area}
        team={STAFF_TEAM[live.role]}
        items={nav}
        slim={slim}
        className={cn(row, bar ? "tablet:px-6 lg:px-12" : STAFF_GUTTER)}
      />
      <div id="contenido" tabIndex={-1} className={cn(row, "flex-1 outline-none")}>
        <LiveArea actor={live} statusClassName={STAFF_GUTTER}>
          {children}
        </LiveArea>
      </div>
    </div>
  );
}
