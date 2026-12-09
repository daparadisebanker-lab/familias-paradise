import { EmptyState, Eyebrow, Record } from "@/components/ui";
import { requireStudent } from "@/lib/auth/guards";
import { MAPA_PROGRESS_LABEL } from "@/lib/domain/enums";
import { myGoals, PDP_PROMPT } from "@/lib/student/goals";

import { shareGoalAction } from "../actions";
import { ActionForm } from "../ActionForm";

export const metadata = { title: "Mapa Personal" };

/**
 * E9-03: the student decides, goal by goal, what the family sees. The family (and, later,
 * the assistant) read a goal only when shared_with_family is true: the database policy
 * decides, not this page. Progress is the tutor's assessment and is read-only here.
 */
export default async function MapaPage() {
  const actor = await requireStudent();
  const goals = await myGoals(actor);
  return (
    <main className="flex flex-1 flex-col pb-12">
      <div className="flex flex-col gap-4 px-6 pt-8">
        <Eyebrow as="h1">Mapa Personal</Eyebrow>
        <p className="m-0 font-voice text-38 leading-[1.1] font-semibold tracking-[-0.02em]">
          Usted decide qué metas ve su familia.
        </p>
        <dl className="m-0 flex flex-col gap-3">
          <div className="flex flex-col gap-1 border-t border-line pt-3">
            <dt className="font-medium">Si la comparte</dt>
            <dd className="m-0 text-muted">
              La ve su familia en su página. Puede dejar de compartirla cuando quiera.
            </dd>
          </div>
          <div className="flex flex-col gap-1 border-t border-line pt-3">
            <dt className="font-medium">Si no la comparte</dt>
            <dd className="m-0 text-muted">
              La ven solo usted y los profesores de su sección. Nadie de su clase la ve.
            </dd>
          </div>
        </dl>
      </div>
      {goals.length === 0 ? (
        <EmptyState title="Todavía no tiene metas en su Mapa.">
          Las escribe con su tutoría durante el año. Cuando haya una, la verá aquí.
        </EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-12 p-0 px-6 pt-12">
          {goals.map((g) => (
            <li key={g.id} className="flex flex-col gap-4">
              <Eyebrow as="h2">{PDP_PROMPT[g.question]}</Eyebrow>
              <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
                {g.text}
              </p>
              <Record>Avance según su tutoría: {MAPA_PROGRESS_LABEL[g.progress]}</Record>
              <div className="flex flex-col gap-3 border-t border-line pt-3">
                <p className="m-0 font-medium">
                  {g.shared_with_family
                    ? "Su familia ve esta meta."
                    : "Su familia no ve esta meta."}
                </p>
                <ActionForm
                  action={shareGoalAction}
                  hidden={{ goalId: g.id, shared: g.shared_with_family ? "no" : "si" }}
                  label={g.shared_with_family ? "Dejar de compartir" : "Compartir con mi familia"}
                  pendingLabel="Guardando…"
                  context={`: ${PDP_PROMPT[g.question]}`}
                  variant="secondary"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
