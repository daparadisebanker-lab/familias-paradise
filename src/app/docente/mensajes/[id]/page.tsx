import { notFound } from "next/navigation";
import { z } from "zod";

import { StaffPageHead } from "@/components/docente/parts";
import { closeAction, replyAction } from "@/components/mensajes/actions";
import { Composer } from "@/components/mensajes/Composer";
import { TeamPanel } from "@/components/mensajes/TeamPanel";
import { Thread } from "@/components/mensajes/Thread";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { Button, Record, TextLink, cn } from "@/components/ui";
import { Pill } from "@/components/vivo";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { TOPICS, waitingWords } from "@/lib/conversations/model";
import { loadConversation, loadInvitable } from "@/lib/conversations/store";
import { formatDateTime } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Conversación" };

/** SW-06 · one case: what the family reads on the left, what only the team reads beside it. */
export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const c = await loadConversation(actor, id.data);
  if (!c) notFound();
  const invitable = c.head.open ? await loadInvitable(actor, c.head.id) : [];
  const now = (await requestClock()).now();
  const w = waitingWords(c.head, now);
  const notes = c.messages.filter((m) => m.internal).length;
  return (
    <main
      className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}
      data-live-kinds="mensaje caso"
    >
      <StaffPageHead
        icon="comunicacion"
        eyebrow={`${c.head.student} · ${c.head.section} · ${TOPICS[c.head.topic]}`}
        title={c.head.subject}
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Pill tone={w.late ? "night" : "paper"}>{w.words}</Pill>
          <TextLink href="/docente/mensajes" className="inline-flex min-h-[44px] items-center">
            Todos los mensajes
          </TextLink>
          <TextLink href="#equipo" className="inline-flex min-h-[44px] items-center lg:hidden">
            Notas internas ({notes})
          </TextLink>
        </div>
      </StaffPageHead>
      <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <section aria-labelledby="con-la-familia" className="flex min-w-0 flex-col gap-6">
          <h2 id="con-la-familia" className="m-0 text-20 font-semibold">
            Con {c.head.guardian}, familia de {c.head.firstName}
          </h2>
          {c.readsFrom ? (
            <Record>Usted lee esta conversación desde el {formatDateTime(c.readsFrom)}</Record>
          ) : null}
          <Thread messages={c.messages} side="colegio" people={c.people} />
          <div className="border-t border-line pt-6">
            <Composer
              name="familia"
              action={replyAction}
              id={c.head.id}
              label={`Mensaje para ${c.head.guardian}`}
              submit={`Enviar a la familia de ${c.head.firstName}`}
              rows={4}
            />
          </div>
          {c.head.open ? (
            <form action={closeAction}>
              <input type="hidden" name="id" value={c.head.id} />
              <Button type="submit" variant="text">
                Cerrar la conversación
              </Button>
            </form>
          ) : (
            <p className="m-0 text-14 text-muted">
              Está cerrada. Un mensaje nuevo la abre otra vez.
            </p>
          )}
        </section>
        <TeamPanel
          id={c.head.id}
          me={actor.id}
          messages={c.messages}
          people={c.people}
          invitable={invitable}
          open={c.head.open}
        />
      </div>
    </main>
  );
}
