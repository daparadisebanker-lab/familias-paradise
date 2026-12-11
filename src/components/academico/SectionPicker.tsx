import Link from "next/link";

import { cn } from "@/components/ui";
import type { StaffSection } from "@/lib/academics/attendance";
import { formatSection } from "@/lib/format";

/**
 * The teacher's sections as links (`?seccion=`), the current one marked. Hidden when the
 * teacher works in one section only. Works without JavaScript.
 */
export function SectionPicker({
  sections,
  current,
  base,
}: {
  sections: StaffSection[];
  current: string | null;
  base: string;
}) {
  if (sections.length < 2) return null;
  return (
    <nav aria-label="Sección" className="pt-2">
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {sections.map((s) => {
          const here = s.id === current;
          return (
            <li key={s.id}>
              <Link
                href={`${base}?seccion=${s.id}`}
                prefetch={false}
                aria-current={here ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] items-center rounded-pill border px-4 text-[15px] font-medium no-underline transition-state",
                  here
                    ? "border-night bg-night text-on-night"
                    : "border-line text-night hover:border-night",
                )}
              >
                {formatSection(s.name)}
                {s.tutor ? <span className="sr-only"> (su tutoría)</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
