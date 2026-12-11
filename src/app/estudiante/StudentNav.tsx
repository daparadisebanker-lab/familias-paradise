"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { StageIcon, type StageIconName } from "@/components/stage/icons/StageIcon";
import { cn } from "@/components/ui";

/**
 * Five places, in plain words, as the tiles of the student's Global Secondary world: each
 * with its stage icon; the current one is the inverted tile and is marked for readers.
 */
export function StudentNav({ mapaLabel }: { mapaLabel: string }) {
  const path = usePathname();
  const items: { href: string; label: string; icon: StageIconName }[] = [
    { href: "/estudiante", label: "Esta semana", icon: "borrador" },
    { href: "/estudiante/ventanas", label: "Mi hilo", icon: "hilo" },
    { href: "/estudiante/mapa", label: mapaLabel, icon: "mapa" },
    { href: "/estudiante/aprendizajes", label: "Aprendizajes", icon: "aprendizajes" },
    { href: "/estudiante/ascend", label: "Ascend", icon: "ascend" },
  ];
  return (
    <nav aria-label="Secciones" data-student-nav>
      <ul className="m-0 grid list-none grid-cols-2 gap-1 p-0 tablet:grid-cols-5">
        {items.map((item, i) => {
          const current =
            item.href === "/estudiante" ? path === "/estudiante" : path.startsWith(item.href);
          return (
            <li
              key={item.href}
              className={cn("flex min-w-0", i === 0 && "col-span-2 tablet:col-span-1")}
            >
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className="fp-navtile flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-pill px-3 py-2 text-[15px] leading-[1.3] font-medium no-underline transition-state"
              >
                <StageIcon
                  name={item.icon}
                  stage="global_secondary"
                  size={20}
                  className="shrink-0"
                />
                <span className="min-w-0">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
