import Link from "next/link";
import type { ReactNode } from "react";

import { SkipLink, TopBar } from "@/components/ui";

/** Desktop staff frame on ground: same tokens, density from rows, never cards. */
export function StaffShell({
  area,
  nav,
  who,
  children,
}: {
  area: string;
  nav: { href: string; label: string }[];
  who: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-ground text-night">
      <SkipLink />
      <TopBar left={`Paradise · ${area}`} right={who} />
      <nav
        aria-label={area}
        className="flex flex-wrap gap-x-6 border-t border-line px-6 text-14 font-medium"
      >
        {/* 44 px touch targets (WCAG 2.5.5 / DESIGN_GUIDE §9) on a phone-sized nav. */}
        {nav.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className="inline-flex min-h-[44px] items-center underline-offset-4 hover:underline"
          >
            {n.label}
          </Link>
        ))}
        <Link
          href="/cuenta"
          className="ml-auto inline-flex min-h-[44px] items-center underline-offset-4 hover:underline"
        >
          Cuenta
        </Link>
      </nav>
      <div
        id="contenido"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1200px] flex-1 outline-none"
      >
        {children}
      </div>
    </div>
  );
}
