import type { ReactNode } from "react";

import { YearStrip } from "@/components/viz/familia/YearStrip";

import {
  AudioPlayButton,
  Button,
  ButtonLink,
  ChildWords,
  DataRow,
  DataSection,
  Eyebrow,
  Moment,
  NameBlock,
  NightBlock,
  PageFooter,
  Record,
  SignatureRow,
  TopBar,
  WindowHero,
} from "@/components/ui";
import { STAGE_ATTR, STAGE_LABEL } from "@/lib/domain/enums";
import {
  capitalise,
  choseToShare,
  earlyYearsNote,
  secondaryNote,
  signature,
  talkToTutor,
  toTutor,
  tutorRoleLine,
  whoCanSee,
  writesThisWeek,
  writtenByTutor,
  type Addressing,
} from "@/lib/family/addressing";
import { yearKnots, type FamilyYear } from "@/lib/family/figures";
import type { WindowView } from "@/lib/family/queries";
import { formatArrival } from "@/lib/family/week";
import {
  formatSection,
  formatShortDate,
  formatWeekLabel,
  numberWord,
  tieShortWords,
} from "@/lib/format";
import { weekAxis } from "@/lib/viz";

import { requestConversation } from "../ventana/[id]/actions";

const MONTHS_LONG = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "setiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/**
 * The family window (V01 Global Primary, V04 Early Years, V05 Global Secondary, V06 hard
 * week; E6-01…E6-04, E6-08). One component, four anatomies (DESIGN_GUIDE §5). Every
 * gendered word comes from the data (src/lib/family/addressing.ts).
 */
export function WindowScreen({
  view,
  now,
  initiallyOpen,
  requestFailed,
  year = null,
}: {
  view: WindowView;
  now: Date;
  initiallyOpen: boolean;
  requestFailed: boolean;
  /** The child's year, for the strip that shows where this week sits (not on a hard week). */
  year?: FamilyYear | null;
}) {
  const a: Addressing = {
    firstName: view.student.firstName,
    pronoun: view.student.pronoun,
    tutorTitle: view.student.tutorTitle,
  };
  const hard = view.variant === "dificil";
  const stage = view.student.stage;
  const footer = (
    <PageFooter
      record={
        view.nextArrival
          ? `El próximo Momento llega ${formatArrival(view.nextArrival, now)}`
          : undefined
      }
      note={whoCanSee(a, { studentSeesIt: stage === "global_secondary", hardWeek: hard })}
    />
  );
  const top = <TopBar home="/" right={formatWeekLabel(view.week)} className="print:hidden" />;
  const strip =
    year && year.weeks.length > 0 ? (
      <section className="flex flex-col gap-4 px-6 pt-12 md:pt-8" data-print="hide">
        <Eyebrow as="h2">Este Momento en su año</Eyebrow>
        <YearStrip
          weeks={weekAxis(year.weeks, year.today)}
          knots={yearKnots(year)}
          today={year.today}
          href={`/hilo/${view.student.id}`}
          label={`Ver el hilo de ${view.student.firstName}`}
          mark={{ week: view.week.number, label: "Este Momento" }}
          caption={stripLine(view, year)}
          // The window opening is this page's one animation: the strip is simply drawn.
          animate={false}
        />
      </section>
    ) : null;
  const signedBy = view.author
    ? signature(view.author.name, a.tutorTitle, view.author.isSectionTutor)
    : capitalise(tutorRoleLine(a.tutorTitle));
  const date = view.observedOn
    ? formatShortDate(view.observedOn)
    : formatShortDate(view.week.ends_on);
  const threadLink = (variant: "primary" | "text") => (
    <ButtonLink href={`/hilo/${view.student.id}`} variant={variant} prefetch={false}>
      {view.yearCount > 1
        ? `Ver los ${view.yearCount} Momentos de este año`
        : `Ver el hilo de ${view.student.firstName}`}
    </ButtonLink>
  );
  const replied = view.myReplies.length > 0;
  const replyHref = `/ventana/${view.id}/responder`;
  const replyAction = (label: string) =>
    replied ? (
      <>
        {threadLink("primary")}
        <ButtonLink href={replyHref} variant="text">
          Enviar otra respuesta
        </ButtonLink>
      </>
    ) : (
      <>
        <ButtonLink href={replyHref}>{label}</ButtonLink>
        {threadLink("text")}
      </>
    );
  const behind = view.behind.length ? (
    <DataSection eyebrow={hard ? "Lo que hicimos y lo que propongo" : "Lo que hay detrás"}>
      {view.behind.map((b) => (
        <DataRow key={b.label + b.text} label={b.label}>
          {b.text}
        </DataRow>
      ))}
    </DataSection>
  ) : null;
  const myReplies = replied ? <MyReplies view={view} a={a} /> : null;

  // ── V06 · The hard week: no photo, no stage colour, a conversation with a person ──
  if (hard) {
    const hasProposal = view.behind.some((b) => b.kind === "propuesta");
    const asked = view.myRequests.includes("conversacion");
    const accepted = view.myRequests.includes("acepta_propuesta");
    return (
      <Spread
        top={top}
        footer={footer}
        left={
          <>
            <header className="flex flex-col gap-4 px-6 pt-16 md:pt-0">
              <Eyebrow>
                {view.student.firstName} · {formatSection(view.student.sectionName)}
              </Eyebrow>
              <h1 className="m-0 font-voice text-60 leading-[0.98] font-semibold tracking-[-0.03em]">
                Esta semana le costó.
              </h1>
              <p className="m-0 text-20 leading-[1.4] text-muted">
                {tieShortWords(writtenByTutor(a.tutorTitle))}
              </p>
            </header>
            <section className="flex flex-col gap-4 px-6 pt-12">
              <Eyebrow as="h2">Lo que pasó</Eyebrow>
              <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
                {view.moment}
              </p>
              {view.contextLine ? <p className="m-0">{view.contextLine}</p> : null}
              <SignatureRow who={signedBy} when={date} />
            </section>
          </>
        }
        right={
          <>
            {behind}
            <NightBlock
              eyebrow="Pregunta para la cena"
              question={view.question}
              guidance={view.guidance}
            />
            {myReplies}
            <section
              className="flex flex-col gap-3 px-6 pt-8"
              aria-label="Siguiente paso"
              data-print="hide"
            >
              {requestFailed ? (
                <p role="alert" className="m-0 bg-alert-bg p-4 text-alert-ink">
                  No pudimos registrar su pedido. Intente de nuevo en unos minutos.
                </p>
              ) : null}
              {asked ? (
                <Confirmation title="Pedido enviado.">
                  {capitalise(tutorRoleLine(a.tutorTitle))} ya sabe que quiere conversar esta semana
                  y le escribirá para acordar el día y la hora.
                </Confirmation>
              ) : (
                <form action={requestConversation}>
                  <input type="hidden" name="window_id" value={view.id} />
                  <input type="hidden" name="kind" value="conversacion" />
                  <Button type="submit">{talkToTutor(a.tutorTitle)}</Button>
                </form>
              )}
              {hasProposal ? (
                accepted ? (
                  <Confirmation title="Propuesta aceptada.">
                    {capitalise(tutorRoleLine(a.tutorTitle))} ya lo sabe.
                  </Confirmation>
                ) : (
                  <form action={requestConversation}>
                    <input type="hidden" name="window_id" value={view.id} />
                    <input type="hidden" name="kind" value="acepta_propuesta" />
                    <Button type="submit" variant="secondary" className="w-full">
                      Acepto la propuesta
                    </Button>
                  </form>
                )
              ) : null}
              <Record>Una noticia difícil nunca sale de un borrador automático.</Record>
            </section>
          </>
        }
      />
    );
  }

  const stageLabel = `${formatSection(view.student.sectionName)} · ${STAGE_LABEL[stage]}`;

  // ── V05 · Global Secondary: the student writes it, the tutor adds one line ──────────
  if (view.variant === "global_secondary") {
    const studentWrote = view.draftedBy === "student";
    return (
      <Spread
        stage={STAGE_ATTR[stage]}
        top={top}
        footer={footer}
        strip={strip}
        left={
          <>
            <header className="flex flex-col gap-4 bg-stage bg-(image:--material-tint) px-6 pt-12 pb-8 text-night md:mx-6">
              <Eyebrow tone="inherit">
                {studentWrote ? writesThisWeek(a) : "Momento de la semana"}
              </Eyebrow>
              {/* The stage field is the stage mark here: the tag carries no square of its own. */}
              <div className="flex flex-col gap-3">
                <h1 className="m-0 font-voice text-76 leading-[0.95] font-semibold tracking-[-0.03em] break-words">
                  {view.student.firstName}
                </h1>
                <div className="type-record text-12">
                  {stageLabel}
                  {view.age !== null ? ` · ${view.age}\u00a0años` : ""}
                </div>
              </div>
            </header>
            {view.photo ? (
              <figure className="relative mx-6 mt-8 mb-0 aspect-[3/2] overflow-hidden bg-stage-tint">
                <PrivateImage image={view.photo} fit="cover" />
              </figure>
            ) : null}
          </>
        }
        right={
          <>
            {studentWrote ? (
              <section className="flex flex-col gap-4 px-6 pt-12">
                <Eyebrow as="h2">En sus palabras</Eyebrow>
                <blockquote className="m-0">
                  <p className="hang-quote-roman m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
                    «{view.moment}»
                  </p>
                </blockquote>
                <Record>
                  {view.student.firstName} eligió este momento y lo escribió · {date}
                </Record>
              </section>
            ) : (
              <Moment signedBy={signedBy} date={date}>
                {view.moment}
              </Moment>
            )}
            {view.tutorLine ? (
              <section className="mx-6 mt-12 flex flex-col gap-3 rounded-panel surface-paper p-6">
                <Eyebrow as="h2">Una línea de {tutorRoleLine(a.tutorTitle)}</Eyebrow>
                <p className="m-0 font-voice text-24 leading-[1.2] font-semibold">
                  {view.tutorLine}
                </p>
                <SignatureRow who={signedBy} when={date} />
              </section>
            ) : null}
            {behind}
            <NightBlock
              eyebrow="Una pregunta, no un interrogatorio"
              question={view.question}
              guidance={view.guidance}
            />
            {myReplies}
            <section className="flex flex-col gap-3 px-6 pt-8" data-print="hide">
              {replyAction(`Responderle a ${view.student.firstName}`)}
              <p className="m-0 text-14 text-muted">{tieShortWords(secondaryNote(a, view.age))}</p>
            </section>
          </>
        }
      />
    );
  }

  const hero = view.photo ? (
    <WindowHero
      windowKey={view.id}
      initiallyOpen={initiallyOpen}
      photo={{ src: view.photo.src, srcSet: view.photo.srcSet, alt: view.photo.alt }}
    />
  ) : null;
  // E6-08: with no photo there is no window; the screen opens with type.
  const nameBlock = (
    <div className={hero ? undefined : "pt-8"}>
      <NameBlock name={view.student.firstName} stageLabel={stageLabel} rise={Boolean(hero)} />
    </div>
  );

  // ── V04 · Early Years: the teacher assembles it with the child's voice and drawing ──
  if (view.variant === "early_years") {
    return (
      <Spread
        stage={STAGE_ATTR[stage]}
        top={top}
        footer={footer}
        strip={strip}
        left={
          <>
            {hero}
            {nameBlock}
            {view.childWords ? (
              <div className="md:pt-8">
                <ChildWords
                  variant="early-years"
                  quote={view.childWords}
                  audio={view.childAudio}
                  eyebrow="En sus palabras"
                />
              </div>
            ) : null}
          </>
        }
        right={
          <>
            <Moment signedBy={signedBy} date={date}>
              {view.moment}
            </Moment>
            {view.drawing ? (
              <section className="flex flex-col gap-4 px-6 pt-12">
                <Eyebrow as="h2">Su dibujo</Eyebrow>
                <figure className="relative m-0 aspect-[4/3] w-full overflow-hidden bg-paper">
                  <PrivateImage image={view.drawing} fit="contain" />
                </figure>
              </section>
            ) : null}
            {behind}
            <NightBlock
              eyebrow="Para esta semana en casa"
              question={view.question}
              guidance={view.guidance}
              quoted={false}
            />
            {myReplies}
            <section className="flex flex-col gap-3 px-6 pt-8" data-print="hide">
              {replyAction(`Contarle ${toTutor(a.tutorTitle)} cómo les fue`)}
              <p className="m-0 text-14 text-muted">{tieShortWords(earlyYearsNote(a))}</p>
            </section>
          </>
        }
      />
    );
  }

  // ── V01 · Global Primary ─────────────────────────────────────────────────────────────
  return (
    <Spread
      stage={STAGE_ATTR[stage]}
      top={top}
      footer={footer}
      strip={strip}
      left={
        <>
          {hero}
          {nameBlock}
        </>
      }
      right={
        <>
          <Moment signedBy={signedBy} date={date}>
            {view.moment}
          </Moment>
          {view.childWords ? (
            <ChildWords quote={view.childWords} caption={choseToShare(a, view.age)} />
          ) : null}
          {behind}
          <NightBlock
            eyebrow="Pregunta para la cena"
            question={view.question}
            guidance={view.guidance}
            footnote={
              view.ruta
                ? `Práctica de ${MONTHS_LONG[view.ruta.month - 1]} · Ruta de familias`
                : null
            }
          />
          {myReplies}
          <section className="flex flex-col gap-3 px-6 pt-12" data-print="hide">
            <h2 className="m-0 font-voice text-30 leading-[1.1] font-semibold">
              Después de la cena, cuéntenos cómo les fue.
            </h2>
            {replyAction(view.canReplyByVoice ? "Responder con mi voz" : "Escribir mi respuesta")}
          </section>
        </>
      }
    />
  );
}

/** «Sem 12 de 40 · su Momento 11 de este año», under the strip. */
function stripLine(view: WindowView, year: FamilyYear) {
  const last = year.weeks.at(-1)?.number ?? view.week.number;
  const n = year.windows.findIndex((w) => w.id === view.id) + 1;
  const which =
    n === 1 ? "su primer Momento del año" : n > 1 ? `su Momento ${n} de este año` : null;
  return [`Sem\u00a0${view.week.number} de ${last}`, which].filter(Boolean).join(" · ");
}

/**
 * The window at every width. Under 768 px: one column, the window full bleed, as designed
 * for the phone (the strip after the actions). From 768 px: two columns inside 1200 px. The
 * signature (the window, the name, where the week sits in the year) stays on the left and in
 * view; what was seen, what is behind it, the dinner question and the reply read on the
 * right. The hero and the name block stay siblings so the name still rises as the shutters
 * clear (globals.css). Columns use `display: contents` on a phone, so the DOM order is one.
 * From 768 px both columns cancel the 24 px phone margin their blocks carry, so text lines up
 * with the page edge (the bar, the footer); filled fields (the window, the stage field) take
 * the margin back and stand at the same edge.
 */
function Spread({
  stage,
  top,
  left,
  right,
  strip = null,
  footer,
}: {
  stage?: "early-years" | "global-primary" | "global-secondary";
  top: ReactNode;
  left: ReactNode;
  right: ReactNode;
  strip?: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div data-stage={stage} className="min-h-dvh bg-ground text-night">
      <div className="mx-auto flex min-h-dvh w-full max-w-(--container-column) flex-col md:box-content md:w-auto md:max-w-(--container-page) md:px-8 lg:px-12">
        <div className="md:-mx-6">{top}</div>
        <main className="flex flex-1 flex-col md:grid md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:grid-rows-[auto_1fr] md:gap-x-8 md:pt-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-x-16">
          <div className="contents md:sticky md:top-6 md:col-start-1 md:row-span-2 md:-mx-6 md:flex md:min-w-0 md:flex-col md:self-start md:[&>.fp-window]:mx-6">
            {left}
            {strip ? <div className="order-1 md:order-none">{strip}</div> : null}
          </div>
          <div className="contents md:col-start-2 md:row-span-2 md:-mx-6 md:flex md:min-w-0 md:flex-col md:[&>*:first-child]:mt-0 md:[&>*:first-child]:pt-0 md:[&>[data-print=night]]:mx-6">
            {right}
          </div>
          <div className="order-2 md:order-none md:col-span-2 md:-mx-6">{footer}</div>
        </main>
      </div>
    </div>
  );
}

/** A resized private image (photo or drawing): no download affordance, never indexed. */
function PrivateImage({
  image,
  fit,
}: {
  image: { src: string; srcSet: string; alt: string };
  fit: "cover" | "contain";
}) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- private, signed, already resized */}
      <img
        src={image.src}
        srcSet={image.srcSet}
        sizes="(min-width: 560px) 512px, calc(100vw - 48px)"
        alt={image.alt}
        loading="lazy"
        decoding="async"
        draggable={false}
        className={`absolute inset-0 h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"}`}
      />
      <div aria-hidden="true" className="absolute inset-0" />
    </>
  );
}

function Confirmation({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="status" className="flex flex-col gap-1 border-t border-line pt-3">
      <p className="m-0 font-voice text-24 leading-[1.15] font-semibold">{title}</p>
      <p className="m-0 text-muted">{children}</p>
    </div>
  );
}

/** The guardian's own replies to this window (never anyone else's). */
function MyReplies({ view, a }: { view: WindowView; a: Addressing }) {
  return (
    <section className="mx-6 mt-12 flex flex-col gap-3 rounded-panel surface-paper p-6">
      <Eyebrow as="h2">
        {view.myReplies.length > 1
          ? `Sus ${numberWord(view.myReplies.length)} respuestas`
          : "Su respuesta"}
      </Eyebrow>
      {view.myReplies.map((r) => (
        <div key={r.id} className="flex flex-col gap-3">
          {r.text ? (
            <p className="hang-quote m-0 font-voice text-24 leading-[1.2] font-medium italic">
              «{r.text}»
            </p>
          ) : null}
          {r.audioUrl && r.audioSeconds ? (
            <>
              <AudioPlayButton src={r.audioUrl} seconds={r.audioSeconds} label="Escucharla" />
              {r.transcript ? (
                <p className="hang-quote m-0 font-voice text-24 leading-[1.2] font-medium italic">
                  «{r.transcript}»
                </p>
              ) : null}
            </>
          ) : null}
          <Record>
            Enviada el {formatShortDate(r.createdAt)} · solo la ven usted y{" "}
            {tutorRoleLine(a.tutorTitle)}
          </Record>
        </div>
      ))}
    </section>
  );
}
