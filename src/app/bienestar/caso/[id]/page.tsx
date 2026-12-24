import { notFound } from "next/navigation";
import { z } from "zod";

import { FollowupForm, NoteForm, RecordButton } from "@/components/bienestar/forms";
import { StaffPageHead, WorkState } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { Record, TextLink, cn } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, formatLongDate, limaDateKey } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { dueOf } from "@/lib/wellbeing/model";
import { loadCase } from "@/lib/wellbeing/store";

export const metadata = { title: "Un caso" };

const long = (day: string) => formatLongDate(new Date(`${day}T12:00:00-05:00`));

/** One case: where it came from, the private notes (newest first) and the next steps. */
export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff(AREA_ROLES.bienestar);
  const id = z.uuid().safeParse((await params).id);
  const detail = id.success ? await loadCase(actor, id.data) : null;
  if (!detail) notFound();
  const today = limaDateKey((await requestClock()).now());
  const { head, from, notes, followups } = detail;
  const open = !head.closedAt;
  const pending = followups.filter((f) => !f.doneAt);
  const done = followups.filter((f) => f.doneAt);
  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="bienestar"
        eyebrow={`Bienestar · ${head.section}`}
        title={head.student}
        lead={
          open
            ? "Lo que escriba aquí lo lee solo el equipo de Bienestar: ni la tutora, ni dirección, ni la familia."
            : `Caso cerrado el ${long(limaDateKey(head.closedAt!))}. Las notas se conservan y ya no cambian.`
        }
      >
        <TextLink href="/bienestar" className="inline-flex min-h-[44px] items-center self-start">
          Todos los casos
        </TextLink>
      </StaffPageHead>
      {from ? (
        <section className="flex max-w-[760px] flex-col gap-1 rounded-block surface-paper p-4">
          <Record>
            {head.origin === "derivacion" ? "Derivación" : "Conversación"} de {from.by} ·{" "}
            {formatDateTime(from.at)}
          </Record>
          <p className="m-0">{from.words}</p>
          {head.conversationId ? (
            <TextLink
              href={`/docente/mensajes/${head.conversationId}`}
              className="inline-flex min-h-[44px] items-center self-start"
            >
              Abrir la conversación
            </TextLink>
          ) : null}
        </section>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)] lg:gap-12">
        <section className="flex min-w-0 flex-col gap-6">
          <h2 className="m-0 text-20 font-semibold">Notas</h2>
          {open ? <NoteForm caseId={head.id} /> : null}
          {notes.length ? (
            <ol className="m-0 flex list-none flex-col p-0" data-notes>
              {notes.map((n) => (
                <li key={n.id} className="flex flex-col gap-2 border-t border-line py-6">
                  <Record>
                    {n.author} · {formatDateTime(n.at)}
                  </Record>
                  <p className="m-0 max-w-[64ch] [overflow-wrap:anywhere] whitespace-pre-wrap">
                    {n.body}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="m-0 text-muted">Todavía no hay notas.</p>
          )}
        </section>
        <section className="flex min-w-0 flex-col gap-6">
          <h2 className="m-0 text-20 font-semibold">Próximos pasos</h2>
          {pending.length ? (
            <ul className="m-0 flex list-none flex-col gap-4 p-0" data-pending>
              {pending.map((f) => (
                <li
                  key={f.id}
                  className="flex flex-col items-start gap-2 rounded-block surface-paper p-4"
                >
                  <WorkState kind={dueOf(f, today) === "por_venir" ? "por_venir" : "pendiente"}>
                    {f.dueOn === today ? "Hoy" : long(f.dueOn)}
                  </WorkState>
                  <p className="m-0">{f.what}</p>
                  {open ? (
                    <RecordButton id={f.id} does="hecho" label={`Marcar hecho: ${f.what}`} />
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-muted">No hay pasos pendientes.</p>
          )}
          {open ? <FollowupForm caseId={head.id} today={today} /> : null}
          {done.length ? (
            <ul className="m-0 flex list-none flex-col p-0">
              {done.map((f) => (
                <li key={f.id} className="flex flex-col gap-1 border-t border-line py-3 text-14">
                  <span>{f.what}</span>
                  <Record>Hecho · {formatDateTime(f.doneAt!)}</Record>
                </li>
              ))}
            </ul>
          ) : null}
          {open && pending.length === 0 ? (
            <RecordButton id={head.id} does="cerrar" label={`Cerrar el caso de ${head.student}`} />
          ) : null}
        </section>
      </div>
    </main>
  );
}
