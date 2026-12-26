import Link from "next/link";

import { StageIcon } from "@/components/stage/icons/StageIcon";
import { cn } from "@/components/ui";

import type { NavItem } from "./staff-nav";

/**
 * The portal's modules as a grid of icons (DESIGN_GUIDE §16): on a phone, where the side rail
 * does not exist, a home page still shows the whole management space at a glance. The same
 * list as the navigation, so a new module appears in both.
 */
export function ModuleGrid({
  items,
  className,
}: {
  items: readonly NavItem[];
  className?: string;
}) {
  return (
    <nav aria-label="Módulos" data-module-grid className={cn("tablet:hidden", className)}>
      <p aria-hidden="true" className="m-0 pb-3 text-14 font-semibold text-muted">
        Módulos
      </p>
      <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
        {items.map((n) => (
          <li key={n.href} className="flex min-w-0">
            <Link
              href={n.href}
              prefetch={false}
              className="flex min-h-[96px] w-full min-w-0 flex-col items-center justify-center gap-2 rounded-block surface-paper px-1 py-3 text-center text-12 leading-[1.2] font-medium text-night no-underline active:bg-ground"
            >
              {n.icon ? <StageIcon name={n.icon} stage="host" size={24} /> : null}
              <span className="max-w-full">{n.short ?? n.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
