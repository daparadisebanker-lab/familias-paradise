import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Agenda } from "@/components/calendar/Agenda";
import { WorldHeading } from "@/components/espacios";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import { StageIcon, enterIndex } from "@/components/stage";
import { TextLink } from "@/components/ui";
import { NextMomentoDay } from "@/components/vivo/NextMomentoDay";
import { cn } from "@/components/ui/cn";
import { YearStrip } from "@/components/viz/familia/YearStrip";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import type { Stage } from "@/lib/domain/enums";
import { yearKnots, type FamilyYear } from "@/lib/family/figures";
import { loadChildWorld, type ChildWorldView } from "@/lib/family/world";
import { formatThreadLabel, numberWord } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";
import { weekAxis } from "@/lib/viz";

import { WorldPanels, WorldPanelsSkeleton } from "./Panels";

export const metadata = { title: "Sus espacios" };

/**
 * A child's stage world (DESIGN_GUIDE §13), entered through the child's door on Inicio. The
 * layout holds the host bar, the world's scope and its threshold (the door morphs into it);
 * this page is what the world holds: this week's Momento told in the stage's own way, the
 * eight spaces as the world's panels, and the child's year (the hilo) beside the calendar's
 * next dates. Every line comes from a record read as the guardian, with its date and source.
 */
export default async function ChildWorldPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const now = (await requestClock()).now();
  const view = await loadChildWorld(actor, id.data, now);
  if (!view) notFound();
  const { student } = view.child;
  const stage = student.stage;
  const name = student.firstName;
  const spacesHead = (
    <div className="flex flex-col gap-2">
      <WorldHeading stage={stage} id="espacios-titulo">
        Los espacios de {name}
      </WorldHeading>
      <p className="fp-muted m-0 max-w-[56ch]">
        Cada espacio dice una cosa de {name}, con la fecha y el registro de donde sale. El anillo
        muestra los ocho a la vez: cada tramo cambia de forma según su estado.
      </p>
    </div>
  );

  return (
    <main
      className="mx-auto flex w-full max-w-(--container-page) flex-col gap-12 px-6 pt-8 tablet:px-8 lg:gap-16 lg:px-12 lg:pt-12"
      data-world-page={student.id}
    >
      <LiveRefresh
        kinds={["asistencia", "evidencia", "resultado", "evento", "ventana_entregada", "respuesta"]}
        studentId={student.id}
        offsetMs={clockOffsetMs(now)}
        tone="inherit"
        className="fp-muted -mb-8 min-h-[20px] lg:-mb-12"
      />
      <MomentoBlock view={view} />

      <section
        id="espacios"
        aria-labelledby="espacios-titulo"
        className="flex flex-col gap-6"
        data-spaces={student.id}
      >
        <Suspense fallback={<WorldPanelsSkeleton stage={stage} head={spacesHead} />}>
          <WorldPanels
            actor={actor}
            now={now}
            child={{ id: student.id, firstName: name, stage }}
            head={spacesHead}
          />
        </Suspense>
      </section>

      <YearAndCalendar view={view} now={now} />
    </main>
  );
}

/** The eyebrow of the Momento block: the window icon, which Momento, which week. */
function MomentoEyebrow({ view, stage }: { view: ChildWorldView; stage: Stage }) {
  const w = view.child.window!;
  const current = view.child.thisWeek.kind === "entregada";
  return (
    <p className="m-0 flex items-center gap-2 font-mono text-11 leading-[1.4] tracking-[0.1em] uppercase">
      <StageIcon name="momento" stage={stage} size={20} className="shrink-0" />
      {current ? "Momento de esta semana" : "Último Momento"} · {formatThreadLabel(w.week)}
    </p>
  );
}

/** The one action of the world: open the Momento (56 px, the world's ink as its ground). */
function OpenMomento({ view }: { view: ChildWorldView }) {
  const w = view.child.window!;
  const current = view.child.thisWeek.kind === "entregada";
  return (
    <Link
      href={`/ventana/${w.id}`}
      prefetch={false}
      className="fp-action inline-flex min-h-[56px] items-center justify-center self-start rounded-pill px-6 text-16 font-semibold no-underline"
      data-open-momento
    >
      {current ? "Ver el Momento" : "Ver el último Momento"}
      <span className="sr-only"> de {view.child.student.firstName}</span>
    </Link>
  );
}

/** What marks the Momento block in the live demo (v2 §6): it arrives, or it is answered. */
const MOMENTO_LIVE = "ventana_entregada ventana_retirada respuesta";

/**
 * This week's Momento, in the world's own way of telling it (the gallery's three shapes,
 * with real rows). Early Years: the moment large on full jade, the child's voice and the
 * home task beside it. Global Primary: the moment on a module, the child's sentence on the
 * next, the dinner question on red. Global Secondary: the student's own words on a light
 * sheet, the question beside it under a yellow hairline.
 */
function MomentoBlock({ view }: { view: ChildWorldView }) {
  const { child, momento, words } = view;
  const stage = child.student.stage;
  const w = child.window;
  const stateLine = (
    <p className="m-0 text-14 leading-[1.4]" data-world-momento={momento.state}>
      {momento.text}.
    </p>
  );
  if (!w) {
    return (
      <section
        aria-label="Momento de la semana"
        data-live-kinds={MOMENTO_LIVE}
        data-live-student={child.student.id}
        className="fp-panel fp-enter flex flex-col gap-4 p-(--world-pad)"
        style={enterIndex(1)}
      >
        <p className="m-0 flex items-center gap-2 font-mono text-11 tracking-[0.1em] uppercase">
          <StageIcon name="momento" stage={stage} size={20} />
          Momento de la semana
        </p>
        {stateLine}
      </section>
    );
  }
  const own = w.draftedBy === "student";
  const task = w.variant === "early_years";
  if (stage === "early_years") {
    return (
      <section
        aria-label="Momento de la semana"
        data-live-kinds={MOMENTO_LIVE}
        data-live-student={child.student.id}
        className="grid grid-cols-1 gap-(--world-gap) tablet:grid-cols-[3fr_2fr]"
      >
        <div
          className="fp-panel fp-enter flex flex-col gap-6 p-(--world-pad)"
          data-tone="alt"
          style={enterIndex(1)}
        >
          <MomentoEyebrow view={view} stage={stage} />
          <p className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] lg:text-48 lg:leading-none">
            {w.moment}
          </p>
          {stateLine}
          <OpenMomento view={view} />
        </div>
        <div
          className="fp-panel fp-enter flex flex-col justify-between gap-6 p-(--world-pad)"
          style={enterIndex(2)}
        >
          {words?.child ? (
            <div className="flex flex-col gap-3">
              <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">En su voz</p>
              <p className="hang-quote m-0 font-voice text-30 leading-[1.15] font-medium italic">
                «{words.child}»
              </p>
            </div>
          ) : null}
          <div
            className={cn(
              "flex flex-col gap-2",
              words?.child && "border-t border-(--world-rule) pt-4",
            )}
          >
            <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">
              Para la casa
            </p>
            <p className="m-0 font-voice text-24 leading-[1.2] font-semibold">
              {task ? w.question : `«${w.question}»`}
            </p>
          </div>
        </div>
      </section>
    );
  }
  if (stage === "global_primary") {
    return (
      <section
        aria-label="Momento de la semana"
        data-live-kinds={MOMENTO_LIVE}
        data-live-student={child.student.id}
        className="grid grid-cols-1 gap-(--world-gap) tablet:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]"
      >
        <div
          className="fp-panel fp-enter flex flex-col gap-6 p-(--world-pad) tablet:col-span-2 lg:col-span-1"
          style={enterIndex(1)}
        >
          <MomentoEyebrow view={view} stage={stage} />
          <p className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
            {own ? `«${w.moment}»` : w.moment}
          </p>
          {stateLine}
          <OpenMomento view={view} />
        </div>
        <div
          className="fp-panel fp-enter flex flex-col gap-3 p-(--world-pad)"
          data-tone="alt"
          style={enterIndex(2)}
        >
          <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">Su frase</p>
          {words?.child ? (
            <p className="hang-quote m-0 font-voice text-24 leading-[1.2] font-medium italic">
              «{words.child}»
            </p>
          ) : (
            <p className="m-0 text-16">Esta semana el Momento no trae una frase suya.</p>
          )}
        </div>
        <div
          className="fp-enter relative flex flex-col gap-3 rounded-panel bg-gp p-(--world-pad) text-night"
          style={enterIndex(3)}
        >
          <p className="m-0 font-voice text-30 leading-[1.15] font-semibold">Para la cena</p>
          <p className="hang-quote m-0 font-voice text-30 leading-[1.15] font-medium italic">
            «{w.question}»
          </p>
        </div>
      </section>
    );
  }
  return (
    <section
      aria-label="Momento de la semana"
      data-live-kinds={MOMENTO_LIVE}
      data-live-student={child.student.id}
      className="grid grid-cols-1 gap-(--world-gap) lg:grid-cols-[2fr_1fr]"
    >
      <div
        data-sheet="words"
        className="fp-enter relative flex flex-col gap-6 rounded-panel p-(--world-pad) lg:p-8"
        style={enterIndex(1)}
      >
        <MomentoEyebrow view={view} stage={stage} />
        <p
          className={cn(
            "m-0 font-voice text-30 leading-[1.15] font-medium tablet:text-38 tablet:leading-[1.08]",
            own && "hang-quote italic",
          )}
        >
          {own ? `«${w.moment}»` : w.moment}
        </p>
        {words?.tutor ? (
          <p className="m-0 border-t border-night pt-4 text-14">{words.tutor}</p>
        ) : null}
        {stateLine}
        <OpenMomento view={view} />
      </div>
      <div className="fp-enter flex flex-col gap-3 border-t border-gs pt-6" style={enterIndex(2)}>
        <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">
          Una pregunta, no un interrogatorio
        </p>
        <p className="hang-quote m-0 font-voice text-30 leading-[1.15] font-medium italic">
          «{w.question}»
        </p>
      </div>
    </section>
  );
}

/** «Once Momentos · Sem 13 de 40». */
function yearLine(year: FamilyYear) {
  const n = year.windows.length;
  const last = year.weeks.at(-1)?.number ?? 0;
  const count =
    n === 0
      ? "Todavía ningún Momento"
      : `${numberWord(n, true, "m")} ${n === 1 ? "Momento" : "Momentos"}`;
  if (year.today === null) return `${count} en el año`;
  if (year.today === 0) return `${count} · el año empieza pronto`;
  return `${count} · Sem ${year.today} de ${last}`;
}

/**
 * The year and the calendar of this child, on a light sheet so the figures keep their ink:
 * the hilo (the whole strip one link to it), when the next Momento arrives and the next
 * dates that reach the child's section.
 */
function YearAndCalendar({ view, now }: { view: ChildWorldView; now: Date }) {
  const { student, yearCount } = view.child;
  const stage = student.stage;
  const name = student.firstName;
  const { year } = view;
  return (
    <section
      aria-labelledby="ano"
      data-sheet=""
      className="fp-enter grid grid-cols-1 gap-8 rounded-panel p-6 tablet:grid-cols-2 lg:gap-12 lg:p-8"
      style={enterIndex(10)}
      data-world-year
      data-live-kinds="evento ventana_entregada"
      data-live-student={student.id}
    >
      <h2 id="ano" className="sr-only">
        El año y el calendario de {name}
      </h2>
      <div className="flex min-w-0 flex-col gap-4">
        <p className="m-0 flex items-center gap-2 font-mono text-11 tracking-[0.1em] text-muted uppercase">
          <StageIcon name="hilo" stage={stage} size={20} className="text-night" />
          El hilo de {name}
        </p>
        {year ? (
          <YearStrip
            weeks={weekAxis(year.weeks, year.today)}
            knots={yearKnots(year)}
            today={year.today}
            href={`/hilo/${student.id}`}
            label={`Ver el hilo de ${name}`}
            caption={yearLine(year)}
          />
        ) : null}
        {yearCount > 0 ? (
          <TextLink
            href={`/hilo/${student.id}`}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center self-start"
          >
            {yearCount === 1
              ? "Ver el Momento de este año"
              : `Ver los ${yearCount} Momentos de este año`}
          </TextLink>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <p className="m-0 flex items-center gap-2 font-mono text-11 tracking-[0.1em] text-muted uppercase">
          <StageIcon name="calendario" stage={stage} size={20} className="text-night" />
          Calendario de {name}
        </p>
        {view.nextArrival ? (
          <NextMomentoDay at={view.nextArrival} now={now} headingLevel={3} />
        ) : null}
        <Agenda
          events={view.events}
          audience="familia"
          now={now}
          limit={3}
          heading="Próximas fechas de su sección"
          headingLevel={3}
          empty={<p className="m-0 text-muted">No hay fechas registradas por ahora.</p>}
        />
        <TextLink
          href="/calendario"
          prefetch={false}
          className="inline-flex min-h-[44px] items-center self-start"
        >
          Ver el calendario de la familia
        </TextLink>
      </div>
    </section>
  );
}
