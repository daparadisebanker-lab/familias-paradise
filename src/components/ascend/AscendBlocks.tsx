import { Eyebrow } from "@/components/ui";
import { cn } from "@/components/ui";
import {
  ASCEND_ROUTE_IN,
  ASCEND_ROUTE_LABEL,
  formatRecordDate,
  gradeWord,
} from "@/lib/ascend/model";
import type { AscendPath } from "@/lib/ascend/path";
import { countNoun } from "@/lib/viz";

import { DecisionMark, QuestionMark } from "../viz/ascend/AscendPath";

/**
 * The words around the Ascend figure, shared by the student, family and tutor screens.
 * Server components; whole numbers only, routes always in the same order (Tacna, another
 * city of Peru, abroad) and never ranked.
 */

/** «Lo que sigue»: the next step on the path, and for the family what they can do. */
export function AscendNext({
  path,
  audience,
  className,
}: {
  path: AscendPath;
  audience: "estudiante" | "familia" | "docente";
  className?: string;
}) {
  const next = path.next;
  return (
    <section className={cn("flex flex-col gap-3 border-t border-night pt-3", className)}>
      <Eyebrow as="h2" className="m-0">
        Lo que sigue
      </Eyebrow>
      {next ? (
        <>
          <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
            {next.step.title}
          </p>
          <p className="m-0 font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase">
            Paso {next.step.position} de {path.columns.length} · {gradeWord(next.step.grade)} de
            secundaria
          </p>
          <p className="m-0 max-w-[60ch]">{next.step.description}</p>
          {audience === "familia" && next.step.familyLine ? (
            <p className="m-0 max-w-[60ch] border-l-2 border-stage pl-3">
              <span className="font-medium">Lo que puede hacer usted: </span>
              {next.step.familyLine}
            </p>
          ) : null}
        </>
      ) : (
        <p className="m-0 max-w-[60ch]">
          Todos los pasos del camino tienen algo registrado. La tutoría sigue disponible para
          conversar.
        </p>
      )}
    </section>
  );
}

/** The three routes side by side, equal: what was explored and what was decided. */
export function AscendRoutes({
  path,
  name,
  audience,
  headingLevel = 2,
  className,
}: {
  path: AscendPath;
  name: string;
  audience: "estudiante" | "familia" | "docente";
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const who = audience === "estudiante" ? "usted" : name;
  return (
    <section className={cn("flex flex-col gap-6", className)}>
      <div className="flex flex-col gap-2">
        <Eyebrow as={H} className="m-0">
          Las tres rutas
        </Eyebrow>
        <p className="m-0 max-w-[60ch] text-muted">
          Paradise Ascend no ordena las rutas ni empuja hacia ninguna: ayuda a decidir. Las tres
          valen igual.
        </p>
      </div>
      <ul className="m-0 grid list-none grid-cols-1 gap-6 p-0 tablet:grid-cols-3 tablet:gap-8">
        {path.routes.map((r) => (
          <li key={r.route} className="flex min-w-0 flex-col gap-3 border-t border-line pt-3">
            <h3 className="m-0 font-voice text-24 leading-[1.2] font-semibold">
              {ASCEND_ROUTE_LABEL[r.route]}
            </h3>
            <p className="m-0 text-14 text-muted">
              {r.explored === 0
                ? `Sin registros todavía ${ASCEND_ROUTE_IN[r.route]}.`
                : `${countNoun(r.explored, "registro", "registros")} sobre esta ruta.`}
            </p>
            {r.decisions.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {r.decisions.map((d) => (
                  <li key={d.id} className="flex gap-3">
                    <span className="flex w-3 shrink-0 justify-center pt-1">
                      <DecisionMark />
                    </span>
                    <span className="flex flex-col gap-1">
                      <span className="font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase">
                        {audience === "estudiante" ? "Su decisión" : `Decisión de ${who}`} ·{" "}
                        {formatRecordDate(d.on)}
                      </span>
                      <span className="font-voice text-20 leading-[1.25] font-semibold">
                        {d.note}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Open questions, newest first, and the line that being undecided is the normal state. */
export function AscendQuestions({
  path,
  audience,
  className,
}: {
  path: AscendPath;
  audience: "estudiante" | "familia" | "docente";
  className?: string;
}) {
  const undecided = !path.decided;
  if (path.questions.length === 0 && !undecided) return null;
  return (
    <section className={cn("flex flex-col gap-4", className)}>
      <Eyebrow as="h2" className="m-0">
        {path.questions.length > 0 ? "Preguntas abiertas" : "Todavía sin decidir"}
      </Eyebrow>
      {undecided ? (
        <p className="m-0 max-w-[48ch] font-voice text-24 leading-[1.25] font-semibold">
          {audience === "estudiante"
            ? "Todavía no ha decidido, y está bien."
            : "Todavía no hay una decisión, y está bien."}{" "}
          Es lo normal a los 14 o 15 años. Por eso la ruta empieza explorando, no eligiendo.
        </p>
      ) : null}
      {path.questions.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {path.questions.map((q) => (
            <li key={q.id} className="flex gap-3">
              <span className="flex w-3 shrink-0 justify-center pt-1">
                <QuestionMark />
              </span>
              <span className="flex flex-col gap-1">
                <span className="font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase">
                  {formatRecordDate(q.on)}
                  {q.route ? ` · ${ASCEND_ROUTE_LABEL[q.route]}` : null}
                </span>
                <span className="font-voice text-20 leading-[1.25] italic">{q.note}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
