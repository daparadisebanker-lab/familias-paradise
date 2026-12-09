import Link from "next/link";
import type { ReactNode } from "react";

import { TopBar } from "@/components/ui";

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
      <TopBar left={`Paradise · ${area}`} right={who} />
      <nav
        aria-label={area}
        className="flex flex-wrap gap-6 border-t border-line px-6 py-3 text-14 font-medium"
      >
        {nav.map((n) => (
          <Link key={n.href} href={n.href} className="underline-offset-4 hover:underline">
            {n.label}
          </Link>
        ))}
        <Link href="/cuenta" className="ml-auto underline-offset-4 hover:underline">
          Cuenta
        </Link>
      </nav>
      <div className="mx-auto w-full max-w-[1200px] flex-1">{children}</div>
    </div>
  );
}
