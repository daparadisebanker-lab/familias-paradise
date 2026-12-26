import { useId } from "react";

import { SubjectIcon, SubjectPattern } from "@/components/silabos/SubjectArt";
import { activitySourceLine, activityYear } from "@/lib/calendar/activities";
import { STAGE_ATTR, type Stage } from "@/lib/domain/enums";
import { tieShortWords } from "@/lib/format";

import { Record } from "../ui/Eyebrow";
import { cn } from "../ui/cn";

/**
 * The school's 2027 activities (src/lib/calendar/activities.ts), which have no dates, so they
 * are never drawn on a day. One card per theme, with its own drawing; each activity is named
 * once and says which of the family's children it is for. A shelf to swipe on a phone, a grid
 * from 640 px of its container. The exams always carry the exam centre's sentence.
 */
export function ActivityYear({
  kids,
  title,
  className,
}: {
  /** The family's children. With one, no names are written. */
  kids: readonly { firstName: string; stage: Stage }[];
  /** Left out where the page already has its own heading. */
  title?: string;
  className?: string;
}) {
  const id = useId();
  const themes = activityYear(kids);
  if (themes.length === 0) return null;
  const several = kids.length > 1;
  const Name = title ? "h3" : "h4";
  return (
    <section
      aria-labelledby={title ? id : undefined}
      aria-label={title ? undefined : "Actividades del año"}
      data-activities
      className={cn("@container flex min-w-0 flex-col gap-6", className)}
    >
      {title ? (
        <div className="flex flex-col gap-2">
          <h2 id={id} className="m-0 font-voice text-38 leading-[1.05] font-semibold">
            {title}
          </h2>
          <p className="m-0 max-w-[56ch] text-muted">
            {tieShortWords("Cuando el colegio fije una fecha, aparecerá en su calendario.")}
          </p>
        </div>
      ) : null}
      <ul
        tabIndex={0}
        aria-label="Actividades por tema"
        className="-mx-6 my-0 flex snap-x snap-mandatory scroll-px-6 [scrollbar-width:none] list-none gap-3 overflow-x-auto overscroll-x-contain px-6 pt-1 pb-8 @min-[640px]:mx-0 @min-[640px]:grid @min-[640px]:grid-cols-6 @min-[640px]:gap-4 @min-[640px]:overflow-visible @min-[640px]:p-0"
      >
        {themes.map((t, i) => (
          <li
            key={t.key}
            data-activity-theme={t.key}
            className={cn(
              "flex w-[280px] shrink-0 snap-start flex-col overflow-hidden rounded-panel surface-paper @min-[640px]:col-span-3 @min-[640px]:w-auto",
              // Five cards stand three over two; a last odd one takes the whole row.
              themes.length === 5 && i < 3 && "@min-[960px]:col-span-2",
              themes.length === 5 && i === 4 && "@max-[960px]:@min-[640px]:col-span-6",
              themes.length % 3 === 0 && "@min-[960px]:col-span-2",
            )}
          >
            <div className="relative flex h-[112px] flex-col justify-between overflow-hidden border-b border-line p-4">
              {/* The drawing stays to the right and fades out before the title. */}
              <div className="absolute inset-y-0 right-0 w-[240px] [mask-image:linear-gradient(to_right,transparent_20%,black)]">
                <SubjectPattern area={t.mark} className="opacity-20" />
              </div>
              <SubjectIcon area={t.mark} size={32} />
              <Name className="relative m-0 font-voice text-30 leading-[1] font-semibold">
                {t.title}
              </Name>
            </div>
            <ul className="m-0 flex list-none flex-col gap-4 p-4">
              {t.activities.map(({ activity: a, children: whose }) => (
                <li key={a.n} data-activity={a.n} className="flex min-w-0 flex-col gap-1">
                  <span className="leading-[1.3] font-medium">{a.name}</span>
                  {a.yearly ? null : <span className="text-14 text-muted">{a.frequency}</span>}
                  {several ? (
                    <span className="flex flex-wrap gap-x-3 gap-y-1">
                      {whose.map((c) => (
                        <span
                          key={c.firstName}
                          data-stage={STAGE_ATTR[c.stage]}
                          className="inline-flex items-center gap-1 text-14 text-muted"
                        >
                          <span aria-hidden="true" className="size-2 rounded-mark bg-stage" />
                          {c.firstName}
                        </span>
                      ))}
                    </span>
                  ) : null}
                  {a.note ? (
                    <span className="text-14 leading-[1.4] text-pretty text-muted">{a.note}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <Record>Una vez al año, salvo donde se indica · {activitySourceLine("familia")}</Record>
    </section>
  );
}
