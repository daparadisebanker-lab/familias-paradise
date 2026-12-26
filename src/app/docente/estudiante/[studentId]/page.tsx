import { notFound } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";

import { StaffPageHead } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { ButtonLink, Eyebrow, Record, TextLink, cn } from "@/components/ui";
import {
  CasaMark,
  Figure,
  Knot,
  QuestionTally,
  StateMark,
  THREAD_LEGEND,
  YearThread,
} from "@/components/viz";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { PDP_LABEL, STAGE_LABEL } from "@/lib/domain/enums";
import { formatDateTime, formatSection, NBSP, numberWord } from "@/lib/format";
import {
  loadStudentYear,
  telarHref,
  weekState,
  type StudentYear,
  type YearWindow,
} from "@/lib/review/figures";
import { requestClock } from "@/lib/request-clock";
import { tallyByQuestion, threadKnots, weekAxis } from "@/lib/viz";

import { TutorAscend } from "./TutorAscend";

export const metadata = { title: "El año de un estudiante" };

/**
 * One row of the telar, opened (VISUAL_VISION §6): a student's year as the hilo, what the
 * four questions have touched, and every window that reached the family with what the
 * family answered. For the tutor and the teachers of the student's section only (RLS); any
 * other id is a 404, as for an id that does not exist.
 */
export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const { studentId } = await params;
  const now = (await requestClock()).now();
  const year = await loadStudentYear(actor, studentId, now);
  if (!year) notFound();
  return (
    <StudentYearView
      year={year}
      ascend={<TutorAscend actor={actor} studentId={studentId} now={now} />}
    />
  );
}

function ThisWeek({ year }: { year: StudentYear }) {
  const { section, week, current, student } = year;
  if (week.isHoliday) return null;
  const st = weekState(current);
  const missing = st.state === "sin_momento" && !current.absent;
  const canReview = section.role !== "teacher";
  const action =
    missing && week.captureOpen
      ? { href: telarHref.capture(section.id, student.id), label: "Grabar su momento" }
      : canReview
        ? {
            href: telarHref.review(section.id, student.id, week.id),
            label: "Ver su Momento en la revisión",
          }
        : null;
  return (
    <section aria-labelledby="semana" className="flex flex-col gap-4">
      <Eyebrow as="h2">
        <span id="semana">
          Esta semana · semana{NBSP}
          {week.number}
        </span>
      </Eyebrow>
      <p className="m-0 flex items-center gap-3 text-16">
        <StateMark state={st.state} />
        {st.words}.
      </p>
      {action ? (
        <ButtonLink href={action.href} variant="secondary" prefetch={false} className="self-start">
          {action.label}
        </ButtonLink>
      ) : null}
    </section>
  );
}

function WindowItem({ w }: { w: YearWindow }) {
  return (
    <li
      id={`semana-${w.week}`}
      className="flex scroll-mt-6 flex-col gap-3 border-t border-line py-6 target:bg-paper"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Knot variant={w.variant} size={10} />
        <Record>
          {w.weekLabel}
          {w.variant === "dificil" ? " · Semana difícil" : ""}
          {w.pdp ? ` · ${PDP_LABEL[w.pdp]}` : ""}
        </Record>
      </div>
      <p className="m-0 font-voice text-24 leading-[1.25] font-semibold">{w.moment}</p>
      {w.question ? (
        <p className="m-0 text-14 text-muted">
          La pregunta para casa:{" "}
          <span className="font-voice text-20 text-night italic">{w.question}</span>
        </p>
      ) : null}
      {w.replies.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0 pt-1">
          {w.replies.map((r) => (
            <li key={r.id} className="flex flex-col gap-1 rounded-block surface-paper p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <CasaMark />
                <Record>
                  {r.guardianName ? `${r.guardianName} respondió` : "Su familia respondió"} ·{" "}
                  {formatDateTime(r.createdAt)} · {r.acknowledgedAt ? "Leída" : "Por leer"}
                </Record>
              </div>
              {r.text ? (
                <p className="m-0 font-voice text-20 leading-[1.3] italic">«{r.text}»</p>
              ) : null}
              {!r.text && r.hasAudio ? (
                r.transcript ? (
                  <p className="m-0 font-voice text-20 leading-[1.3] italic">
                    <span className="sr-only">Nota de voz, transcrita: </span>«{r.transcript}»
                  </p>
                ) : (
                  <p className="m-0 text-14 text-muted">Una nota de voz, por transcribir.</p>
                )
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function StudentYearView({ year, ascend }: { year: StudentYear; ascend?: ReactNode }) {
  const { student, section, windows } = year;
  const today = year.week.number;
  const weeks = weekAxis(year.weeks, today);
  const knots = threadKnots(
    windows.map((w) => ({
      id: w.id,
      week: { number: w.week },
      pdp: w.pdp,
      moment: w.moment,
      variant: w.variant,
    })),
    {
      href: (id) => `#semana-${windows.find((w) => w.id === id)!.week}`,
      replied: windows.filter((w) => w.replied).map((w) => w.id),
    },
  );
  const counts = tallyByQuestion(windows);
  const n = windows.length;
  const replied = windows.filter((w) => w.replied).length;
  const unread = windows.some((w) => w.replies.some((r) => !r.acknowledgedAt));
  const legend = THREAD_LEGEND.filter(
    (l) =>
      (l.mark !== "open-knot" || windows.some((w) => w.variant === "dificil")) &&
      (l.mark !== "casa" || replied > 0) &&
      (l.mark !== "feriado" || weeks.some((w) => w.state === "feriado")),
  );
  const many = n === 1 ? "un Momento" : `${numberWord(n)} Momentos`;

  return (
    <main className={cn("flex flex-col gap-8 pt-6 pb-16 lg:pt-8", STAFF_GUTTER)}>
      <TextLink
        href={`/docente/panel?seccion=${section.id}`}
        prefetch={false}
        className="inline-flex min-h-[44px] items-center self-start text-[15px]"
      >
        El telar de {formatSection(section.name)}
      </TextLink>
      <StaffPageHead
        icon="hilo"
        eyebrow={
          <>
            {formatSection(section.name)} · {STAGE_LABEL[student.stage]} · {year.schoolYear}
          </>
        }
        title={student.shortName}
        titleClassName="text-48 leading-[1.02] tracking-[-0.02em] tablet:text-60"
        lead="Los Momentos que llegaron a su familia este año y lo que su familia respondió. Lo que se ha mirado, no una calificación."
        meet={{
          icon: "hilo",
          words:
            "Su familia recibió cada uno de estos Momentos; lo que respondió está debajo de cada uno",
          stage: student.stage,
        }}
      />

      <SectionFrame
        stage={student.stage}
        section={section.name}
        role={section.role}
        detail={`Semana ${today}`}
        counts={[
          { icon: "momento", text: n === 1 ? "1 Momento este año" : `${n} Momentos este año` },
          {
            icon: "respuesta",
            text: replied === 1 ? "1 con respuesta" : `${replied} con respuesta`,
          },
        ]}
      >
        <Figure
          eyebrow={`El hilo de ${student.firstName}`}
          headingLevel={2}
          lead={n === 0 ? "Todavía ningún Momento." : `${many[0]!.toUpperCase()}${many.slice(1)}.`}
          caption="Cada Momento es un nudo sobre la pregunta de la que habló; la casa, cuando su familia respondió. Cada nudo lleva a su Momento, más abajo. No es una calificación."
          legend={legend}
          source={`Momentos entregados · su familia respondió a ${replied === 1 ? "uno" : numberWord(replied)}`}
        >
          {/* --cols and the container let the mini's knots shrink with the strip (globals.css
            sizes them from both; the thread itself does not set them on its root). */}
          <div
            className="@container tablet:hidden"
            style={{ "--cols": weeks.length } as CSSProperties}
          >
            <YearThread
              weeks={weeks}
              knots={knots.map((k) => ({ ...k, href: undefined }))}
              today={today}
              size="mini"
              href="#ventanas"
              label={`Ir a los Momentos de ${student.firstName}`}
            />
          </div>
          <div className="hidden tablet:block">
            <YearThread
              weeks={weeks}
              knots={knots}
              today={today}
              orientation="horizontal"
              label={`Momentos de ${student.firstName} en ${year.schoolYear}`}
            />
          </div>
        </Figure>

        <div className="grid gap-12 tablet:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] tablet:gap-8 lg:gap-12">
          <div className="flex min-w-0 flex-col gap-12 lg:sticky lg:top-6 lg:self-start">
            <ThisWeek year={year} />
            <Figure
              eyebrow="Las cuatro preguntas"
              caption={`De qué ${n === 1 ? "ha hablado su único Momento" : `han hablado sus ${numberWord(n)} Momentos`}. No es una calificación.`}
            >
              <QuestionTally
                counts={counts}
                label={`Momentos de ${student.firstName} por pregunta`}
              />
            </Figure>
            {unread ? (
              <TextLink
                href="/docente/respuestas"
                className="inline-flex min-h-[44px] items-center self-start"
              >
                Leer las respuestas que esperan
              </TextLink>
            ) : null}
          </div>
          <section
            id="ventanas"
            aria-labelledby="ventanas-t"
            className="flex min-w-0 scroll-mt-6 flex-col"
          >
            <Eyebrow as="h2" className="pb-3">
              <span id="ventanas-t">Los Momentos, del más reciente al primero</span>
            </Eyebrow>
            {n === 0 ? (
              <p className="m-0 border-t border-line py-6 text-muted">
                Todavía no llegó ningún Momento a su familia este año.
              </p>
            ) : (
              <ol className="m-0 list-none border-b border-line p-0">
                {windows.map((w) => (
                  <WindowItem key={w.id} w={w} />
                ))}
              </ol>
            )}
          </section>
        </div>

        {ascend}
      </SectionFrame>
    </main>
  );
}
