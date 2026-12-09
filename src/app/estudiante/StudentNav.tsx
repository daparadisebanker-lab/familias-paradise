"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/components/ui";

/** Three places, in plain words. The current one is underlined and marked for readers. */
export function StudentNav({ mapaLabel }: { mapaLabel: string }) {
  const path = usePathname();
  const items = [
    { href: "/estudiante", label: "Esta semana" },
    { href: "/estudiante/ventanas", label: "Mis ventanas" },
    { href: "/estudiante/mapa", label: mapaLabel },
  ];
  return (
    <nav aria-label="Secciones" className="border-b border-line px-6">
      <ul className="m-0 flex list-none flex-wrap gap-x-6 p-0">
        {items.map((item) => {
          const current =
            item.href === "/estudiante" ? path === "/estudiante" : path.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] items-center text-[15px] font-medium underline-offset-[6px]",
                  current ? "underline decoration-2" : "text-muted hover:text-night",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
