import type { ReactNode } from "react";

import { StaffPageHead } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { AudioPlayButton, Button, EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { Figure, Steps } from "@/components/viz";
import { mySections } from "@/lib/academics/attendance";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, numberWord } from "@/lib/format";
import { loadInbox, type InboxConversation, type InboxReply } from "@/lib/replies/inbox";
import type { StageIconName } from "@/components/stage";
import type { Stage } from "@/lib/domain/enums";
import { requestClock } from "@/lib/request-clock";
import { loadReplyWeek, type ReplyWeek } from "@/lib/review/figures";

import { acknowledgeAction, acknowledgeConversationAction } from "./actions";

export const metadata = { title: "Respuestas" };

/**
 * Family replies waiting for the tutor (E7-03), with the 24-hour promise (E7-04), and the
 * families who asked for a conversation or accepted a hard week's proposal (first).
 * A tutor of one section reads them inside that section's frame; anyone else (several
 * sections, psychology) reads them on the host's ground.
 */
export default async function Page() {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const [inbox, week, sections] = await Promise.all([
    loadInbox(actor, now),
    loadReplyWeek(actor, now),
    mySections(actor),
  ]);
  const tutorOf = sections.filter((s) => s.tutor);
  const own = tutorOf.length === 1 ? tutorOf[0]! : null;
  const n = inbox.waiting.length;
  const talks = inbox.conversations;
  const empty = n === 0 && inbox.acknowledged.length === 0 && talks.waiting.length === 0;
  const aside = talks.waiting.length > 0 || inbox.acknowledged.length > 0;
  const split = n > 0 && aside;

  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="respuestas"
        eyebrow={<>Respuestas de las familias · {formatDateTime(now)}</>}
        title={
          n === 0
            ? "Todas las respuestas están leídas."
            : n === 1
              ? "Una respuesta espera su lectura."
              : `${numberWord(n, true)} respuestas esperan su lectura.`
        }
        titleClassName="max-w-[18ch]"
        lead="Cada familia sabe que usted la lee en menos de 24 horas. Marcarla como leída se lo confirma."
        meet={{
          icon: "comunicacion",
          words: "La familia ve en Comunicación que usted la leyó",
          stage: own?.stage,
        }}
      />

      <Body
        own={own}
        counts={[
          { icon: "respuestas", text: n === 0 ? "Respuestas al día" : `${n} por leer` },
          ...(talks.waiting.length > 0
            ? [
                {
                  icon: "comunicacion" as const,
                  text: `${talks.waiting.length} ${talks.waiting.length === 1 ? "pide" : "piden"} conversar`,
                },
              ]
            : []),
        ]}
      >
        {week && week.delivered > 0 ? <WeekAtHome week={week} /> : null}
        {empty && talks.acknowledged.length === 0 ? (
          <EmptyState title="Todavía no hay respuestas.">
            Cuando una familia responda a la pregunta de la semana, la verá aquí.
          </EmptyState>
        ) : (
          <div
            className={cn(
              "grid gap-12",
              split &&
                "lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:grid-rows-[auto_auto_auto_1fr] lg:items-start xl:gap-x-16",
            )}
          >
            {talks.waiting.length > 0 ? (
              <section
                aria-labelledby="talks"
                data-live-kinds="conversacion"
                className={cn("flex min-w-0 flex-col", split && "lg:col-start-2 lg:row-start-1")}
              >
                <Eyebrow as="h2" className="pb-3">
                  <span id="talks">Piden conversar con usted</span>
                </Eyebrow>
                <ul
                  className={cn(
                    "m-0 grid list-none border-b border-line p-0 md:grid-cols-2 md:gap-x-8",
                    split && "lg:grid-cols-1",
                  )}
                >
                  {talks.waiting.map((c) => (
                    <ConversationRow key={c.id} request={c} />
                  ))}
                </ul>
              </section>
            ) : null}

            {n > 0 ? (
              <section
                aria-labelledby="waiting"
                data-live-kinds="respuesta"
                className={cn(
                  "flex max-w-[880px] min-w-0 flex-col",
                  split && "lg:col-start-1 lg:row-span-4 lg:row-start-1",
                )}
              >
                <Eyebrow as="h2" className="pb-3">
                  <span id="waiting">Por leer</span>
                </Eyebrow>
                <ul className="m-0 list-none border-b border-line p-0">
                  {inbox.waiting.map((r) => (
                    <ReplyRow key={r.id} reply={r} />
                  ))}
                </ul>
              </section>
            ) : null}

            {inbox.acknowledged.length > 0 ? (
              <section
                aria-labelledby="read"
                className={cn("flex max-w-[880px] min-w-0 flex-col", split && "lg:col-start-2")}
              >
                <Eyebrow as="h2" className="pb-3">
                  <span id="read">Ya leídas</span>
                </Eyebrow>
                <ul className="m-0 list-none border-b border-line p-0">
                  {inbox.acknowledged.map((r) => (
                    <ReplyRow key={r.id} reply={r} compact={split} />
                  ))}
                </ul>
              </section>
            ) : null}

            {talks.acknowledged.length > 0 ? (
              <section
                aria-labelledby="talks-done"
                className={cn("flex min-w-0 flex-col", split && "lg:col-start-2")}
              >
                <Eyebrow as="h2" className="pb-3">
                  <span id="talks-done">Conversaciones atendidas</span>
                </Eyebrow>
                <ul
                  className={cn(
                    "m-0 grid list-none border-b border-line p-0 md:grid-cols-2 md:gap-x-8",
                    split && "lg:grid-cols-1",
                  )}
                >
                  {talks.acknowledged.map((c) => (
                    <ConversationRow key={c.id} request={c} />
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </Body>
    </main>
  );
}

/** A tutor's one section frames the replies; otherwise they sit on the host's ground. */
function Body({
  own,
  counts,
  children,
}: {
  own: { name: string; stage: Stage } | null;
  counts: { icon: StageIconName; text: string }[];
  children: ReactNode;
}) {
  if (!own) return <div className="flex flex-col gap-12">{children}</div>;
  return (
    <SectionFrame stage={own.stage} section={own.name} role="tutor" counts={counts}>
      {children}
    </SectionFrame>
  );
}

/** The latest delivered week, at home: delivered, answered, every answer read. Counts only. */
function WeekAtHome({ week }: { week: ReplyWeek }) {
  const unread = week.replied - week.read;
  return (
    <Figure
      className="max-w-[720px]"
      eyebrow={`La semana ${week.weekNumber} en casa`}
      caption={`De los ${numberWord(week.delivered)} Momentos que llegaron a casa: en cuántos respondió la familia y en cuántos usted ya leyó la respuesta. Solo cuentas.`}
      source={`Momentos entregados · ${week.weekLabel}`}
    >
      <Steps
        steps={[
          { key: "llegaron", label: "Llegaron a casa", n: week.delivered },
          { key: "respondieron", label: "Con respuesta", n: week.replied },
          {
            key: "leidas",
            label: "Leídas por usted",
            n: week.read,
            note: unread > 0 ? `${unread} por leer` : undefined,
            href: unread > 0 ? "#waiting" : undefined,
          },
        ]}
        of={Math.max(1, week.delivered)}
        unit={{ one: "Momento", other: "Momentos" }}
        label="La semana en casa, paso a paso"
      />
    </Figure>
  );
}

function ConversationRow({ request: c }: { request: InboxConversation }) {
  const who = `${c.guardianName}${c.relationship ? `, ${c.relationship}` : ""}`;
  return (
    <li className="flex flex-col gap-3 border-t border-line py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="m-0 text-16 font-semibold">
          {c.studentName} <span className="font-normal text-muted">· {who}</span>
        </h3>
        {c.acknowledgedAt ? (
          <Record>
            Atendida · {formatDateTime(c.acknowledgedAt)}
            {c.acknowledgedBy ? ` · ${c.acknowledgedBy}` : ""}
          </Record>
        ) : c.hardWeek ? (
          <Record tone="inherit" className="font-medium text-gp-deep">
            Semana difícil
          </Record>
        ) : null}
      </div>
      <p className="m-0 text-16">
        {c.kind === "acepta_propuesta"
          ? "Acepta la propuesta que usted le hizo en el Momento."
          : "Pide hablar con usted esta semana."}
      </p>
      <Record>
        {c.weekLabel} · lo pidió el {formatDateTime(c.createdAt)}
      </Record>
      {!c.acknowledgedAt ? (
        <form action={acknowledgeConversationAction} className="pt-1">
          <input type="hidden" name="requestId" value={c.id} />
          <Button type="submit" variant="secondary">
            Ya lo atiendo
          </Button>
        </form>
      ) : null}
    </li>
  );
}

function PromiseLine({ reply }: { reply: InboxReply }) {
  const p = reply.promise;
  if (p.kind === "acknowledged")
    return (
      <Record>
        Leída · {formatDateTime(reply.acknowledgedAt!)}
        {reply.acknowledgedBy ? ` · ${reply.acknowledgedBy}` : ""}
      </Record>
    );
  if (p.kind === "overdue")
    return (
      <Record tone="inherit" className="font-medium text-gp-deep">
        {p.hoursLate <= 24
          ? `Venció hace ${p.hoursLate} h`
          : `Venció el ${formatDateTime(reply.dueAt)}`}
      </Record>
    );
  return (
    <Record
      tone="inherit"
      className={cn(p.kind === "due_soon" ? "font-medium text-gp-deep" : "text-muted")}
    >
      {p.kind === "due_soon" ? `Quedan ${p.hoursLeft} h · ` : ""}Léala antes del{" "}
      {formatDateTime(reply.dueAt)}
    </Record>
  );
}

function ReplyRow({ reply, compact = false }: { reply: InboxReply; compact?: boolean }) {
  const waiting = !reply.acknowledgedAt;
  const who = `${reply.guardianName}${reply.relationship ? `, ${reply.relationship}` : ""}`;
  return (
    <li className="flex flex-col gap-3 border-t border-line py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="m-0 text-16 font-semibold">
          {reply.studentName} <span className="font-normal text-muted">· {who}</span>
        </h3>
        <PromiseLine reply={reply} />
      </div>
      <Record>
        {reply.weekLabel} · respondió el {formatDateTime(reply.createdAt)}
      </Record>
      {reply.windowQuestion ? (
        <p className="m-0 text-14 text-muted">Sobre la pregunta «{reply.windowQuestion}»</p>
      ) : null}
      {reply.text ? (
        <blockquote
          className={cn("m-0 font-voice leading-[1.25]", compact ? "text-20" : "text-24")}
        >
          «{reply.text}»
        </blockquote>
      ) : null}
      {reply.audio ? (
        <div className="flex flex-col gap-2">
          <div className="self-start">
            <AudioPlayButton
              src={reply.audio.url}
              seconds={reply.audio.seconds}
              label="Escuchar su nota de voz"
            />
          </div>
          {reply.transcript ? (
            <p className="m-0 font-voice text-20 leading-[1.3]">
              <span className="sr-only">Transcripción: </span>«{reply.transcript}»
            </p>
          ) : (
            <p className="m-0 text-14 text-muted">La transcripción aún no está lista.</p>
          )}
        </div>
      ) : null}
      {reply.mapaAgreement ? (
        <p className="m-0 text-14">La familia está de acuerdo con la meta del Mapa Personal.</p>
      ) : null}
      {waiting && reply.reminderSentAt ? (
        <Record>Le recordamos por correo el {formatDateTime(reply.reminderSentAt)}</Record>
      ) : null}
      {waiting ? (
        <form action={acknowledgeAction} className="pt-1">
          <input type="hidden" name="replyId" value={reply.id} />
          <Button type="submit" variant="secondary">
            Marcar como leída
          </Button>
        </form>
      ) : null}
    </li>
  );
}
