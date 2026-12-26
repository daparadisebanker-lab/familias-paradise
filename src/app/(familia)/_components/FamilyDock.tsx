"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/components/ui/cn";

export interface DockItem {
  href: string;
  label: string;
  /** Drawn on the server, so the icon set never travels to the client. */
  icon: ReactNode;
  /** Other path prefixes that belong to this item. */
  also?: readonly string[];
}

/**
 * The family's dock (DESIGN_GUIDE §16): the same five places on every page, at the thumb on a
 * phone and centred at the foot of a wide screen. It steps aside for the Momento
 * (/ventana/*): that page is a letter, not a dashboard. The spacer keeps the last line of a
 * page clear of it.
 */
export function FamilyDock({ items }: { items: DockItem[] }) {
  const path = usePathname();
  if (path.startsWith("/ventana")) return null;
  const within = (p: string) => (p === "/" ? path === "/" : path === p || path.startsWith(`${p}/`));
  return (
    <>
      <div aria-hidden="true" data-print="hide" className="h-24 bg-ground" />
      <nav
        aria-label="Familias Paradise"
        data-family-dock
        data-print="hide"
        className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-20 rounded-panel bg-night bg-(image:--material-control) p-1 text-on-night shadow-(--shadow-float) tablet:inset-x-0 tablet:mx-auto tablet:w-fit"
      >
        <ul className="m-0 grid list-none grid-cols-5 gap-1 p-0">
          {items.map((n) => {
            const here = within(n.href) || n.also?.some(within);
            return (
              <li key={n.href} className="flex min-w-0">
                <Link
                  href={n.href}
                  prefetch={false}
                  aria-current={here ? "page" : undefined}
                  className={cn(
                    "flex min-h-[56px] w-full min-w-0 flex-col items-center justify-center gap-1 rounded-panel px-1 text-11 leading-[1.2] font-medium no-underline transition-state focus-visible:outline-offset-[-2px] focus-visible:outline-on-night tablet:min-w-24 tablet:text-12",
                    here ? "bg-ground text-night" : "text-on-night-muted hover:text-on-night",
                  )}
                >
                  {n.icon}
                  <span className="max-w-full truncate">{n.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
