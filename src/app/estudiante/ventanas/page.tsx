import Link from "next/link";

import { WindowRecord } from "@/components/student/WindowRecord";
import { EmptyState, Eyebrow, Record } from "@/components/ui";
import {
  Figure,
  QuestionTally,
  Tally,
  THREAD_LEGEND,
  YearThread,
  type LegendItem,
} from "@/components/viz";
import { requireStudent } from "@/lib/auth/guards";
import { PDP_LABEL, PDP_QUESTIONS } from "@/lib/domain/enums";
import { formatWeekLabel, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { loadStudentThread, studentKnots, threadCounts } from "@/lib/student/figures";
import { loadStudentHome } from "@/lib/student/submissions";
import { countNoun } from "@/lib/viz";

import { PROGRESS_SHORT } from "../progress";

export const metadata = { title: "Mi hilo" };

/**
 * E9-01 and VISUAL_VISION §6: «Mi hilo», the student's own delivered windows as their
 * thread. RLS returns only their own and only once delivered; no one else's window can
 * appear here. Under 600 px the vertical thread is the list (each row opens the window);
 * from 600 px the thread runs across and the windows are read under it.
 */
export default async function MyThreadPage() {
  const actor = await requireStudent();
  const now = (await requestClock()).now();
  const [thread, home] = await Promise.all([
    loadStudentThread(actor, now),
    loadStudentHome(actor, now),
  ]);
  const { windows, weeks, today } = thread;
  const counts = threadCounts(windows);
  const knots = studentKnots(windows);
  const hard = windows.some((w) => w.variant === "dificil");
  const holiday = weeks.some((w) => w.state === "feriado");
  // The legend lists only the marks this thread draws (no casa: replies are the family's).
  const legend: LegendItem[] = THREAD_LEGEND.filter(
    (l) =>
      l.mark !== "casa" &&
      (l.mark !== "open-knot" || hard) &&
      (l.mark !== "feriado" || holiday) &&
      ((l.mark !== "hoy" && l.mark !== "por-venir") || today !== null),
  );
  const newestFirst = [...windows].reverse();
  const week = home.week;

  return (
    <main className="flex flex-1 flex-col gap-12 pt-8 pb-16 lg:gap-16 lg:pt-12">
      <header className="flex flex-col gap-6 tablet:flex-row tablet:items-end tablet:justify-between tablet:gap-12">
        <div className="flex flex-col gap-2">
          <Eyebrow as="h1" className="m-0">
            Mi hilo
          </Eyebrow>
          <p className="m-0 max-w-[24ch] font-voice text-38 leading-[1.05] font-semibold tracking-[-0.02em] text-balance lg:text-48">
            {windows.length === 0
              ? "Su hilo empieza con su primera ventana."
              : `${numberWord(counts.total, true)} ${counts.total === 1 ? "ventana llegó" : "ventanas llegaron"} a su familia.`}
          </p>
        </div>
        {week && !week.is_holiday ? (
          <Link
            href="/estudiante"
            className="flex min-h-[56px] shrink-0 flex-col justify-center gap-1 border-t border-line pt-3 no-underline transition-state hover:text-stage-deep tablet:min-w-[240px]"
          >
            <Record>{formatWeekLabel(week)} · Esta semana</Record>
            <span className="text-[15px] font-medium underline underline-offset-4">
              {PROGRESS_SHORT[home.progress]}
            </span>
          </Link>
        ) : null}
      </header>

      {windows.length === 0 ? (
        <div className="[&>section]:px-0">
          <EmptyState title="Todavía no hay ventanas entregadas.">
            Cuando su primera ventana llegue a su familia, la verá aquí, en su semana.
          </EmptyState>
        </div>
      ) : (
        <div className="@container flex min-w-0 flex-col gap-12 lg:gap-16">
          <Figure
            eyebrow="Su año, semana a semana"
            headingLevel={2}
            caption={`Cada nudo es una ventana que llegó a su familia, en la pregunta de la que habló. ${counts.mine === counts.total ? "Todas las escribió usted." : `${numberWord(counts.mine, true)} las escribió usted.`} No es una calificación.`}
            legend={legend}
            source={`Ventanas entregadas · ${countNoun(counts.mine, "escrita", "escritas")} por usted`}
          >
            <YearThread
              weeks={weeks}
              knots={knots}
              today={today}
              order="newest-first"
              casa={false}
              label={`Sus ventanas: ${countNoun(counts.total, "ventana", "ventanas")}`}
            />
          </Figure>

          <div className="grid min-w-0 grid-cols-1 gap-12 lg:gap-16 @min-[600px]:grid-cols-2 @min-[600px]:gap-8">
            <Figure
              eyebrow="Las cuatro preguntas"
              headingLevel={2}
              caption="De cuál de las cuatro preguntas habló cada ventana. Cuenta ventanas; no es una calificación."
              table={{
                caption: "Ventanas por pregunta",
                columns: ["Pregunta", "Ventanas"],
                rows: PDP_QUESTIONS.map((q) => [PDP_LABEL[q], counts.questions[q]]),
              }}
            >
              <QuestionTally counts={counts.questions} label="Ventanas por pregunta" />
            </Figure>
            {counts.behind.length > 0 ? (
              <Figure
                eyebrow="Lo que hay detrás"
                headingLevel={2}
                caption="Con qué se conectó cada ventana: lo que aprendió, su Mapa Personal, un valor, Paradise Ascend. Cuenta filas; no mide a nadie."
              >
                <Tally
                  items={counts.behind}
                  unit={{ one: "conexión", other: "conexiones" }}
                  label="Conexiones de sus ventanas"
                />
              </Figure>
            ) : null}
          </div>

          {/* From 600 px the thread runs across: the windows are read here. Under 600 px the
              vertical thread above is the list, and each row opens its window. */}
          <section aria-labelledby="leer" className="hidden flex-col gap-8 @min-[600px]:flex">
            <Eyebrow as="h2" className="m-0">
              <span id="leer">Sus ventanas, de la más reciente</span>
            </Eyebrow>
            <ol className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-12 p-0 lg:gap-x-16 @min-[640px]:grid-cols-2">
              {newestFirst.map((w) => (
                <li key={w.id} className="min-w-0">
                  <WindowRecord w={w} heading="h3" />
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </main>
  );
}
