import Link from "next/link";

import { EmptyState, Eyebrow, Record } from "@/components/ui";
import { GoalLegend, GoalPath, GoalWeeks } from "@/components/viz/estudiante/GoalPath";
import { Figure } from "@/components/viz";
import { requireStudent } from "@/lib/auth/guards";
import { MAPA_PROGRESS_LABEL, PDP_LABEL } from "@/lib/domain/enums";
import { requestClock } from "@/lib/request-clock";
import {
  goalPaths,
  loadStudentThread,
  pathRuns,
  pathWeeks,
  studentWindowHref,
} from "@/lib/student/figures";
import { myGoals, PDP_PROMPT } from "@/lib/student/goals";
import { countNoun } from "@/lib/viz";

import { shareGoalAction } from "../actions";
import { ActionForm } from "../ActionForm";

export const metadata = { title: "Mi Mapa" };

/**
 * E9-03 and VISUAL_VISION §6: «Mi Mapa». Each goal is a path across the school weeks so
 * far, with a knot at each week a delivered window spoke of it (the «detrás» row of kind
 * mapa that names the goal). A goal the family sees is a solid line, a private one dashed.
 * The student decides, goal by goal, what the family sees: the database policy decides, not
 * this page. Progress is the tutor's assessment and is read-only here.
 */
export default async function MapaPage() {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  const [goals, thread] = await Promise.all([myGoals(actor), loadStudentThread(actor, now)]);
  const paths = goalPaths(goals, thread.windows);
  const columns = pathWeeks(thread.weeks, thread.today);
  const runs = pathRuns(columns);
  const holiday = columns.some((w) => w.state === "feriado");
  const shared = goals.filter((g) => g.shared_with_family).length;

  return (
    <main className="flex flex-1 flex-col gap-12 pt-8 pb-16 lg:gap-16 lg:pt-12">
      <header className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
        <div className="flex flex-col gap-4">
          <Eyebrow as="h1" className="m-0">
            Mi Mapa Personal
          </Eyebrow>
          <p className="m-0 max-w-[20ch] font-voice text-38 leading-[1.1] font-semibold tracking-[-0.02em] text-balance lg:text-48 lg:leading-[1.05]">
            Usted decide qué metas ve su familia.
          </p>
        </div>
        <dl className="m-0 grid grid-cols-1 gap-3 tablet:grid-cols-2 tablet:gap-8">
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <dt className="flex items-center gap-3 font-medium">
              <svg aria-hidden="true" width="24" height="12" className="block shrink-0">
                <line x1="0" y1="6" x2="24" y2="6" className="stroke-night" strokeWidth={2} />
              </svg>
              Si la comparte
            </dt>
            <dd className="m-0 text-muted">
              La ve su familia en su página. Puede dejar de compartirla cuando quiera.
            </dd>
          </div>
          <div className="flex flex-col gap-2 border-t border-line pt-3">
            <dt className="flex items-center gap-3 font-medium">
              <svg aria-hidden="true" width="24" height="12" className="block shrink-0">
                <line
                  x1="0"
                  y1="6"
                  x2="24"
                  y2="6"
                  className="stroke-night"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                />
              </svg>
              Si no la comparte
            </dt>
            <dd className="m-0 text-muted">
              La ven solo usted y los profesores de su sección. Nadie de su clase la ve.
            </dd>
          </div>
        </dl>
      </header>

      {goals.length === 0 ? (
        <div className="[&>section]:px-0">
          <EmptyState title="Todavía no tiene metas en su Mapa.">
            Las escribe con su tutoría durante el año. Cuando haya una, la verá aquí.
          </EmptyState>
        </div>
      ) : (
        <Figure
          eyebrow="Mi Mapa"
          headingLevel={2}
          caption={`Cada meta es un camino por las semanas del año. Cada marca es una semana en que una ventana suya habló de esa meta. No mide su avance. ${countNoun(shared, "meta compartida", "metas compartidas")} con su familia.`}
        >
          <div className="flex flex-col gap-8">
            <GoalLegend today={thread.today !== null} holiday={holiday} />
            <ul className="m-0 grid list-none grid-cols-1 gap-x-16 gap-y-12 p-0 lg:grid-cols-2">
              {paths.map(({ goal: g, marks }) => (
                <li
                  key={g.id}
                  className="flex min-w-0 flex-col gap-4 border-t border-night pt-4"
                  data-shared={g.shared_with_family || undefined}
                >
                  <div className="flex flex-col gap-2">
                    <Eyebrow as="h3" className="m-0">
                      {PDP_LABEL[g.question]} · {PDP_PROMPT[g.question]}
                    </Eyebrow>
                    <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
                      {g.text}
                    </p>
                  </div>
                  <GoalPath
                    weeks={columns}
                    runs={runs}
                    marked={marks.map((m) => m.week)}
                    today={thread.today}
                    shared={g.shared_with_family}
                  />
                  <p className="sr-only">
                    {marks.length === 0
                      ? "Ninguna ventana habló todavía de esta meta."
                      : `${countNoun(marks.length, "ventana habló", "ventanas hablaron")} de esta meta.`}
                  </p>
                  <GoalWeeks
                    marks={marks}
                    href={studentWindowHref}
                    goalLabel={PDP_LABEL[g.question]}
                  />
                  <Record>Avance según su tutoría: {MAPA_PROGRESS_LABEL[g.progress]}</Record>
                  <div className="flex flex-col gap-3 border-t border-line pt-3 tablet:flex-row tablet:items-center tablet:justify-between tablet:gap-6">
                    <p className="m-0 font-medium">
                      {g.shared_with_family
                        ? "Su familia ve esta meta."
                        : "Su familia no ve esta meta."}
                    </p>
                    <div className="tablet:shrink-0">
                      <ActionForm
                        action={shareGoalAction}
                        hidden={{ goalId: g.id, shared: g.shared_with_family ? "no" : "si" }}
                        label={
                          g.shared_with_family ? "Dejar de compartir" : "Compartir con mi familia"
                        }
                        pendingLabel="Guardando…"
                        context={`: ${PDP_PROMPT[g.question]}`}
                        variant="secondary"
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Figure>
      )}

      <p className="m-0 flex flex-col gap-1 border-t border-line pt-4">
        <Link
          href="/estudiante/ascend"
          className="flex min-h-[48px] items-center self-start text-[15px] font-medium underline underline-offset-4"
        >
          Mi camino en Paradise Ascend
        </Link>
        <span className="text-14 text-muted">
          Lo que viene después del colegio: qué estudiar, dónde y cómo postular.
        </span>
      </p>
    </main>
  );
}
