import { notFound } from "next/navigation";

import { NextMomento } from "@/components/calendar";
import {
  DoorPage,
  HostIsland,
  StagePanel,
  StageIcon,
  StageScope,
  StaffFrame,
  StaffRow,
  WorldThreshold,
  enterIndex,
} from "@/components/stage";
import { Eyebrow, Record, TextLink, TopBar } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { YearStrip } from "@/components/viz/familia/YearStrip";
import type { Stage } from "@/lib/domain/enums";

import { requireDemo } from "../../../guard";
import { NOW } from "../../calendario/fixtures";
import { TODAY, WEEKS } from "../../figuras/fixtures";
import { DoorFigure } from "@/components/stage/DoorFigure";

import {
  INES_DOOR,
  SLUG_STAGE,
  THIAGO_DOOR,
  WORLDS,
  type GallerySlug,
  type WorldSample,
} from "../fixtures";

export const metadata = { title: "Galería · un mundo de etapa" };

/** The next Friday 4:00 p. m. after the gallery's «now» (Thu 27 May 2027). */
const NEXT_ARRIVAL = new Date("2027-05-28T16:00:00-05:00");

/**
 * One stage world with fictional content (demo mode): the family side (threshold, this
 * week's Momento, the spaces as panels, hilo and calendar) and, beside it on the host, the
 * same Momento from the teacher's side (StaffFrame). Entered from the doors at
 * /dev/galeria/etapas; «Volver» leads back there.
 */
export default async function StageWorldSample({
  params,
  searchParams,
}: {
  params: Promise<{ etapa: string }>;
  searchParams: Promise<{ hijo?: string }>;
}) {
  requireDemo();
  const { etapa } = await params;
  if (!(etapa in SLUG_STAGE)) notFound();
  const slug = etapa as GallerySlug;
  const stage = SLUG_STAGE[slug];
  const base = WORLDS[slug];
  const { hijo } = await searchParams;
  // A second Global Primary child (two doors in one stage): the same world, her name.
  const sample: WorldSample =
    slug === "global-primary" && hijo === "ines"
      ? { ...base, childId: INES_DOOR.childId, name: INES_DOOR.name, section: INES_DOOR.section }
      : base;

  return (
    <DoorPage>
      <div className="flex min-h-dvh flex-col bg-ground" data-gallery-world={slug}>
        <div data-host-bar>
          <TopBar home="/dev/galeria/etapas" right="Datos ficticios" />
        </div>
        <StageScope as="main" stage={stage} enter className="flex flex-col" data-world-root>
          <WorldThreshold
            stage={stage}
            childId={sample.childId}
            name={sample.name}
            section={sample.section}
            backHref="/dev/galeria/etapas"
            backLabel="Volver a las puertas"
          />
          <div className="mx-auto flex w-full max-w-page flex-col gap-12 px-6 pt-8 pb-16 tablet:px-8 lg:px-12 lg:pt-12">
            <MomentoBlock stage={stage} sample={sample} />
            <section aria-labelledby="espacios" className="flex flex-col gap-4">
              <h2
                id="espacios"
                className="fp-muted m-0 font-mono text-12 tracking-[0.1em] uppercase"
              >
                Los espacios de {sample.name}
              </h2>
              <div
                className={cn(
                  "grid grid-cols-1 gap-(--world-gap) tablet:grid-cols-2",
                  stage === "global_primary" && "lg:grid-cols-3",
                  stage === "global_secondary" && "lg:grid-cols-4",
                )}
              >
                {sample.spaces.map((s, i) => (
                  <StagePanel
                    key={s.title}
                    stage={stage}
                    icon={s.icon}
                    title={s.title}
                    line={s.line}
                    state={s.state}
                    href="#espacios"
                    index={i + 2}
                    tone={
                      stage === "early_years" && (i === 0 || i === 3)
                        ? "alt"
                        : stage === "global_primary" && i % 3 === 2
                          ? "alt"
                          : undefined
                    }
                    step={stage !== "global_secondary" ? i === 0 : i === 3}
                    // Early Years' wide first panel carries its lead figure: the week in pebbles.
                    figure={
                      stage === "early_years" && i === 0 && THIAGO_DOOR.figure ? (
                        <DoorFigure stage={stage} figure={THIAGO_DOOR.figure} />
                      ) : undefined
                    }
                    className={cn(
                      stage === "early_years" && i === 0 && "tablet:col-span-2",
                      // Global Primary: seven modules close the 3-column board with a wide last one.
                      stage === "global_primary" &&
                        i === sample.spaces.length - 1 &&
                        sample.spaces.length % 3 === 1 &&
                        "lg:col-span-2",
                      stage === "global_primary" &&
                        i === sample.spaces.length - 1 &&
                        sample.spaces.length % 2 === 1 &&
                        "tablet:col-span-2 lg:col-span-2",
                    )}
                  />
                ))}
              </div>
            </section>
            <YearAndCalendar stage={stage} sample={sample} />
          </div>
          <HostIsland as="footer" className="px-6 py-8 tablet:px-8 lg:px-12" data-host-footer>
            <Record>Isla neutra dentro del mundo: la superficie y la tinta de la app</Record>
            <p className="m-0 pt-2 text-14 text-muted">
              Solo ustedes ven esta página.{" "}
              <TextLink
                href="/dev/galeria/etapas"
                className="inline-flex min-h-[44px] items-center"
              >
                Su cuenta y privacidad
              </TextLink>
            </p>
          </HostIsland>
        </StageScope>

        <section
          aria-labelledby="docente"
          className="mx-auto flex w-full max-w-page flex-col gap-4 px-6 py-12 tablet:px-8 lg:px-12"
        >
          <Eyebrow as="h2">
            <span id="docente">El mismo Momento, del lado de la docente</span>
          </Eyebrow>
          <p className="m-0 max-w-[60ch] text-muted">
            La sección pertenece a una etapa. La etapa enmarca el trabajo sin teñirlo: una banda,
            una cabecera y los íconos de su mundo.
          </p>
          <StaffFrame
            stage={stage}
            section={sample.staff.section}
            role={sample.staff.role}
            counts={sample.staff.counts}
          >
            {sample.staff.rows.map((r) => (
              <StaffRow
                key={r.icon}
                stage={stage}
                icon={r.icon}
                who={sample.name}
                what={r.what}
                state={r.state}
                action={
                  r.action ? (
                    <span className="inline-flex min-h-[44px] items-center rounded-pill bg-night px-4 text-14 font-semibold text-on-night">
                      {r.action}
                    </span>
                  ) : undefined
                }
              />
            ))}
          </StaffFrame>
        </section>
      </div>
    </DoorPage>
  );
}

/** This week's Momento, in the world's own way of telling it. */
function MomentoBlock({ stage, sample }: { stage: Stage; sample: WorldSample }) {
  const { momento } = sample;
  const eyebrow = (
    <p className="m-0 flex items-center gap-2 font-mono text-11 tracking-[0.1em] uppercase">
      <StageIcon name="momento" stage={stage} size={20} />
      Momento de esta semana · Sem 12
    </p>
  );
  if (stage === "early_years") {
    return (
      <section className="grid grid-cols-1 gap-(--world-gap) tablet:grid-cols-[3fr_2fr]">
        <div
          className="fp-panel fp-enter flex flex-col gap-6 p-(--world-pad)"
          data-tone="alt"
          style={enterIndex(1)}
        >
          {eyebrow}
          <p className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] lg:text-48 lg:leading-none">
            {momento.moment}
          </p>
          <p className="m-0 font-mono text-11 tracking-[0.06em] uppercase">{momento.signature}</p>
        </div>
        <div
          className="fp-panel fp-enter flex flex-col justify-between gap-6 p-(--world-pad)"
          style={enterIndex(2)}
        >
          <div className="flex flex-col gap-3">
            <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">En su voz</p>
            <p className="hang-quote m-0 font-voice text-30 leading-[1.15] font-medium italic">
              «{momento.words}»
            </p>
            <p className="fp-muted m-0 font-mono text-11 tracking-[0.06em] uppercase">
              {momento.wordsBy}
            </p>
          </div>
          <div className="flex flex-col gap-2 border-t border-(--world-rule) pt-4">
            <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">
              Para la casa
            </p>
            <p className="m-0 font-voice text-24 leading-[1.2] font-semibold">{momento.question}</p>
          </div>
        </div>
      </section>
    );
  }
  if (stage === "global_primary") {
    return (
      <section className="grid grid-cols-1 gap-(--world-gap) tablet:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
        <div
          className="fp-panel fp-enter flex flex-col gap-6 p-(--world-pad) tablet:col-span-2 lg:col-span-1"
          style={enterIndex(1)}
        >
          {eyebrow}
          <p className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]">
            {momento.moment}
          </p>
          <p className="m-0 font-mono text-11 tracking-[0.06em] uppercase">{momento.signature}</p>
        </div>
        <div
          className="fp-panel fp-enter flex flex-col gap-3 p-(--world-pad)"
          data-tone="alt"
          style={enterIndex(2)}
        >
          <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">Su frase</p>
          <p className="hang-quote m-0 font-voice text-24 leading-[1.2] font-medium italic">
            «{momento.words}»
          </p>
          <p className="fp-muted m-0 font-mono text-11 tracking-[0.06em] uppercase">
            {momento.wordsBy}
          </p>
        </div>
        <div
          className="fp-enter relative flex flex-col gap-3 rounded-panel bg-gp p-(--world-pad) text-night"
          style={enterIndex(3)}
        >
          <p className="m-0 font-voice text-30 leading-[1.15] font-semibold">Para la cena</p>
          <p className="hang-quote m-0 font-voice text-30 leading-[1.15] font-medium italic">
            «{momento.question}»
          </p>
        </div>
      </section>
    );
  }
  return (
    <section className="grid grid-cols-1 gap-(--world-gap) lg:grid-cols-[2fr_1fr]">
      <div
        data-sheet="words"
        className="fp-enter relative flex flex-col gap-6 rounded-panel p-(--world-pad) lg:p-8"
        style={enterIndex(1)}
      >
        <p className="m-0 flex items-center gap-2 font-mono text-11 tracking-[0.1em] uppercase">
          <StageIcon name="momento" stage={stage} size={20} />
          Momento de esta semana · Sem 12 · {momento.wordsBy}
        </p>
        <p className="hang-quote m-0 font-voice text-30 leading-[1.15] font-medium italic tablet:text-38 tablet:leading-[1.08]">
          «{momento.moment}»
        </p>
        <p className="m-0 border-t border-night pt-4 text-14">{momento.signature}</p>
      </div>
      <div className="fp-enter flex flex-col gap-3 border-t border-gs pt-6" style={enterIndex(2)}>
        <p className="fp-muted m-0 font-mono text-11 tracking-[0.1em] uppercase">
          Una pregunta, no un interrogatorio
        </p>
        <p className="hang-quote m-0 font-voice text-30 leading-[1.15] font-medium italic">
          «{momento.question}»
        </p>
      </div>
    </section>
  );
}

/** The year at a glance and the next date, on a light sheet so the figures keep their ink. */
function YearAndCalendar({ stage, sample }: { stage: Stage; sample: WorldSample }) {
  return (
    <section
      data-sheet=""
      className="fp-enter grid grid-cols-1 gap-8 rounded-panel p-6 tablet:grid-cols-2 lg:p-8"
      style={enterIndex(10)}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <p className="m-0 flex items-center gap-2 font-mono text-11 tracking-[0.1em] text-muted uppercase">
          <StageIcon name="hilo" stage={stage} size={20} className="text-night" />
          El hilo de {sample.name}
        </p>
        <YearStrip
          weeks={WEEKS}
          knots={sample.knots}
          today={TODAY}
          href="#espacios"
          label={`Ver el hilo de ${sample.name}`}
          caption={`${sample.knots.length} Momentos · Sem ${TODAY} de ${WEEKS.length}`}
          animate={false}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <p className="m-0 flex items-center gap-2 font-mono text-11 tracking-[0.1em] text-muted uppercase">
          <StageIcon name="calendario" stage={stage} size={20} className="text-night" />
          Calendario
        </p>
        <NextMomento at={NEXT_ARRIVAL} now={NOW} headingLevel={3} surface="stage" />
      </div>
    </section>
  );
}
