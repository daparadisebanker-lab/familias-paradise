import { notFound } from "next/navigation";
import { z } from "zod";

import { replyAction } from "@/components/mensajes/actions";
import { Composer } from "@/components/mensajes/Composer";
import { Thread } from "@/components/mensajes/Thread";
import { Record } from "@/components/ui";
import { Initials, Pill } from "@/components/vivo";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { familyWaitingWords, roleWords, TOPICS } from "@/lib/conversations/model";
import { loadConversation } from "@/lib/conversations/store";

import { FamilyFrame } from "../FamilyFrame";

export const metadata = { title: "Conversación" };

/** SW-06 · one conversation as the guardian who opened or received it reads it. */
export default async function ConversationRoute({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const c = await loadConversation(actor, id.data);
  if (!c) notFound();
  const inside = c.people.filter((p) => !p.leftAt);
  return (
    <FamilyFrame
      back={`/comunicacion?hijo=${c.head.studentId}`}
      eyebrow={`${c.head.firstName} · ${TOPICS[c.head.topic]}`}
      title={c.head.subject}
      lede={<Pill tone="paper">{familyWaitingWords(c.head)}</Pill>}
    >
      <div
        className="grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]"
        data-live-kinds="mensaje caso"
      >
        <div className="flex min-w-0 flex-col gap-6">
          <Thread messages={c.messages} side="familia" people={c.people} />
          <div className="border-t border-line pt-6">
            <Composer
              name="familia"
              action={replyAction}
              id={c.head.id}
              label="Su mensaje"
              submit="Enviar"
              rows={4}
            />
          </div>
        </div>
        <section
          aria-labelledby="quienes"
          className="flex flex-col gap-4 border-t border-line pt-6 lg:rounded-panel lg:border-0 lg:surface-paper lg:p-6"
        >
          <h2 id="quienes" className="m-0 text-16 font-semibold">
            Quién lee esta conversación
          </h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0" data-people>
            {inside.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <Initials name={p.name} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{p.name}</span>
                  <Record>{roleWords(p)}</Record>
                </span>
              </li>
            ))}
          </ul>
          <p className="m-0 text-14 text-muted">
            Otros apoderados de {c.head.firstName} no la ven.
          </p>
        </section>
      </div>
    </FamilyFrame>
  );
}
