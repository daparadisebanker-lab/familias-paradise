import Link from "next/link";

import { cn } from "@/components/ui";
import { STAGE_ATTR, STAGE_LABEL, type Stage } from "@/lib/domain/enums";
import { formatSection } from "@/lib/format";

export interface SwitchSection {
  id: string;
  name: string;
  stage: Stage;
  /** «tutoría», «delegada», «enseña»: how the person stands in it. */
  role?: "tutor" | "delegate" | "teacher";
}

/** The academic loaders' sections (`mySections`: `tutor` true or false) as switch entries. */
export function switchSections(
  sections: readonly { id: string; name: string; stage: Stage; tutor: boolean }[],
): SwitchSection[] {
  return sections.map((s) => ({
    id: s.id,
    name: s.name,
    stage: s.stage,
    role: s.tutor ? "tutor" : "teacher",
  }));
}

const ROLE_WORD = { tutor: "Tutoría", delegate: "Delegada", teacher: "Enseña" } as const;

/**
 * A teacher with more than one section changes world by section (DESIGN_GUIDE «Portal
 * docente»): one link per section (`?seccion=`), each with its stage's mark and name, the
 * current one a night pill inside the switch's paper track (DESIGN_GUIDE §15, component 10), and for readers. Host chrome: the stage appears only
 * as the 10 px mark (a surface, never text). Works without JavaScript. Hidden with one
 * section.
 */
export function SectionSwitch({
  sections,
  current,
  base,
  extra = "",
  className,
}: {
  sections: SwitchSection[];
  current: string | null;
  /** The page the links lead to («/docente/asistencia»). */
  base: string;
  /** More query to keep («&semana=12»). */
  extra?: string;
  className?: string;
}) {
  if (sections.length < 2) return null;
  return (
    <nav aria-label="Secciones" data-section-switch className={cn("pt-2", className)}>
      <ul className="m-0 inline-flex max-w-full list-none flex-wrap gap-1 rounded-panel bg-paper p-1">
        {sections.map((s) => {
          const here = s.id === current;
          return (
            <li key={s.id} data-stage={STAGE_ATTR[s.stage]}>
              <Link
                href={`${base}?seccion=${s.id}${extra}`}
                prefetch={false}
                aria-current={here ? "page" : undefined}
                className={cn(
                  "flex min-h-[48px] items-center gap-3 rounded-pill px-4 py-2 no-underline transition-state",
                  here ? "bg-night text-on-night" : "bg-transparent text-night hover:bg-ground",
                )}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 100"
                  className="block size-3 shrink-0 fill-stage"
                  focusable="false"
                >
                  <path d="M0 0H100V74.7H50V100H0Z" />
                </svg>
                <span className="flex flex-col">
                  <span className="text-[15px] leading-[1.2] font-semibold">
                    {formatSection(s.name)}
                  </span>
                  <span
                    className={cn(
                      "font-mono text-11 leading-[1.4] tracking-[0.06em] uppercase",
                      here ? "text-on-night-muted" : "text-muted",
                    )}
                  >
                    {STAGE_LABEL[s.stage]}
                    {s.role ? ` · ${ROLE_WORD[s.role]}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
