import Link from "next/link";

import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { ButtonLink, EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { ArrowCircle, Initials, Pill } from "@/components/vivo";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { TOPICS, waitingWords } from "@/lib/conversations/model";
import { loadStaffConversations, type StaffConversation } from "@/lib/conversations/store";
import { formatDateTime, numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Mensajes" };

/**
 * SW-06 · the conversations this person is in, and no other: first a review someone asked
 * of them, then what waits for the school (the oldest wait first), then the rest.
 */
export default async function MessagesPage() {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const all = await loadStaffConversations(actor);
  const first = all.filter((c) => c.open && (c.review || c.waitingOn === "colegio"));
  const rest = all.filter((c) => !first.includes(c));
  const n = first.length;
  return (
    <main
      className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}
      data-live-kinds="mensaje caso"
    >
      <StaffPageHead
        icon="comunicacion"
        eyebrow={`Mensajes · ${formatDateTime(now)}`}
        title={
          n === 0
            ? "Nadie espera su respuesta."
            : n === 1
              ? "Una conversación le espera."
              : `${numberWord(n, true)} conversaciones le esperan.`
        }
        lead="Aquí están solo las conversaciones en las que usted participa. El colegio responde antes de 24 horas."
        meet={{ icon: "comunicacion", words: "La familia la lee en Comunicación" }}
      />
      <ButtonLink href="/docente/mensajes/nuevo" variant="secondary" className="self-start">
        Escribir a una familia
      </ButtonLink>
      {all.length === 0 ? (
        <EmptyState title="Todavía no hay conversaciones.">
          Cuando una familia escriba, o alguien del equipo le pida una revisión, la verá aquí.
        </EmptyState>
      ) : (
        <>
          <List title="Le esperan" items={first} now={now} />
          <List title={n ? "Las demás" : "Conversaciones"} items={rest} now={now} />
        </>
      )}
    </main>
  );
}

function List({ title, items, now }: { title: string; items: StaffConversation[]; now: Date }) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <Eyebrow as="h2">{title}</Eyebrow>
      <ul
        className="m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6"
        data-conversations
      >
        {items.map((c) => {
          const w = waitingWords(c, now);
          return (
            <li key={c.id} className="border-t border-line first:border-0">
              <Link
                href={`/docente/mensajes/${c.id}`}
                prefetch={false}
                data-conversation={c.id}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 py-4 text-night no-underline transition-state hover:bg-paper"
              >
                <Initials name={c.student} />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-voice text-24 leading-[1.15] font-semibold">
                      {c.subject}
                    </span>
                    <Pill tone={c.review || w.late ? "night" : "paper"}>
                      {c.review ? "Le piden una revisión" : w.words}
                    </Pill>
                  </span>
                  <span>
                    {c.student} · escribe con {c.guardian}
                  </span>
                  <Record>
                    {c.section} · {TOPICS[c.topic]} · {formatDateTime(c.lastAt)}
                  </Record>
                </span>
                <ArrowCircle className="max-tablet:hidden" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
