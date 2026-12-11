import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { BackArrow, Eyebrow, NightBlock, Page, Panes, Record, Stack } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { SchoolPhoto } from "@/components/ui/SchoolPhoto";
import {
  Figure,
  Legend,
  QuestionTally,
  Tally,
  YearThread,
  type LegendItem,
} from "@/components/viz";
import { Conversation } from "@/components/viz/familia/Conversation";
import { stagePhoto } from "@/content/photos";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { PDP_LABEL, PDP_QUESTIONS, STAGE_ATTR, type PdpQuestion } from "@/lib/domain/enums";
import { tutorRoleLine } from "@/lib/family/addressing";
import {
  behindByArea,
  behindByKind,
  conversation,
  loadFamilyYear,
  threadLegend,
  yearKnots,
  type FamilyYear,
} from "@/lib/family/figures";
import { loadThread, parsePdpFilter, type ThreadView } from "@/lib/family/queries";
import { formatArrival } from "@/lib/family/week";
import { formatSection, formatShortDate, numberWord, tieShortWords } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { formatWeekRun, tallyByQuestion, weekAxis, type AxisWeek } from "@/lib/viz";

import { AscendTeaser } from "./AscendTeaser";

export const metadata = { title: "El hilo del año" };

/**
 * V03 · The year thread (E8-01, E8-02; VISUAL_VISION §6, the signature screen). The whole
 * year as a hilo: each delivered window a knot on the lane of its question, a casa mark where
 * this guardian replied. On a phone the vertical hilo is the list of windows; from 600 px the
 * horizontal hilo runs across the page and the list sits beside three smaller figures (the
 * four questions, what is behind the windows, the conversation with home). The question
 * filter is a set of links (`?pregunta=`): it brings a lane forward without JavaScript.
 * «Lo que se repite» appears only when the tutor approved a pattern.
 */
export default async function ThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ pregunta?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const filter = parsePdpFilter((await searchParams).pregunta);
  const now = (await requestClock()).now();
  const [thread, year] = await Promise.all([
    loadThread(actor, id.data, null, now),
    loadFamilyYear(actor, id.data, now, { behind: true }),
  ]);
  if (!thread || !year) notFound();
  const { student, total, pattern, latest } = thread;
  const name = student.firstName;
  const base = `/hilo/${student.id}`;
  const axis = weekAxis(year.weeks, year.today);
  const knots = yearKnots(year, (wid) => `/ventana/${wid}`);
  const overview = yearKnots(year);
  const shown = filter ? thread.items.filter((i) => i.pdp === filter).length : total;

  return (
    <Page stage={STAGE_ATTR[student.stage]} width="page">
      <header className="flex h-[56px] items-center justify-between gap-4">
        <Link
          href={latest ? `/ventana/${latest.id}` : "/"}
          prefetch={false}
          data-print="hide"
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline transition-state hover:text-stage-deep active:text-stage-deep"
        >
          <BackArrow />
          {latest ? "Esta semana" : "Inicio"}
        </Link>
        <div className="font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase">
          {student.schoolYear} · {formatSection(student.sectionName)}
        </div>
      </header>
      <main className="flex flex-1 flex-col">
        {/* From 600 px a school photo of the stage stands beside the title: context, a group
            at school, captioned as the school's, and a line under it says the child's own photos arrive
            with their Momento. Never a photo of this child. From 1024 px it
            spans the title and the question filter, so the year figure does not move down. */}
        <div className="grid grid-cols-1 tablet:grid-cols-[minmax(0,1fr)_minmax(0,280px)] tablet:gap-x-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,384px)] lg:gap-x-12">
          <div className="flex min-w-0 flex-col gap-3 pt-6 lg:pt-12">
            <Eyebrow>
              {total === 0
                ? "Todavía ningún viernes"
                : total === 1
                  ? "Un viernes"
                  : `${numberWord(total, true)} viernes`}
            </Eyebrow>
            <h1 className="m-0 font-voice text-60 leading-[0.95] font-semibold tracking-[-0.03em] break-words lg:text-76">
              El hilo de {name}
            </h1>
            <p className="m-0 max-w-[48ch] text-muted lg:text-20 lg:leading-[1.4]">
              Cada Momento es un punto. Juntos muestran en quién se está convirtiendo.
            </p>
          </div>
          <div className="hidden min-w-0 pt-6 tablet:block lg:row-span-2 lg:pt-12">
            <SchoolPhoto
              photo={stagePhoto(student.stage)}
              ratio="3/2"
              remark={`Una imagen de la etapa, para acompañar el hilo. Las fotos de ${name} le llegan en su Momento de la semana.`}
              sizes="(min-width: 1024px) 384px, 280px"
            />
          </div>
          {total > 0 ? (
            <div className="flex min-w-0 flex-col gap-4 pt-8 tablet:col-span-2 lg:col-span-1 lg:pt-12">
              <nav aria-label="Filtrar por pregunta" className="flex flex-wrap gap-2">
                <FilterChip href={base} selected={!filter}>
                  Todas
                </FilterChip>
                {PDP_QUESTIONS.map((q) => (
                  <FilterChip key={q} href={`${base}?pregunta=${q}`} selected={filter === q}>
                    {PDP_LABEL[q]}
                  </FilterChip>
                ))}
              </nav>
              <div role="status" aria-live="polite" className="flex flex-col gap-2">
                <Record>{countLine(filter, shown, total)}</Record>
                {filter && shown === 0 ? (
                  <p className="m-0 text-muted">
                    {tieShortWords(
                      `Todavía ningún Momento de ${name} habla de ${PDP_LABEL[filter]}. Las demás siguen en el hilo, más tenues.`,
                    )}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {total === 0 ? (
          <EmptyYear name={name} thread={thread} year={year} axis={axis} now={now} />
        ) : (
          <>
            {/* From 600 px: the year across the page. On a phone the list below is the hilo.
                Its knots are not links: each window is one link, in the list right below, so
                the keyboard meets it once and the page's first window link is always visible. */}
            <div className="hidden pt-8 tablet:block">
              <Figure
                eyebrow={`El año de ${name}`}
                caption="Cada Momento es un punto en la pregunta de la que habló; la casa, una respuesta suya. No es una calificación."
                legend={threadLegend(axis, knots, year.today)}
                source={`Momentos entregados a su familia · al ${formatShortDate(now)}`}
              >
                <YearThread
                  weeks={axis}
                  knots={overview}
                  today={year.today}
                  orientation="horizontal"
                  highlight={filter}
                  label={`Momentos de ${name} en ${student.schoolYear}`}
                />
              </Figure>
            </div>

            <div className="pt-12 lg:pt-16">
              <Panes
                ratio="figure"
                sticky={false}
                figure={
                  <WindowList name={name} year={year} axis={axis} filter={filter} total={total} />
                }
              >
                <SmallFigures
                  thread={thread}
                  year={year}
                  filter={filter}
                  tutor={tutorRoleLine(student.tutorTitle)}
                />
              </Panes>
            </div>
          </>
        )}

        <AscendTeaser actor={actor} studentId={student.id} />

        {pattern ? (
          <div className="-mx-6 pt-4 tablet:mx-0 tablet:pt-8 lg:[&>section]:px-12">
            <NightBlock
              eyebrow="Lo que se repite"
              question={pattern.statement}
              quoted={false}
              voice="asserted"
              guidance={pattern.detail}
            />
          </div>
        ) : null}

        <footer className="mt-auto pt-12 pb-8">
          <Record className="border-t border-line pt-4">
            Al cierre del año, el hilo se convierte en «Mi año en Paradise»
          </Record>
        </footer>
      </main>
    </Page>
  );
}

function countLine(filter: PdpQuestion | null, shown: number, total: number) {
  if (!filter)
    return total === 1 ? "El primero de este año" : `Los ${numberWord(total)} de este año`;
  if (shown === 0) return `Ninguno de ${numberWord(total)} · ${PDP_LABEL[filter]}`;
  return `${numberWord(shown, true, "m")} de ${numberWord(total)} · ${PDP_LABEL[filter]}`;
}

/**
 * The readable record: one row per window, newest first, each a link to its window. On a
 * phone this is the hilo itself (lanes in the gutter, the thread drawing down the year).
 */
function WindowList({
  name,
  year,
  axis,
  filter,
  total,
}: {
  name: string;
  year: FamilyYear;
  axis: AxisWeek[];
  filter: PdpQuestion | null;
  total: number;
}) {
  const knots = yearKnots(year, (wid) => `/ventana/${wid}`);
  return (
    <Figure
      eyebrow="Momento por Momento"
      headingLevel={2}
      caption={`${total === 1 ? "Su primer Momento" : `Sus ${numberWord(total)} Momentos, del más reciente al primero`}, en la pregunta de la que habló. No es una calificación.`}
    >
      <div className="flex flex-col gap-6">
        <Legend
          items={threadLegend(axis, knots, year.today)}
          label="Leyenda del hilo"
          className="tablet:hidden"
        />
        <YearThread
          weeks={axis}
          knots={knots}
          today={year.today}
          orientation="vertical"
          order="newest-first"
          highlight={filter}
          label={`Los Momentos de ${name}, del más reciente al primero`}
        />
      </div>
    </Figure>
  );
}

/** The three smaller figures of the hilo (VISUAL_VISION §6). */
function SmallFigures({
  thread,
  year,
  filter,
  tutor,
}: {
  thread: ThreadView;
  year: FamilyYear;
  filter: PdpQuestion | null;
  tutor: string;
}) {
  const total = thread.total;
  const kinds = behindByKind(year.behind, thread.student.stage);
  const areas = behindByArea(year.behind);
  const talk = conversation(year);
  const talkLegend: LegendItem[] = [
    { mark: "knot", label: "Llegó el Momento" },
    ...(talk.weeks.some((w) => w.hard)
      ? [{ mark: "open-knot" as const, label: "Semana difícil" }]
      : []),
    { mark: "presence", label: "Su familia lo abrió" },
    ...(talk.opened < talk.delivered
      ? [{ mark: "absence" as const, label: "Todavía sin abrir" }]
      : []),
    ...(talk.replied > 0 ? [{ mark: "casa" as const, label: "Usted respondió" }] : []),
  ];
  return (
    <Stack gap={48} wide={64}>
      <Figure
        eyebrow="Las cuatro preguntas"
        headingLevel={2}
        caption={`De qué ${total === 1 ? "ha hablado su primer Momento" : `han hablado sus ${numberWord(total)} Momentos`}. No es una calificación.`}
      >
        <QuestionTally counts={tallyByQuestion(thread.items)} current={filter} />
      </Figure>

      {kinds.length > 0 ? (
        <Figure
          eyebrow="Lo que hay detrás"
          headingLevel={2}
          caption="Qué acompañó a cada Momento: lo que aprendió, su camino, un valor. Cuenta filas; no mide a nadie."
        >
          <div className="flex flex-col gap-8">
            <Tally
              items={kinds}
              unit={{ one: "vez", other: "veces" }}
              label="Filas de «Lo que hay detrás», por tipo"
            />
            {areas.length > 0 ? (
              <div className="flex flex-col gap-3">
                <Eyebrow as="h3" className="m-0">
                  Por área
                </Eyebrow>
                <p className="m-0 text-14 text-muted">
                  Cuando lo que aprendió viene de una unidad de su sección, el área que nombra.
                </p>
                <Tally
                  items={areas}
                  unit={{ one: "vez", other: "veces" }}
                  label="Lo que aprendió, por área"
                />
              </div>
            ) : null}
          </div>
        </Figure>
      ) : null}

      <Figure
        eyebrow="La conversación"
        headingLevel={2}
        caption={`Cada columna es un Momento: si su familia lo abrió y si usted respondió. Sus respuestas las ven solo usted y ${tutor}.`}
        legend={talkLegend}
        source={[
          `Abiertos ${talk.opened} de ${talk.delivered}`,
          talk.replied > 0
            ? `Usted respondió ${talk.replied === 1 ? "una vez" : `${numberWord(talk.replied)} veces`} · ${formatWeekRun(talk.repliedWeeks)}`
            : "Todavía sin respuestas suyas",
        ].join(" · ")}
        table={{
          caption: "Momentos del año: abiertos y respondidos",
          columns: ["Semana", "Su familia lo abrió", "Usted respondió"],
          rows: talk.weeks.map((w) => [
            `Semana ${w.week}${w.hard ? " · Semana difícil" : ""}`,
            w.opened ? "Sí" : "Todavía no",
            w.replied ? "Sí" : "No",
          ]),
        }}
      >
        <Conversation weeks={talk.weeks} />
      </Figure>
    </Stack>
  );
}

/** A year with no window yet: the hilo waiting, and when the first one comes. */
function EmptyYear({
  name,
  thread,
  year,
  axis,
  now,
}: {
  name: string;
  thread: ThreadView;
  year: FamilyYear;
  axis: AxisWeek[];
  now: Date;
}) {
  return (
    <div className="flex flex-col gap-12 pt-12 lg:pt-16">
      <section className="flex max-w-[40rem] flex-col gap-3">
        <p className="m-0 font-voice text-30 leading-[1.15] font-semibold lg:text-38">
          Todavía no hay Momentos de {name} este año.
        </p>
        <p className="m-0 text-muted">
          {tieShortWords(
            thread.nextArrival
              ? `El primero llega ${formatArrival(thread.nextArrival, now)} Cada viernes se suma un punto a este hilo.`
              : "Cada viernes se suma un punto a este hilo.",
          )}
        </p>
      </section>
      <Figure
        eyebrow={`El año de ${name}`}
        caption="Aquí aparecerá cada Momento, en la pregunta de la que hable. No es una calificación."
        legend={threadLegend(axis, [], year.today)}
      >
        <YearThread
          weeks={axis}
          knots={[]}
          today={year.today}
          label={`Momentos de ${name} en ${thread.student.schoolYear}`}
        />
      </Figure>
    </div>
  );
}

function FilterChip({
  href,
  selected,
  children,
}: {
  href: string;
  selected: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      prefetch={false}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "inline-flex min-h-[44px] items-center rounded-sm border border-night px-4 text-14 font-medium no-underline transition-state active:scale-[.98]",
        selected
          ? "bg-night text-on-night active:bg-night-soft"
          : "bg-transparent text-night hover:bg-paper active:bg-paper",
      )}
    >
      {children}
    </Link>
  );
}
