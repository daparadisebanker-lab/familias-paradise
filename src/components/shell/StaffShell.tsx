import type { ReactNode } from "react";

import { SkipLink, TopBar } from "@/components/ui";

import { StaffNavLinks } from "./StaffNavLinks";

/**
 * The row container every staff screen shares: the bar, the navigation and the page all
 * start at the same left edge (24 px phone, 48 px desktop inside a 1200 px column).
 * Pages put `STAFF_GUTTER` on their <main> so their content lines up with the bar.
 */
export const STAFF_ROW = "mx-auto w-full max-w-[1200px]";
export const STAFF_GUTTER = "px-6 lg:px-12";

/** Desktop staff frame on ground: same tokens, density from rows, never cards. */
export function StaffShell({
  area,
  nav,
  who,
  children,
}: {
  area: string;
  nav: { href: string; label: string }[];
  /** Mono label on the right of the bar. Omit it when the area name already says it. */
  who?: string;
  children: ReactNode;
}) {
  return (
    <div data-staff-shell className="relative flex min-h-dvh flex-col bg-ground text-night">
      <SkipLink />
      <div className={STAFF_ROW}>
        <TopBar className="lg:px-12" left={`Paradise · ${area}`} right={who} />
      </div>
      <nav aria-label={area} className="border-t border-line">
        <StaffNavLinks
          className={`${STAFF_ROW} ${STAFF_GUTTER}`}
          items={[...nav, { href: "/cuenta", label: "Cuenta", end: true }]}
        />
      </nav>
      <div id="contenido" tabIndex={-1} className={`${STAFF_ROW} flex-1 outline-none`}>
        {children}
      </div>
    </div>
  );
}
