import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { WorldBlock, WorldBody, WorldIntro } from "@/components/espacios";
import { Eyebrow, NightBlock, Record, Stack } from "@/components/ui";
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
import { PDP_LABEL, PDP_QUESTIONS, type PdpQuestion } from "@/lib/domain/enums";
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
import { formatShortDate, numberWord, tieShortWords } from "@/lib/format";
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

  const eyebrow =
    total === 0
      ? "Todavía ningún viernes"
      : total === 1
        ? "Un viernes"
        : `${numberWord(total, true)} viernes`;

  return (
    <main className="flex flex-1 flex-col" data-space-page="hilo">
      <WorldIntro
        stage={student.stage}
        icon="hilo"
        eyebrow={eyebrow}
        title={`El hilo de ${name}`}
        lede="Cada Momento es un punto. Juntos muestran en quién se está convirtiendo."
      >
        {latest ? (
          <Link
            href={`/ventana/${latest.id}`}
            prefetch={false}
            data-print="hide"
            className="inline-flex min-h-[44px] items-center self-start text-[15px] font-medium underline decoration-1 underline-offset-4"
          >
            Ver el último Momento de {name}
          </Link>
        ) : null}
      </WorldIntro>
      <WorldBody>
        {total === 0 ? (
          <EmptyYear name={name} thread={thread} year={year} axis={axis} now={now} />
        ) : (
          <>
            {/* The question filter and, from 600 px, the year across the page: one sheet. Its
                knots are not links: each window is one link, in the list below, so the
                keyboard meets it once. On a phone the list below is the hilo itself. */}
            <WorldBlock className="gap-8" data-hilo-year="">
              <div className="flex min-w-0 flex-col gap-4">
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
              <div className="hidden tablet:block">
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
            </WorldBlock>

            {/* The list beside the smaller figures. From 600 px a school photo of the stage
                heads the figures' column, so the column is never empty: context, a group at
                school, captioned as the school's; the child's own photos arrive with their
                Momento. Never a photo of this child. One column under 768 px. */}
            <div
              className="grid grid-cols-1 items-start gap-(--world-body-gap) md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
              data-hilo-columns=""
            >
              <WorldBlock>
                <WindowList name={name} year={year} axis={axis} filter={filter} total={total} />
              </WorldBlock>
              <div className="flex min-w-0 flex-col gap-(--world-body-gap)">
                <WorldBlock className="hidden tablet:flex" data-hilo-photo="">
                  <SchoolPhoto
                    photo={stagePhoto(student.stage)}
                    ratio="3/2"
                    remark={`Una imagen de la etapa, para acompañar el hilo. Las fotos de ${name} le llegan en su Momento de la semana.`}
                    sizes="(min-width: 1024px) 400px, (min-width: 768px) 280px, 560px"
                  />
                </WorldBlock>
                <WorldBlock>
                  <SmallFigures
                    thread={thread}
                    year={year}
                    filter={filter}
                    tutor={tutorRoleLine(student.tutorTitle)}
                  />
                </WorldBlock>
              </div>
            </div>
          </>
        )}

        <AscendTeaser actor={actor} studentId={student.id} />

        {pattern ? (
          // On the night of Global Secondary the night block sits on its own sheet.
          <div
            className={student.stage === "global_secondary" ? "fp-block" : undefined}
            data-sheet={student.stage === "global_secondary" ? "block" : undefined}
          >
            <NightBlock
              eyebrow="Lo que se repite"
              question={pattern.statement}
              quoted={false}
              voice="asserted"
              guidance={pattern.detail}
            />
          </div>
        ) : null}

        <footer className="mt-auto">
          <Record tone="inherit" className="fp-muted border-t border-(--world-rule) pt-4">
            Al cierre del año, el hilo se convierte en «Mi año en Paradise»
          </Record>
        </footer>
      </WorldBody>
    </main>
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
    <>
      <section className="flex max-w-[40rem] flex-col gap-3">
        <p className="m-0 font-voice text-30 leading-[1.15] font-semibold lg:text-38">
          Todavía no hay Momentos de {name} este año.
        </p>
        <p className="fp-muted m-0">
          {tieShortWords(
            thread.nextArrival
              ? `El primero llega ${formatArrival(thread.nextArrival, now)} Cada viernes se suma un punto a este hilo.`
              : "Cada viernes se suma un punto a este hilo.",
          )}
        </p>
      </section>
      <WorldBlock>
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
      </WorldBlock>
    </>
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
        "inline-flex min-h-[44px] items-center rounded-pill border border-night px-4 text-14 font-medium no-underline transition-state active:scale-[.98]",
        selected
          ? "bg-night text-on-night active:bg-night-soft"
          : "bg-transparent text-night hover:bg-paper active:bg-paper",
      )}
    >
      {children}
    </Link>
  );
}
