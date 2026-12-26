"use client";

import { useActionState } from "react";

import { field, labelText } from "@/components/mensajes/fields";
import { Button, cn } from "@/components/ui";
import { KeptInput, KeptTextarea } from "@/components/ui/KeptField";
import type { OpenInput } from "@/lib/wellbeing/model";

import {
  acknowledgeAction,
  closeAction,
  finishAction,
  followupAction,
  noteAction,
  openCaseAction,
  type WellbeingState,
} from "./actions";

function Problem({ state }: { state: WellbeingState }) {
  return state.error ? (
    <p role="alert" className="m-0 rounded-block bg-alert-bg p-3 text-14 text-alert-ink">
      {state.error}
    </p>
  ) : null;
}

export function OpenCaseForm({ origin, label }: { origin: OpenInput; label: string }) {
  const [state, dispatch, pending] = useActionState(openCaseAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-2">
      <input type="hidden" name="studentId" value={origin.studentId} />
      <input type="hidden" name="origin" value={origin.origin} />
      <input type="hidden" name="originId" value={origin.originId} />
      <Button type="submit" variant="secondary" disabled={pending} aria-label={label}>
        Abrir seguimiento
      </Button>
      <Problem state={state} />
    </form>
  );
}

const ACTIONS = {
  leida: { run: acknowledgeAction, words: "Marcar leída", variant: "text" },
  hecho: { run: finishAction, words: "Marcar hecho", variant: "secondary" },
  cerrar: { run: closeAction, words: "Cerrar el caso", variant: "secondary" },
} as const;

/** One button about one record. */
export function RecordButton({
  id,
  does,
  label,
}: {
  id: string;
  does: keyof typeof ACTIONS;
  /** The full name for whoever does not see the row around it. */
  label: string;
}) {
  const a = ACTIONS[does];
  const [state, dispatch, pending] = useActionState(a.run, {});
  return (
    <form action={dispatch} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant={a.variant} disabled={pending} aria-label={label}>
        {a.words}
      </Button>
      <Problem state={state} />
    </form>
  );
}

export function NoteForm({ caseId }: { caseId: string }) {
  const [state, dispatch, pending] = useActionState(noteAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-3" data-note-form>
      <input type="hidden" name="caseId" value={caseId} />
      <label className="flex flex-col gap-2">
        <span className={labelText}>Nota privada</span>
        <KeptTextarea
          key={state.saved}
          name="body"
          rows={4}
          maxLength={2000}
          className={cn(field, "py-3 leading-[1.45]")}
        />
      </label>
      <Button type="submit" disabled={pending} className="self-start tablet:w-auto">
        Guardar la nota
      </Button>
      <Problem state={state} />
    </form>
  );
}

export function FollowupForm({ caseId, today }: { caseId: string; today: string }) {
  const [state, dispatch, pending] = useActionState(followupAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-3" data-followup-form>
      <input type="hidden" name="caseId" value={caseId} />
      <label className="flex flex-col gap-2">
        <span className={labelText}>Qué hará</span>
        <KeptInput key={state.saved} name="what" maxLength={160} className={field} />
      </label>
      <label className="flex flex-col gap-2">
        <span className={labelText}>Qué día</span>
        <KeptInput type="date" name="dueOn" min={today} initial={today} className={field} />
      </label>
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">
        Agregar
      </Button>
      <Problem state={state} />
    </form>
  );
}
