"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/components/ui";

/**
 * The staff navigation as one row (it scrolls sideways on a phone instead of wrapping),
 * with the current page underlined and marked for readers. A client component only because
 * the area layout persists across navigations and cannot know the current path itself.
 */
export function StaffNavLinks({
  items,
  className,
}: {
  items: { href: string; label: string; end?: boolean }[];
  className?: string;
}) {
  const path = usePathname();
  // The longest href that contains the path wins: /admin stays plain on /admin/vinculos.
  const current = items
    .filter((i) => path === i.href || path.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <ul
      className={cn(
        "m-0 flex [scrollbar-width:none] list-none gap-x-6 overflow-x-auto p-0 text-14 font-medium whitespace-nowrap",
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
              "inline-flex min-h-[44px] items-center underline-offset-[6px] focus-visible:outline-offset-[-2px]",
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
