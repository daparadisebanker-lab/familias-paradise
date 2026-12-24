import { Button, Eyebrow, Record, cn } from "@/components/ui";
import { Initials } from "@/components/vivo";
import { pendingReviews, roleWords, type Message, type Person } from "@/lib/conversations/model";
import type { StaffRole } from "@/lib/db";
import { formatDateTime } from "@/lib/format";

import { inviteAction, leaveAction, noteAction } from "./actions";
import { Composer } from "./Composer";
import { field, labelText } from "./fields";

const nightField = cn(field, "border-ground! focus-visible:outline-on-night");

/**
 * The team's side of a case (SW-06): the reviews asked, the internal notes and who is in it.
 * A separate night panel with its own form, never a switch inside the family's composer: a
 * note cannot be sent to the family by leaving a switch in the wrong place.
 */
export function TeamPanel({
  id,
  me,
  messages,
  people,
  invitable,
  open,
}: {
  id: string;
  me: string;
  messages: readonly Message[];
  people: readonly Person[];
  invitable: readonly { id: string; name: string; role: StaffRole }[];
  open: boolean;
}) {
  const notes = messages.filter((m) => m.internal);
  const inside = people.filter((p) => !p.leftAt);
  const others = inside.filter((p) => p.id !== me);
  const asked = pendingReviews(messages, me);
  return (
    <section
      id="equipo"
      aria-labelledby="equipo-titulo"
      data-team
      className="flex min-w-0 flex-col gap-8 rounded-panel surface-night p-6 text-on-night tablet:p-8"
    >
      <div className="flex flex-col gap-2">
        <Eyebrow tone="on-night">Solo el equipo</Eyebrow>
        <h2 id="equipo-titulo" className="m-0 font-voice text-30 leading-[1.1] font-semibold">
          Notas internas
        </h2>
        <p className="m-0 text-14 text-on-night-muted">
          La familia no las ve ni sabe que existen. Escriba solo lo que el caso necesita.
        </p>
      </div>

      {asked.map((m) => (
        <div
          key={m.id}
          data-review={m.id}
          className="flex flex-col gap-4 rounded-block bg-night-soft p-4"
        >
          <div className="flex flex-col gap-1">
            <p className="m-0 font-semibold">{m.author} le pide una revisión</p>
            <p className="m-0 break-words whitespace-pre-line">{m.body}</p>
          </div>
          <Composer
            name="revision"
            action={noteAction}
            id={id}
            hidden={{ to: "equipo", answers: m.id }}
            label="Su revisión"
            submit="Responder la revisión"
            variant="secondary"
            tone="night"
          />
        </div>
      ))}

      {notes.length === 0 ? (
        <p className="m-0 text-on-night-muted">Todavía no hay notas.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col p-0">
          {notes.map((m) => {
            const answered = m.asksId && notes.some((x) => x.answersId === m.id);
            return (
              <li
                key={m.id}
                data-note={m.id}
                className="flex flex-col gap-1 border-t border-night-soft py-4"
              >
                <Record tone="on-night">
                  {m.authorId === me ? "Usted" : m.author} · {formatDateTime(m.at)}
                </Record>
                <p className="m-0 break-words whitespace-pre-line">{m.body}</p>
                {m.asks ? (
                  <Record tone="on-night">
                    Revisión pedida a {m.asksId === me ? "usted" : m.asks} ·{" "}
                    {answered ? "respondida" : "pendiente"}
                  </Record>
                ) : null}
                {m.answersId ? <Record tone="on-night">Responde una revisión</Record> : null}
                {m.onlyFor ? (
                  <Record tone="on-night">Solo la leen: {m.onlyFor.join(", ")}</Record>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}

      {open ? (
        <Composer
          name="nota"
          action={noteAction}
          id={id}
          label="Nota"
          submit="Guardar la nota"
          pendingLabel="Guardando…"
          variant="secondary"
          tone="night"
        >
          <label className="flex flex-col gap-2">
            <span className={labelText}>La lee</span>
            <select name="to" defaultValue="equipo" className={nightField}>
              <option value="equipo">Todo el equipo del caso</option>
              {others.length ? (
                <>
                  <optgroup label="Solo una persona">
                    {others.map((p) => (
                      <option key={p.id} value={`solo:${p.id}`}>
                        Solo {p.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Pedir una revisión">
                    {others.map((p) => (
                      <option key={p.id} value={`revision:${p.id}`}>
                        Pedir revisión a {p.name}
                      </option>
                    ))}
                  </optgroup>
                </>
              ) : null}
            </select>
          </label>
        </Composer>
      ) : null}

      <div className="flex flex-col gap-4 border-t border-night-soft pt-6">
        <h3 className="m-0 text-16 font-semibold">Quién está en la conversación</h3>
        <p className="m-0 text-14 text-on-night-muted">La familia ve estos nombres.</p>
        <ul className="m-0 flex list-none flex-col gap-3 p-0" data-people>
          {inside.map((p) => (
            <li key={p.id} className="flex items-center gap-3">
              <Initials name={p.name} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium">{p.id === me ? `${p.name} (usted)` : p.name}</span>
                <Record tone="on-night">{roleWords(p)}</Record>
              </span>
              {p.id === me && !p.tutor ? (
                <form action={leaveAction}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="staffId" value={p.id} />
                  <Button
                    type="submit"
                    variant="text"
                    className="text-on-night! focus-visible:outline-on-night"
                  >
                    Salir
                  </Button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
        {open && invitable.length ? (
          <details>
            <summary className="flex min-h-[44px] cursor-pointer items-center font-medium underline underline-offset-4 focus-visible:outline-on-night">
              Invitar a alguien
            </summary>
            <div className="pt-4">
              <InviteForm id={id} invitable={invitable} />
            </div>
          </details>
        ) : null}
      </div>
    </section>
  );
}

function InviteForm({
  id,
  invitable,
}: {
  id: string;
  invitable: readonly { id: string; name: string; role: StaffRole }[];
}) {
  return (
    <Composer
      name="invitar"
      action={inviteFromComposer}
      id={id}
      label="Qué le pide revisar"
      submit="Invitar"
      pendingLabel="Invitando…"
      variant="secondary"
      tone="night"
      rows={2}
    >
      <label className="flex flex-col gap-2">
        <span className={labelText}>A quién</span>
        <select name="staffId" required defaultValue="" className={nightField}>
          <option value="" disabled>
            Elija una persona
          </option>
          {invitable.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {roleWords({ role: p.role, tutor: false })}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className={cn(labelText, "pb-2")}>Qué puede leer</legend>
        {(
          [
            ["desde_ahora", "Solo lo que se escriba desde ahora"],
            ["todo", "También los mensajes y notas anteriores"],
          ] as const
        ).map(([value, words], i) => (
          <label key={value} className="flex min-h-[44px] items-center gap-3">
            <input
              type="radio"
              name="history"
              value={value}
              defaultChecked={i === 0}
              className="size-6 accent-ground"
            />
            {words}
          </label>
        ))}
      </fieldset>
    </Composer>
  );
}

/** The composer's text is the invitation's note: the review asked of the new person. */
async function inviteFromComposer(
  prev: { sent: number; error?: string },
  form: FormData,
): Promise<{ sent: number; error?: string }> {
  "use server";
  form.set("note", String(form.get("body") ?? ""));
  return inviteAction(prev, form);
}
