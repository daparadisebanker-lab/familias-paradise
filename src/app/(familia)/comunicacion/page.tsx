import Link from "next/link";
import { notFound } from "next/navigation";

import { DateBlock } from "@/components/calendar/DateBlock";
import { SpaceFrame, SpaceSection } from "@/components/espacios";
import { ReachBlock } from "@/components/espacios/Reach";
import { ButtonLink, Record } from "@/components/ui";
import { Pill } from "@/components/vivo";
import { KIND_LABEL } from "@/lib/announcements/model";
import { loadReceivedAnnouncements } from "@/lib/announcements/store";
import { eventSourceLine } from "@/lib/calendar/events";
import type { CalendarEvent } from "@/lib/calendar/types";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { familyWaitingWords, TOPICS } from "@/lib/conversations/model";
import { loadFamilyConversations } from "@/lib/conversations/store";
import { capitalise, tutorRoleLine } from "@/lib/family/addressing";
import { loadSpaceChildren } from "@/lib/family/spaces";
import { dayMonth, loadConversation, type ThreadTurn } from "@/lib/family/spaces/comunicacion";
import { formatSection, formatShortDate, limaDateKey } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Comunicación" };

const SHOWN = 6;

/**
 * Comunicación (owner's brief §3): the family's conversation with the tutor, one thread per
 * child, not a feed. First the conversations the family can start (SW-06), then the school's
 * announcements (SW-03). Each Momento the school sent, the family's reply and whether the tutor
 * read it, a request to talk and whether it was attended; then the notices that reach the
 * child's section, and how the school reaches the family (WhatsApp and phone). Everything is
 * read as the guardian: a family sees its own replies only.
 */
export default async function ComunicacionRoute({
  searchParams,
}: {
  searchParams: Promise<{ hijo?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const now = (await requestClock()).now();
  const hijo = (await searchParams).hijo;
  const siblings = await loadSpaceChildren(actor);
  const chosen = siblings.find((c) => c.id === hijo) ?? siblings[0];
  if (!chosen) notFound();
  const c = await loadConversation(actor, chosen.id, now);
  if (!c) notFound();
  const { child } = c;
  const [talks, announcements] = await Promise.all([
    loadFamilyConversations(actor, child.id),
    loadReceivedAnnouncements(actor, now),
  ]);
  const name = child.firstName;
  const tutor = tutorRoleLine(child.tutorTitle);
  const latest = c.turns[0] ?? null;
  const today = limaDateKey(now);
  const ahead = c.notices.filter((e) => (e.end ?? e.date) >= today);
  const before = c.notices
    .filter((e) => (e.end ?? e.date) < today)
    .reverse()
    .slice(0, 4);

  return (
    <SpaceFrame
      space="comunicacion"
      child={child}
      siblings={siblings}
      hrefFor={(sid) => `/comunicacion?hijo=${sid}`}
      eyebrow={`Comunicación · ${formatSection(child.sectionName)}`}
      title={`Su conversación sobre ${name}`}
      lede={
        <p className="m-0">
          Cada viernes llega un Momento de {name}. Lo que ustedes responden le llega a {tutor}, y
          aquí ven cuándo lo leyó.
        </p>
      }
      records={[
        child.tutorName
          ? `${capitalise(tutor)}: ${child.tutorName}`
          : `${capitalise(tutor)} de ${formatSection(child.sectionName)}`,
        "Datos de ejemplo: estudiantes y registros ficticios",
      ]}
      bar={`${child.schoolYear} · ${formatSection(child.sectionName)}`}
      live={["mensaje", "caso", "respuesta", "ventana_entregada", "evento", "comunicado"]}
      offsetMs={clockOffsetMs(now)}
    >
      <SpaceSection
        id="conversaciones"
        title="Sus conversaciones con el colegio"
        liveKinds="mensaje caso"
        liveStudent={child.id}
        lede={
          <p className="m-0">
            Escriba cuando lo necesite: le llega a {tutor}, y el colegio responde antes de 24 horas.
          </p>
        }
      >
        <ButtonLink
          href={`/comunicacion/nueva?hijo=${child.id}`}
          className="self-start tablet:w-auto"
        >
          Escribir al colegio
        </ButtonLink>
        {talks.length ? (
          <ul
            className="m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6"
            data-conversations
          >
            {talks.map((t) => (
              <li key={t.id} className="border-t border-line first:border-0">
                <Link
                  href={`/comunicacion/${t.id}`}
                  prefetch={false}
                  data-conversation={t.id}
                  className="flex flex-col items-start gap-2 py-4 no-underline transition-state hover:bg-paper"
                >
                  <span className="font-voice text-24 leading-[1.15] font-semibold">
                    {t.subject}
                  </span>
                  <Pill tone={t.open && t.waitingOn === "familia" ? "night" : "paper"}>
                    {t.open ? familyWaitingWords(t) : "Cerrada"}
                  </Pill>
                  <Record>
                    {TOPICS[t.topic]} · {formatShortDate(t.lastAt)}
                  </Record>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </SpaceSection>

      {announcements.length ? (
        <SpaceSection
          id="comunicados"
          title="Comunicados del colegio"
          liveKinds="comunicado"
          lede={<p className="m-0">Para todas las familias o para la etapa de sus hijos.</p>}
        >
          <ul className="m-0 list-none border-b border-line p-0" data-announcements>
            {announcements.map((a) => (
              <li
                key={a.id}
                className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 border-t border-line py-4"
              >
                <DateBlock date={a.from} size="sm" surface="paper" even />
                <div className="flex min-w-0 flex-col gap-1">
                  <Record>{KIND_LABEL[a.kind]}</Record>
                  <p className="m-0 font-semibold">{a.title}</p>
                  <p className="m-0 max-w-[60ch] text-14 whitespace-pre-line text-muted">
                    {a.body}
                  </p>
                  {a.actionHref && a.actionLabel ? (
                    <Link
                      href={a.actionHref}
                      prefetch={false}
                      className="inline-flex min-h-[44px] items-center self-start font-medium underline underline-offset-4"
                    >
                      {a.actionLabel}
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </SpaceSection>
      ) : null}

      <SpaceSection
        id="hilo"
        title="Los Momentos y sus respuestas"
        liveKinds="respuesta conversacion ventana_entregada"
        liveStudent={child.id}
        lede={
          <p className="m-0">
            Del más reciente al primero del año. Solo ustedes y el colegio ven sus respuestas.
          </p>
        }
      >
        {c.turns.length === 0 ? (
          <p className="m-0 font-voice text-30 leading-[1.15] font-semibold">
            Todavía no llega el primer Momento de {name}.
          </p>
        ) : (
          <ol className="m-0 flex list-none flex-col p-0" data-thread>
            {c.turns.slice(0, SHOWN).map((t, i) => (
              <Turn key={t.id} turn={t} tutor={tutor} first={i === 0} />
            ))}
          </ol>
        )}
        {c.turns.length > SHOWN ? (
          <Link
            href={`/hilo/${child.id}`}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center self-start font-medium underline underline-offset-4 transition-state hover:text-stage-deep"
          >
            Ver los {c.turns.length} Momentos del año
          </Link>
        ) : null}
      </SpaceSection>

      <SpaceSection
        id="avisos"
        title="Avisos del colegio"
        liveKinds="evento"
        lede={<p className="m-0">Los que llegan a la sección de {name}, con quién los registró.</p>}
      >
        {ahead.length + before.length === 0 ? (
          <p className="m-0 text-muted">Todavía no hay avisos para la sección.</p>
        ) : (
          <div className="flex flex-col gap-8">
            {ahead.length ? <Notices heading="Lo que viene" events={ahead} /> : null}
            {before.length ? <Notices heading="Anteriores" events={before} /> : null}
          </div>
        )}
      </SpaceSection>

      <ReachBlock
        eyebrow="Cómo hablar con el colegio"
        title="Aquí, desde un Momento, o por WhatsApp si es urgente"
        action={
          latest
            ? { href: `/ventana/${latest.id}/responder`, label: "Responder el último Momento" }
            : null
        }
      >
        <p className="m-0">
          Por el Momento, su mensaje queda junto a lo que {name} vivió esa semana. Para algo
          urgente, el colegio atiende por WhatsApp y por teléfono.
        </p>
      </ReachBlock>
    </SpaceFrame>
  );
}

function Turn({ turn, tutor, first }: { turn: ThreadTurn; tutor: string; first: boolean }) {
  const replied = turn.replies.length > 0;
  return (
    <li
      data-turn={turn.id}
      className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 border-t border-line py-6 tablet:gap-x-6"
    >
      <DateBlock date={turn.day} size="sm" surface="paper" />
      <div className="flex min-w-0 flex-col gap-2">
        <Record>Momento · {turn.label}</Record>
        <Link
          href={`/ventana/${turn.id}`}
          prefetch={false}
          className="flex min-h-[44px] items-center font-voice text-24 leading-[1.2] font-semibold underline decoration-line decoration-1 underline-offset-[6px] transition-state hover:decoration-current"
        >
          {turn.moment}
        </Link>
        <p className="hang-quote m-0 font-voice text-20 leading-[1.3] italic">«{turn.question}»</p>
      </div>
      <div className="col-start-2 flex min-w-0 flex-col gap-3">
        {turn.replies.map((r) => (
          <div
            key={r.id}
            className="flex flex-col gap-1 rounded-block surface-paper p-4"
            data-reply
          >
            <Record>Su respuesta · {formatShortDate(r.at)}</Record>
            <p className="m-0">
              {r.text ??
                r.transcript ??
                (r.audioSeconds
                  ? `Mensaje de voz · ${Math.round(r.audioSeconds)} s`
                  : "Mensaje de voz")}
            </p>
            <Record className="text-night">
              {r.readAt
                ? `Leída${r.readBy ? ` por ${r.readBy}` : ""} el ${dayMonth(r.readAt)}`
                : `${capitalise(tutor)} todavía no la lee`}
            </Record>
          </div>
        ))}
        {turn.requests.map((q, i) => (
          <div key={i} className="flex flex-col gap-1 border-l-2 border-night pl-4" data-request>
            <Record>
              {q.kind === "conversacion" ? "Usted pidió conversar" : "Usted aceptó la propuesta"} ·{" "}
              {formatShortDate(q.at)}
            </Record>
            <p className="m-0 text-14">
              {q.attendedAt
                ? `Atendido${q.attendedBy ? ` por ${q.attendedBy}` : ""} el ${dayMonth(q.attendedAt)}.`
                : "Todavía sin atender."}
            </p>
          </div>
        ))}
        {!replied ? (
          first ? (
            <Link
              href={`/ventana/${turn.id}/responder`}
              prefetch={false}
              className="inline-flex min-h-[48px] items-center self-start rounded-pill surface-button px-6 text-[15px] font-medium no-underline transition-state hover:bg-paper"
            >
              Responder este Momento
            </Link>
          ) : (
            <Record>Sin respuesta</Record>
          )
        ) : null}
      </div>
    </li>
  );
}

function Notices({ heading, events }: { heading: string; events: readonly CalendarEvent[] }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="m-0 type-record text-12 leading-[1.5] font-medium text-muted">{heading}</h3>
      <ul className="m-0 flex list-none flex-col p-0" data-notices>
        {events.map((e) => (
          <li
            key={e.id}
            className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 border-t border-line py-4"
          >
            <DateBlock date={e.date} end={e.end} size="sm" surface="paper" even />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="m-0 font-semibold">{e.title}</p>
              {e.body ? <p className="m-0 text-14 text-muted">{e.body}</p> : null}
              <Record>{eventSourceLine(e, "familia")}</Record>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
