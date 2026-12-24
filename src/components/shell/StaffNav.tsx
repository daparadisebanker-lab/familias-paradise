"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";

import { StageIcon } from "@/components/stage/icons/StageIcon";
import { cn } from "@/components/ui";

import { PHONE_BAR_ITEMS, RAIL_COOKIE, hasPhoneBar, type NavItem } from "./staff-nav";

import "./staff-nav.css";

const ACCOUNT: NavItem = { href: "/cuenta", label: "Cuenta", icon: "estudiante" };

/** The dock's centre cell (the third of five): «Captura» when it stands there. */
const CENTRE = 2;

/**
 * The staff navigation (DESIGN_GUIDE «Portal docente», «Navegación»). Host chrome: it
 * belongs to no stage, so its icons are drawn in the neutral inflection, and no world ever
 * reaches it. One list, two forms:
 *
 * - Phone (< 600 px), with four jobs or more: a bottom bar a teacher reaches with one thumb.
 *   The first four jobs, each an icon over a short word, then «Más», which opens the rest
 *   (and «Cuenta») in a sheet above the bar: a native popover, so it opens without
 *   JavaScript, closes with Esc or a tap outside, and keeps focus order.
 * - From 600 px: one bar under the top bar, every job with its icon and full name, wrapping
 *   onto a second line instead of scrolling sideways; «Cuenta» at the end.
 *
 * The «vivo» forms (staff-nav.css): under 600 px the bar is a night dock with «Captura» raised
 * in its centre; from 600 px the row's jobs are pills; from 1280 px the row is a night rail
 * on the left.
 *
 * The current job is marked by shape (a 2 px rule, or the lifted pill) and for readers
 * (`aria-current`). A
 * client component only because the area layout persists across navigations and cannot
 * know the current path; and to close the sheet when the path changes.
 */
export function StaffNav({
  area,
  items,
  slim = false,
  className,
}: {
  /** The nav's accessible name: the area («Docentes»). */
  area: string;
  items: NavItem[];
  /** The rail starts folded (the cookie, read on the server). */
  slim?: boolean;
  /** The row's width and gutters (the shell's). */
  className?: string;
}) {
  const path = usePathname();
  const [folded, setFolded] = useState(slim);
  const sheet = useRef<HTMLDivElement>(null);
  const bar = hasPhoneBar(items);
  const all = [...items, ACCOUNT];
  const within = (p: string) => path === p || path.startsWith(`${p}/`);
  // The longest href that contains the path wins: «La semana» (/docente) stays plain on
  // /docente/revision, /admin stays plain on /admin/vinculos.
  const current = all
    .filter((i) => within(i.href) || i.also?.some(within))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const rest = bar ? all.slice(PHONE_BAR_ITEMS) : [];
  const moreCurrent = rest.some((i) => i.href === current);

  // A client navigation keeps the layout: close the sheet once the new page is there.
  useEffect(() => {
    const el = sheet.current;
    if (el?.matches(":popover-open")) el.hidePopover();
  }, [path]);

  return (
    <nav
      aria-label={area}
      data-staff-nav
      data-folded={folded ? "" : undefined}
      className="tablet:border-t tablet:border-line"
    >
      <div data-rail-head>
        <p aria-hidden="true">{area}</p>
        <button
          type="button"
          aria-expanded={!folded}
          aria-label={folded ? "Dejar el menú abierto" : "Plegar el menú"}
          title={folded ? "Dejar el menú abierto" : "Plegar el menú"}
          onClick={() => {
            const next = !folded;
            setFolded(next);
            document.cookie = `${RAIL_COOKIE}=${next ? "corta" : "larga"}; path=/; max-age=31536000; samesite=lax`;
          }}
        >
          <FoldMark folded={folded} />
        </button>
      </div>
      <ul
        data-staff-bar={bar ? "" : undefined}
        className={cn(
          "m-0 list-none p-0",
          bar
            ? // Phone: the bottom bar. Equal columns, the safe area kept clear.
              "fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-ground pb-[env(safe-area-inset-bottom)]"
            : "flex flex-wrap gap-x-6 border-t border-line max-tablet:px-6",
          // From 600 px: one row under the bar, wrapping, never scrolling sideways.
          "tablet:static tablet:flex tablet:flex-wrap tablet:gap-x-6 tablet:border-0 tablet:bg-transparent tablet:pb-0",
          bar && "tablet:mx-auto",
          className,
        )}
      >
        {all.map((n, i) => {
          const here = n.href === current;
          const account = n.href === ACCOUNT.href;
          const heading = n.group && n.group !== all[i - 1]?.group ? n.group : null;
          return (
            <Fragment key={n.href}>
              {heading ? (
                <li data-nav-group>
                  <span>{heading}</span>
                </li>
              ) : null}
              <li
                className={cn(
                  "flex min-w-0",
                  account && "tablet:ml-auto",
                  // Phone: only the first jobs stand in the bar; the rest are under «Más».
                  bar && i >= PHONE_BAR_ITEMS && "max-tablet:hidden",
                )}
              >
                <Link
                  href={n.href}
                  aria-current={here ? "page" : undefined}
                  data-nav-item={n.href}
                  className={cn(
                    "group relative flex min-h-[44px] items-center gap-2 text-14 font-medium transition-state focus-visible:outline-offset-[-2px]",
                    bar &&
                      "max-tablet:min-h-[60px] max-tablet:w-full max-tablet:flex-col max-tablet:justify-center max-tablet:gap-1 max-tablet:px-1 max-tablet:text-11 max-tablet:leading-[1.2]",
                    here ? "text-night" : "text-night tablet:hover:underline",
                    bar && !here && "max-tablet:text-muted",
                  )}
                >
                  {/* The current job: a 2 px rule, on top of the bar's cell on a phone and under the label from 600 px. */}
                  {here ? (
                    <span
                      aria-hidden="true"
                      data-nav-rule
                      className={cn(
                        "absolute inset-x-0 bottom-0 h-[2px] bg-night",
                        bar && "max-tablet:top-0 max-tablet:bottom-auto max-tablet:mx-3",
                      )}
                    />
                  ) : null}
                  {n.icon ? (
                    <>
                      {bar && i === CENTRE && n.href.endsWith("/captura") ? (
                        <span data-dock-centre className="tablet:hidden">
                          <StageIcon name={n.icon} stage="host" size={24} />
                        </span>
                      ) : (
                        <StageIcon
                          name={n.icon}
                          stage="host"
                          size={24}
                          className={cn("tablet:hidden", !bar && "hidden")}
                        />
                      )}
                      <StageIcon
                        name={n.icon}
                        stage="host"
                        size={20}
                        className="hidden tablet:block"
                      />
                    </>
                  ) : null}
                  {bar && n.short ? (
                    <>
                      <span className="max-w-full truncate tablet:hidden">{n.short}</span>
                      <span data-nav-label className="max-tablet:hidden">
                        {n.label}
                      </span>
                    </>
                  ) : (
                    <span data-nav-label className={cn(bar && "max-w-full max-tablet:truncate")}>
                      {n.label}
                    </span>
                  )}
                </Link>
              </li>
            </Fragment>
          );
        })}
        {bar ? (
          <li className="flex min-w-0 tablet:hidden">
            <button
              type="button"
              popoverTarget="staff-mas"
              aria-current={moreCurrent ? "page" : undefined}
              className={cn(
                "relative flex min-h-[60px] w-full flex-col items-center justify-center gap-1 px-1 text-11 leading-[1.2] font-medium transition-state focus-visible:outline-offset-[-2px]",
                moreCurrent ? "text-night" : "text-muted",
              )}
            >
              {moreCurrent ? (
                <span
                  aria-hidden="true"
                  data-nav-rule
                  className="absolute inset-x-3 top-0 h-[2px] bg-night"
                />
              ) : null}
              <MoreMark />
              Más
            </button>
          </li>
        ) : null}
      </ul>
      {bar ? (
        <div
          ref={sheet}
          id="staff-mas"
          popover="auto"
          aria-label="Más"
          data-staff-more
          className="fixed inset-x-0 top-auto bottom-[calc(60px+env(safe-area-inset-bottom))] m-0 max-h-[70dvh] w-full max-w-none overflow-y-auto border-0 border-t border-line bg-ground p-0 text-night backdrop:bg-night/40 tablet:hidden"
        >
          <div className="flex items-center justify-between gap-4 px-6 pt-4">
            <p className="m-0 font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase">
              Más
            </p>
            <button
              type="button"
              popoverTarget="staff-mas"
              popoverTargetAction="hide"
              className="flex min-h-[44px] items-center text-[15px] font-medium underline underline-offset-4"
            >
              Cerrar
            </button>
          </div>
          <ul className="m-0 list-none px-6 pt-2 pb-4">
            {rest.map((n, i) => (
              <li key={n.href} className="border-t border-line first:border-t-0">
                {n.group && n.group !== rest[i - 1]?.group ? (
                  <p className="m-0 pt-4 font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase">
                    {n.group}
                  </p>
                ) : null}
                <Link
                  href={n.href}
                  aria-current={n.href === current ? "page" : undefined}
                  className={cn(
                    "flex min-h-[56px] items-center gap-4 text-16 font-medium",
                    n.href === current && "underline decoration-2 underline-offset-[6px]",
                  )}
                >
                  {n.icon ? (
                    <StageIcon name={n.icon} stage="host" size={24} />
                  ) : (
                    <span aria-hidden="true" className="w-6" />
                  )}
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </nav>
  );
}

/** «Más»: three knots on the bar's line, the rest of the jobs. Same grid and line as the icons. */
function MoreMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      aria-hidden="true"
      focusable="false"
      className="block shrink-0"
    >
      <rect x="4" y="10.5" width="3" height="3" fill="currentColor" />
      <rect x="10.5" y="10.5" width="3" height="3" fill="currentColor" />
      <rect x="17" y="10.5" width="3" height="3" fill="currentColor" />
    </svg>
  );
}

/** The rail's edge and the way it moves. */
function FoldMark({ folded }: { folded: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width={20} height={20} aria-hidden="true" focusable="false">
      <path
        d={folded ? "M4 4v12M9 6l4 4-4 4" : "M4 4v12M14 6l-4 4 4 4"}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
      />
    </svg>
  );
}
