import { AudioPlayButton, Button, EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, numberWord } from "@/lib/format";
import { loadInbox, type InboxConversation, type InboxReply } from "@/lib/replies/inbox";
import { requestClock } from "@/lib/request-clock";

import { acknowledgeAction, acknowledgeConversationAction } from "./actions";

export const metadata = { title: "Respuestas" };

/**
 * Family replies waiting for the tutor (E7-03), with the 24-hour promise (E7-04), and the
 * families who asked for a conversation or accepted a hard week's proposal (first).
 */
export default async function Page() {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const inbox = await loadInbox(actor, now);
  const n = inbox.waiting.length;
  const talks = inbox.conversations;

  return (
    <main className="flex max-w-[880px] flex-col gap-12 px-6 pt-12 pb-16 lg:px-12">
      <header className="flex flex-col gap-4">
        <Eyebrow>Respuestas de las familias · {formatDateTime(now)}</Eyebrow>
        <h1 className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] lg:text-48">
          {n === 0
            ? "Todas las respuestas están leídas."
            : n === 1
              ? "Una respuesta espera su lectura."
              : `${numberWord(n, true)} respuestas esperan su lectura.`}
        </h1>
        <p className="m-0 max-w-[60ch] text-muted">
          Cada familia sabe que usted la lee en menos de 24 horas. Marcarla como leída se lo
          confirma.
        </p>
      </header>

      {talks.waiting.length > 0 ? (
        <section aria-labelledby="talks" className="flex flex-col">
          <Eyebrow as="h2" className="pb-3">
            <span id="talks">Piden conversar con usted</span>
          </Eyebrow>
          <ul className="m-0 list-none border-b border-line p-0">
            {talks.waiting.map((c) => (
              <ConversationRow key={c.id} request={c} />
            ))}
          </ul>
        </section>
      ) : null}

      {n === 0 && inbox.acknowledged.length === 0 && talks.waiting.length === 0 ? (
        <EmptyState title="Todavía no hay respuestas.">
          Cuando una familia responda a la pregunta de la semana, la verá aquí.
        </EmptyState>
      ) : null}

      {n > 0 ? (
        <section aria-labelledby="waiting" className="flex flex-col">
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
        <section aria-labelledby="read" className="flex flex-col">
          <Eyebrow as="h2" className="pb-3">
            <span id="read">Ya leídas</span>
          </Eyebrow>
          <ul className="m-0 list-none border-b border-line p-0">
            {inbox.acknowledged.map((r) => (
              <ReplyRow key={r.id} reply={r} />
            ))}
          </ul>
        </section>
      ) : null}

      {talks.acknowledged.length > 0 ? (
        <section aria-labelledby="talks-done" className="flex flex-col">
          <Eyebrow as="h2" className="pb-3">
            <span id="talks-done">Conversaciones atendidas</span>
          </Eyebrow>
          <ul className="m-0 list-none border-b border-line p-0">
            {talks.acknowledged.map((c) => (
              <ConversationRow key={c.id} request={c} />
            ))}
          </ul>
        </section>
      ) : null}
    </main>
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
          ? "Acepta la propuesta que usted le hizo en la ventana."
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

function ReplyRow({ reply }: { reply: InboxReply }) {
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
        <blockquote className="m-0 font-voice text-24 leading-[1.25]">«{reply.text}»</blockquote>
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
