"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { cn } from "@/components/ui";

/**
 * The staff navigation, with the current page underlined and marked for readers. On a phone
 * it is one row that scrolls sideways (the current link is brought into view); from 600 px
 * it wraps onto a second line instead, so no link hides off screen. A client component only
 * because the area layout persists across navigations and cannot know the current path.
 */
export function StaffNavLinks({
  items,
  className,
}: {
  /** `also`: other path prefixes that belong to this item (a student's page to «Mi sección»). */
  items: { href: string; label: string; end?: boolean; also?: readonly string[] }[];
  className?: string;
}) {
  const path = usePathname();
  const list = useRef<HTMLUListElement>(null);
  const within = (p: string) => path === p || path.startsWith(`${p}/`);
  // The longest href that contains the path wins: /admin stays plain on /admin/vinculos.
  const current = items
    .filter((i) => within(i.href) || i.also?.some(within))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  useEffect(() => {
    const ul = list.current;
    const link = ul?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!ul || !link || ul.scrollWidth <= ul.clientWidth) return;
    const left = link.offsetLeft - ul.offsetLeft;
    if (left + link.offsetWidth > ul.scrollLeft + ul.clientWidth || left < ul.scrollLeft)
      ul.scrollLeft = Math.max(0, left - 24);
  }, [current]);

  return (
    <ul
      ref={list}
      className={cn(
        "m-0 flex [scrollbar-width:none] list-none gap-x-6 overflow-x-auto p-0 text-14 font-medium whitespace-nowrap tablet:flex-wrap tablet:overflow-x-visible",
        className,
      )}
    >
      {items.map((n) => (
        <li key={n.href} className={cn("flex shrink-0", n.end && "ml-auto")}>
          <Link
            href={n.href}
            aria-current={n.href === current ? "page" : undefined}
            className={cn(
              // 44 px targets (WCAG 2.5.5); the inset ring is not clipped by the scroller.
              "inline-flex min-h-[44px] items-center underline-offset-[6px] transition-state focus-visible:outline-offset-[-2px]",
              n.href === current ? "underline decoration-2" : "hover:underline",
            )}
          >
            {n.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
