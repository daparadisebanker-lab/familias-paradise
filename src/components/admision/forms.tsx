"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";

import { field, labelText } from "@/components/mensajes/fields";
import { Button, cn } from "@/components/ui";
import { KeptInput, KeptTextarea } from "@/components/ui/KeptField";
import { APPROVAL_CHECKS, type MomentWords } from "@/lib/admission/model";

import {
  approveAction,
  inviteAction,
  momentAction,
  recordAction,
  returnAction,
  type AdmissionState,
} from "./actions";
import { FirstMoment } from "./FirstMoment";

function Problem({ state }: { state: AdmissionState }) {
  return state.error ? (
    <p role="alert" className="m-0 rounded-block bg-alert-bg p-3 text-14 text-alert-ink">
      {state.error}
    </p>
  ) : null;
}

/** Sends the form by hand, so React does not clear what was chosen when a save is refused. */
function byHand(dispatch: (form: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const by = (e.nativeEvent as SubmitEvent).submitter;
    const form = new FormData(e.currentTarget, by);
    startTransition(() => dispatch(form));
  };
}

export function InviteForm({
  grades,
  hosts,
  me,
  years,
  today,
}: {
  grades: { value: string; label: string }[];
  hosts: { id: string; name: string }[];
  me: string;
  years: number[];
  today: string;
}) {
  const [state, dispatch, pending] = useActionState(inviteAction, {});
  return (
    <form
      action={dispatch}
      onSubmit={byHand(dispatch)}
      className="flex flex-col gap-6 rounded-panel surface-paper p-6 lg:p-8"
      data-invite-form
    >
      <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
        <label className="flex flex-col gap-2">
          <span className={labelText}>Familia</span>
          <KeptInput name="familyName" maxLength={60} autoComplete="off" className={field} />
        </label>
        <label className="flex flex-col gap-2">
          <span className={labelText}>Nombre del niño o la niña, sin apellidos</span>
          <KeptInput name="childName" maxLength={40} autoComplete="off" className={field} />
        </label>
        <label className="flex flex-col gap-2">
          <span className={labelText}>Grado al que entraría</span>
          <select name="grade" defaultValue="" className={field}>
            <option value="" disabled>
              Elija
            </option>
            {grades.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2">
          <span className={labelText}>Año en que entraría</span>
          <select name="entryYear" defaultValue={years.at(-1)} className={field}>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2">
          <span className={labelText}>Día de la visita</span>
          <KeptInput type="date" name="day" min={today} className={field} />
        </label>
        <label className="flex flex-col gap-2">
          <span className={labelText}>Hora</span>
          <KeptInput type="time" name="time" className={field} />
        </label>
        <label className="flex flex-col gap-2 tablet:col-span-2">
          <span className={labelText}>Quién los recibe</span>
          <select name="hostId" defaultValue={me} className={field}>
            {hosts.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Problem state={state} />
      <Button type="submit" disabled={pending} className="self-start tablet:w-auto">
        Preparar la invitación
      </Button>
    </form>
  );
}

const WORDS = {
  visitaron: { label: "La familia vino", variant: "primary" },
  enlace: { label: "Cambiar el enlace", variant: "text" },
  borrar: { label: "Borrar todo", variant: "secondary" },
} as const;

export function RecordButton({ id, does }: { id: string; does: keyof typeof WORDS }) {
  const [state, dispatch, pending] = useActionState(recordAction, {});
  const w = WORDS[does];
  return (
    <form action={dispatch} className="flex flex-col items-start gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="does" value={does} />
      <Button
        type="submit"
        variant={w.variant}
        disabled={pending}
        className={w.variant === "primary" ? "tablet:w-auto" : undefined}
      >
        {w.label}
      </Button>
      {does === "enlace" && state.saved ? (
        <p role="status" className="m-0 text-14 text-muted">
          El enlace anterior ya no abre. Envíe el nuevo.
        </p>
      ) : null}
      <Problem state={state} />
    </form>
  );
}

/** The message to send from the person's own WhatsApp: the app sends nothing by itself. */
export function SendCard({ message, path }: { message: string; path: string }) {
  const [copied, setCopied] = useState<"" | "si" | "no">("");
  return (
    <div className="flex flex-col gap-4" data-send>
      <p className="m-0 rounded-block bg-ground p-4 [overflow-wrap:anywhere]">{message}</p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[48px] items-center rounded-pill surface-button px-6 text-[15px] font-medium text-night no-underline"
        >
          Abrir en WhatsApp
        </a>
        <Button
          variant="text"
          onClick={() =>
            navigator.clipboard.writeText(message).then(
              () => setCopied("si"),
              () => setCopied("no"),
            )
          }
        >
          Copiar el mensaje
        </Button>
        <a
          href={path}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[48px] items-center text-[15px] font-medium text-night underline underline-offset-4"
        >
          Ver la invitación
        </a>
      </div>
      <p role="status" className="m-0 text-14 text-muted empty:hidden">
        {copied === "si" ? "Mensaje copiado." : copied === "no" ? "Selecciónelo y cópielo." : ""}
      </p>
    </div>
  );
}

/** Writes the first Momento with the family's page beside it, word by word. */
export function MomentForm({
  id,
  child,
  author,
  day,
  initial,
}: {
  id: string;
  child: string;
  author: string;
  day: string;
  initial: MomentWords | null;
}) {
  const [state, dispatch, pending] = useActionState(momentAction, {});
  const [w, setW] = useState({
    moment: initial?.moment ?? "",
    childWords: initial?.childWords ?? "",
    behind: initial?.behind ?? "",
    question: initial?.question ?? "",
  });
  const area = (name: keyof typeof w, label: string, help: string, max: number, rows: number) => (
    <label className="flex flex-col gap-2">
      <span className={labelText}>{label}</span>
      <span className="text-14 text-muted">{help}</span>
      <textarea
        name={name}
        rows={rows}
        maxLength={max}
        value={w[name]}
        onChange={(e) => setW({ ...w, [name]: e.target.value })}
        className={cn(field, "py-3 leading-[1.45]")}
      />
    </label>
  );
  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2 lg:gap-12">
      <form
        action={dispatch}
        onSubmit={byHand(dispatch)}
        className="flex flex-col gap-6 rounded-panel surface-paper p-6 lg:p-8"
        data-moment-form
      >
        <input type="hidden" name="id" value={id} />
        {area(
          "moment",
          "Lo que vio",
          `Qué hizo ${child}, cuándo y con qué. Sin adjetivos.`,
          400,
          4,
        )}
        {area("childWords", "Sus palabras", "Solo si las dijo, tal como las dijo.", 200, 2)}
        {area("behind", "Lo que hay detrás", "Qué muestra eso de cómo aprende.", 240, 3)}
        {area("question", "Pregunta para casa", "Una, abierta, sobre ese momento.", 160, 2)}
        <Problem state={state} />
        <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center">
          <Button
            type="submit"
            name="does"
            value="enviar"
            disabled={pending}
            className="shrink-0 tablet:w-auto"
          >
            Enviar a aprobación
          </Button>
          <Button type="submit" name="does" value="guardar" variant="secondary" disabled={pending}>
            Guardar borrador
          </Button>
        </div>
        <p role="status" className="m-0 text-14 text-muted empty:hidden">
          {state.saved && !pending ? "Guardado." : ""}
        </p>
      </form>
      <aside
        aria-label="Así lo leerá la familia"
        className="flex flex-col gap-4 lg:sticky lg:top-6"
      >
        <p className="m-0 text-14 text-muted">Así lo leerá la familia</p>
        <FirstMoment
          words={{ ...w, childWords: w.childWords || null }}
          child={child}
          author={author}
          day={day}
          draft
        />
      </aside>
    </div>
  );
}

export function ApprovalForm({ id, version }: { id: string; version: number }) {
  const [approved, approve, approving] = useActionState(approveAction, {});
  const [returned, giveBack, returning] = useActionState(returnAction, {});
  return (
    <div className="flex flex-col gap-6 rounded-panel surface-paper p-6 lg:p-8" data-approval>
      <h2 className="m-0 font-voice text-30 leading-[1.1] font-semibold">Antes de aprobar</h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {APPROVAL_CHECKS.map((c) => (
          <li key={c} className="border-t border-line py-3 first:border-0">
            {c}
          </li>
        ))}
      </ul>
      <form action={approve} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="version" value={version} />
        <Button type="submit" disabled={approving || returning}>
          Aprobar estas palabras
        </Button>
        <Problem state={approved} />
      </form>
      <details>
        <summary className="flex min-h-[44px] cursor-pointer items-center font-medium underline underline-offset-4">
          Devolver con una nota
        </summary>
        <form action={giveBack} className="flex flex-col gap-3 pt-3">
          <input type="hidden" name="id" value={id} />
          <label className="flex flex-col gap-2">
            <span className={labelText}>Qué falta</span>
            <KeptTextarea
              name="note"
              rows={3}
              maxLength={400}
              className={cn(field, "py-3 leading-[1.45]")}
            />
          </label>
          <Button type="submit" variant="secondary" disabled={approving || returning}>
            Devolver
          </Button>
          <Problem state={returned} />
        </form>
      </details>
    </div>
  );
}
