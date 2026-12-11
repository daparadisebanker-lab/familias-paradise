import { useId } from "react";

import { activitySourceLine, type SchoolActivity } from "@/lib/calendar/activities";
import type { SourceAudience } from "@/lib/calendar/types";
import { STAGE_LABEL, type Stage } from "@/lib/domain/enums";
import { tieShortWords } from "@/lib/format";

import { Eyebrow, Record } from "../ui/Eyebrow";
import { cn } from "../ui/cn";

/**
 * «Actividades del colegio»: the school's 2027 plan (src/lib/calendar/activities.ts), which
 * has no dates. So these are never drawn on a day: a list by stage, each activity with how
 * often it happens, and the source line for who is reading. Server components.
 */

/** The sentences that must go with an activity whenever it is named (the exams' centre). */
function Notes({ activities }: { activities: readonly SchoolActivity[] }) {
  const notes = activities.filter((a) => a.note);
  if (notes.length === 0) return null;
  return (
    <>
      {notes.map((a) => (
        <p key={a.n} className="m-0 max-w-[60ch] text-14 leading-[1.45] text-pretty text-muted">
          {a.name}: {a.note!.charAt(0).toLowerCase()}
          {a.note!.slice(1)}
        </p>
      ))}
    </>
  );
}

/**
 * The full list, one column per stage: each activity's name, its area and how often it
 * happens. For the calendar gallery and, later, Comunidad.
 */
export function ActivityList({
  groups,
  audience,
  headingLevel = 2,
  className,
}: {
  groups: readonly { stage: Stage; activities: readonly SchoolActivity[] }[];
  audience: SourceAudience;
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = `h${headingLevel}` as const;
  const Sub = `h${headingLevel + 1}` as "h3" | "h4";
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn("@container flex min-w-0 flex-col gap-6", className)}
    >
      <div className="flex flex-col gap-2">
        <Eyebrow as={Heading} className="m-0">
          <span id={id}>Actividades del colegio · 2027</span>
        </Eyebrow>
        <p className="m-0 max-w-[60ch] text-muted">
          {tieShortWords(
            "El plan del año dice qué actividades hay y cada cuánto, todavía sin fechas. Cuando el colegio dé una fecha, aparecerá en el calendario.",
          )}
        </p>
      </div>
      <div
        className={cn(
          "grid grid-cols-1 gap-x-8 gap-y-12",
          groups.length >= 2 && "@min-[720px]:grid-cols-2",
          groups.length >= 3 && "@min-[1040px]:grid-cols-3",
        )}
      >
        {groups.map((g) => (
          <div key={g.stage} className="flex min-w-0 flex-col gap-3">
            <Sub className="m-0 font-voice text-24 leading-[1.2] font-semibold">
              {STAGE_LABEL[g.stage]}
            </Sub>
            <ul className="m-0 flex list-none flex-col p-0">
              {g.activities.map((a) => (
                <li
                  key={a.n}
                  data-activity={a.n}
                  className="flex min-w-0 flex-col gap-1 border-t border-line py-3"
                >
                  <span className="font-medium">{a.name}</span>
                  <Record>
                    {a.area} · {a.frequency}
                  </Record>
                  {a.note ? <span className="text-14 text-muted">{a.note}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Record>{activitySourceLine(audience)}</Record>
    </section>
  );
}

/**
 * The compact form, for the family Inicio under «Próximo Momento»: per child's stage, the
 * activities as one short run of names (side by side from 880 px of container, under the
 * children's columns); the frequency said only where it is not yearly.
 * Always for families: the generic source line.
 */
export function ActivityStrip({
  groups,
  className,
}: {
  /** One per stage the family's children are in, with the children's first names. */
  groups: readonly { stage: Stage; names: string[]; activities: readonly SchoolActivity[] }[];
  className?: string;
}) {
  const id = useId();
  if (groups.length === 0) return null;
  const several = groups.length > 1;
  return (
    <section
      aria-labelledby={id}
      data-activities
      className={cn("@container flex min-w-0 flex-col gap-4", className)}
    >
      <Eyebrow as="h2" className="m-0">
        <span id={id}>Actividades del colegio en 2027</span>
      </Eyebrow>
      <div
        className={cn(
          "flex flex-col gap-6",
          several &&
            groups.length === 2 &&
            "@min-[880px]:grid @min-[880px]:grid-cols-2 @min-[880px]:gap-12",
          several &&
            groups.length > 2 &&
            "@min-[880px]:grid @min-[880px]:grid-cols-3 @min-[880px]:gap-12",
        )}
      >
        {groups.map((g) => (
          <div
            key={g.stage}
            data-activities-stage={g.stage}
            className="flex min-w-0 flex-col gap-2"
          >
            <Record>
              {STAGE_LABEL[g.stage]}
              {several ? ` · ${joinNames(g.names)}` : null}
            </Record>
            <ul className="m-0 flex list-none flex-wrap p-0 text-14 leading-[1.6]">
              {g.activities.map((a, i) => (
                <li key={a.n} className="min-w-0">
                  {a.name}
                  {a.yearly ? null : (
                    <span className="text-muted"> ({a.frequency.toLowerCase()})</span>
                  )}
                  {i < g.activities.length - 1 ? (
                    <span aria-hidden="true" className="px-2 text-muted">
                      ·
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Notes
        activities={[...new Map(groups.flatMap((g) => g.activities).map((a) => [a.n, a])).values()]}
      />
      <p className="m-0 text-14 text-muted">
        {tieShortWords("Una vez al año, salvo donde se indica. Todavía sin fechas.")}
      </p>
      <Record>{activitySourceLine("familia")}</Record>
    </section>
  );
}

/** «Valentina», «Valentina y Mateo», «Ana, Luis y Mateo». */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
}
