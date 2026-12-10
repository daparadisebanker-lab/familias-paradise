import type { ReactNode } from "react";

import {
  AudioPlayButton,
  Button,
  ButtonLink,
  ChildWords,
  DataRow,
  DataSection,
  Eyebrow,
  FamilyScreen,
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
import type { WindowView } from "@/lib/family/queries";
import { formatArrival } from "@/lib/family/week";
import {
  formatSection,
  formatShortDate,
  formatWeekLabel,
  numberWord,
  tieShortWords,
} from "@/lib/format";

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
}: {
  view: WindowView;
  now: Date;
  initiallyOpen: boolean;
  requestFailed: boolean;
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
          ? `La próxima ventana llega ${formatArrival(view.nextArrival, now)}`
          : undefined
      }
      note={whoCanSee(a, { studentSeesIt: stage === "global_secondary", hardWeek: hard })}
    />
  );
  const top = <TopBar home="/" right={formatWeekLabel(view.week)} className="print:hidden" />;
  const signedBy = view.author
    ? signature(view.author.name, a.tutorTitle, view.author.isSectionTutor)
    : capitalise(tutorRoleLine(a.tutorTitle));
  const date = view.observedOn
    ? formatShortDate(view.observedOn)
    : formatShortDate(view.week.ends_on);
  const threadLink = (variant: "primary" | "text") => (
    <ButtonLink href={`/hilo/${view.student.id}`} variant={variant} prefetch={false}>
      {view.yearCount > 1
        ? `Ver las ${view.yearCount} ventanas de este año`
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
      <FamilyScreen>
        {top}
        <main className="flex flex-1 flex-col">
          <header className="flex flex-col gap-4 px-6 pt-16">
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
                {capitalise(tutorRoleLine(a.tutorTitle))} ya sabe que quiere conversar esta semana y
                le escribirá para acordar el día y la hora.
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
          {footer}
        </main>
      </FamilyScreen>
    );
  }

  const stageLabel = `${formatSection(view.student.sectionName)} · ${STAGE_LABEL[stage]}`;

  // ── V05 · Global Secondary: the student writes it, the tutor adds one line ──────────
  if (view.variant === "global_secondary") {
    const studentWrote = view.draftedBy === "student";
    return (
      <FamilyScreen stage={STAGE_ATTR[stage]}>
        {top}
        <main className="flex flex-1 flex-col">
          <header className="flex flex-col gap-4 bg-stage px-6 pt-12 pb-8 text-night">
            <Eyebrow tone="inherit">
              {studentWrote ? writesThisWeek(a) : "Ventana de la semana"}
            </Eyebrow>
            {/* The stage field is the stage mark here: the tag carries no square of its own. */}
            <div className="flex flex-col gap-3">
              <h1 className="m-0 font-voice text-76 leading-[0.95] font-semibold tracking-[-0.03em] break-words">
                {view.student.firstName}
              </h1>
              <div className="font-mono text-12 tracking-[0.06em] uppercase">
                {stageLabel}
                {view.age !== null ? ` · ${view.age}\u00a0años` : ""}
              </div>
            </div>
          </header>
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
          {view.photo ? (
            <figure className="relative mx-6 mt-8 mb-0 aspect-[3/2] overflow-hidden bg-stage-tint">
              <PrivateImage image={view.photo} fit="cover" />
            </figure>
          ) : null}
          {view.tutorLine ? (
            <section className="mx-6 mt-12 flex flex-col gap-3 bg-paper p-6">
              <Eyebrow as="h2">Una línea de {tutorRoleLine(a.tutorTitle)}</Eyebrow>
              <p className="m-0 font-voice text-24 leading-[1.2] font-semibold">{view.tutorLine}</p>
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
          {footer}
        </main>
      </FamilyScreen>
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
      <FamilyScreen stage={STAGE_ATTR[stage]}>
        {top}
        <main className="flex flex-1 flex-col">
          {hero}
          {nameBlock}
          {view.childWords ? (
            <ChildWords
              variant="early-years"
              quote={view.childWords}
              audio={view.childAudio}
              eyebrow="En sus palabras"
            />
          ) : null}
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
          {footer}
        </main>
      </FamilyScreen>
    );
  }

  // ── V01 · Global Primary ─────────────────────────────────────────────────────────────
  return (
    <FamilyScreen stage={STAGE_ATTR[stage]}>
      {top}
      <main className="flex flex-1 flex-col">
        {hero}
        {nameBlock}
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
            view.ruta ? `Práctica de ${MONTHS_LONG[view.ruta.month - 1]} · Ruta de familias` : null
          }
        />
        {myReplies}
        <section className="flex flex-col gap-3 px-6 pt-12" data-print="hide">
          <h2 className="m-0 font-voice text-30 leading-[1.1] font-semibold">
            Después de la cena, cuéntenos cómo les fue.
          </h2>
          {replyAction(view.canReplyByVoice ? "Responder con mi voz" : "Escribir mi respuesta")}
        </section>
        {footer}
      </main>
    </FamilyScreen>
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
    <section className="mx-6 mt-12 flex flex-col gap-3 bg-paper p-6">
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
