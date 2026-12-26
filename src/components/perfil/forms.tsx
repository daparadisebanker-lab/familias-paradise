"use client";

import { startTransition, useActionState, useState } from "react";

import { field, labelText } from "@/components/mensajes/fields";
import { Button, cn } from "@/components/ui";
import { KeptInput, KeptTextarea } from "@/components/ui/KeptField";
import { DOCUMENTS, MAX_PEOPLE, phoneWords, type Part, type PartData } from "@/lib/profile/model";

import {
  confirmAction,
  decideAction,
  giveAction,
  recordAction,
  withdrawAction,
  type ProfileState,
} from "./actions";

function Problem({ state }: { state: ProfileState }) {
  return state.error ? (
    <p role="alert" className="m-0 rounded-block bg-alert-bg p-3 text-14 text-alert-ink">
      {state.error}
    </p>
  ) : null;
}

function Field({
  label,
  hint,
  name,
  initial,
  ...props
}: {
  label: string;
  hint?: string;
  name: string;
  initial?: string | null;
  type?: string;
  inputMode?: "tel" | "text";
  maxLength?: number;
  autoComplete?: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-2">
      <span className={labelText}>{label}</span>
      <KeptInput {...props} name={name} initial={initial ?? ""} className={field} />
      {hint ? <span className="text-14 text-muted">{hint}</span> : null}
    </label>
  );
}

const shownPhone = (v: string | null | undefined) => (v ? phoneWords(v) : "");

/** The fields of one part. The same for the family and the office. */
function Fields({
  part,
  data,
  guardians,
}: {
  part: Part;
  data: PartData[Part] | null;
  guardians: { id: string; name: string }[];
}) {
  if (part === "identidad") {
    const d = data as PartData["identidad"] | null;
    return (
      <>
        <DocumentKind initial={d?.documentKind ?? "dni"} />
        <Field
          label="Número"
          name="documentNumber"
          initial={d?.documentNumber}
          maxLength={14}
          autoComplete="off"
        />
        <Field
          label="Lugar de nacimiento"
          hint="Si quiere darlo."
          name="birthPlace"
          initial={d?.birthPlace}
          maxLength={80}
        />
      </>
    );
  }
  if (part === "hogar") {
    const d = data as PartData["hogar"] | null;
    return (
      <>
        <Field label="Dirección" name="address" initial={d?.address} maxLength={160} />
        <Field
          label="Referencia"
          hint="Lo que ayuda a encontrarla. Si hace falta."
          name="reference"
          initial={d?.reference}
          maxLength={160}
        />
        <Field
          label="Teléfono de la casa"
          hint="Si tienen uno."
          name="phone"
          type="tel"
          inputMode="tel"
          initial={shownPhone(d?.phone)}
          maxLength={20}
        />
      </>
    );
  }
  if (part === "pago") {
    const d = data as PartData["pago"] | null;
    return (
      <label className="flex flex-col gap-2">
        <span className={labelText}>Persona</span>
        <Payer initial={d?.guardianId ?? ""} guardians={guardians} />
      </label>
    );
  }
  return <People people={(data as PartData["emergencia"] | null)?.people ?? []} />;
}

function DocumentKind({ initial }: { initial: string }) {
  const [kind, setKind] = useState(initial);
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className={cn(labelText, "p-0")}>Documento</legend>
      <div className="flex flex-wrap gap-x-6">
        {Object.entries(DOCUMENTS).map(([k, words]) => (
          <label key={k} className="flex min-h-[44px] items-center gap-2 text-16">
            <input
              type="radio"
              name="documentKind"
              value={k}
              checked={kind === k}
              onChange={() => setKind(k)}
              className="size-6 accent-night"
            />
            {words}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Payer({
  initial,
  guardians,
}: {
  initial: string;
  guardians: { id: string; name: string }[];
}) {
  const [id, setId] = useState(initial);
  return (
    <select name="guardianId" value={id} onChange={(e) => setId(e.target.value)} className={field}>
      <option value="" disabled>
        Elija a una persona
      </option>
      {guardians.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
    </select>
  );
}

function Siblings({ siblings }: { siblings: { id: string; firstName: string }[] }) {
  const [off, setOff] = useState<string[]>([]);
  return (
    <fieldset className="m-0 flex flex-col gap-1 border-0 border-t border-line p-0 pt-4">
      <legend className="sr-only">También para sus hermanos</legend>
      <span className={labelText}>También para</span>
      {siblings.map((s) => (
        <label key={s.id} className="flex min-h-[44px] items-center gap-3 text-16">
          <input
            type="checkbox"
            name="siblings"
            value={s.id}
            checked={!off.includes(s.id)}
            onChange={(e) =>
              setOff(e.target.checked ? off.filter((x) => x !== s.id) : [...off, s.id])
            }
            className="size-6 accent-night"
          />
          {s.firstName}
        </label>
      ))}
    </fieldset>
  );
}

const ORDER = ["Primero", "Después", "Si nadie contesta", "En último caso"];
function People({ people }: { people: PartData["emergencia"]["people"] }) {
  const [shown, setShown] = useState(Math.max(2, people.length));
  return (
    <>
      <ol className="m-0 flex list-none flex-col gap-6 p-0">
        {ORDER.slice(0, shown).map((order, i) => (
          <li key={order} className="border-t border-line pt-4 first:border-0 first:pt-0">
            <fieldset className="m-0 flex flex-col gap-4 border-0 p-0">
              <legend className="p-0 pb-2 text-16 font-semibold">{order}</legend>
              <Field label="Nombre" name={`name-${i}`} initial={people[i]?.name} maxLength={80} />
              <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
                <Field
                  label="Quién es"
                  name={`relationship-${i}`}
                  initial={people[i]?.relationship}
                  maxLength={40}
                />
                <Field
                  label="Celular"
                  name={`phone-${i}`}
                  type="tel"
                  inputMode="tel"
                  initial={shownPhone(people[i]?.phone)}
                  maxLength={20}
                />
              </div>
            </fieldset>
          </li>
        ))}
      </ol>
      {shown < MAX_PEOPLE ? (
        <Button variant="text" onClick={() => setShown(shown + 1)} className="self-start">
          Agregar otra persona
        </Button>
      ) : null}
    </>
  );
}

export function PartForm({
  by,
  part,
  studentId,
  household,
  data,
  siblings = [],
  guardians = [],
}: {
  by: "familia" | "oficina";
  part: Part;
  studentId: string;
  household: number;
  data: PartData[Part] | null;
  siblings?: { id: string; firstName: string }[];
  guardians?: { id: string; name: string }[];
}) {
  const family = by === "familia";
  const [state, dispatch, pending] = useActionState(family ? giveAction : recordAction, {});
  return (
    <form
      action={dispatch}
      // Sent by hand: React resets a form after its action, and a reset would tick again the
      // siblings that the family left out.
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        startTransition(() => dispatch(form));
      }}
      className="flex max-w-[640px] flex-col gap-6 rounded-panel surface-paper p-4 tablet:p-8"
      data-part-form={part}
    >
      <input type="hidden" name="part" value={part} />
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="household" value={household} />
      <Fields part={part} data={data} guardians={guardians} />
      {siblings.length && part !== "identidad" ? <Siblings siblings={siblings} /> : null}
      <Problem state={state} />
      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={pending} className="tablet:self-start">
          {family ? "Enviar a la oficina" : "Registrar"}
        </Button>
        <p className="m-0 text-14 text-muted">
          {family
            ? "La oficina lo revisa y lo acepta. Hasta entonces usted puede retirarlo."
            : "Reemplaza el valor de antes, que queda en el historial."}
        </p>
      </div>
    </form>
  );
}

const ONE = {
  confirmar: { run: confirmAction, variant: "secondary" },
  retirar: { run: withdrawAction, variant: "text" },
} as const;
/** One button about one record. `label` is the whole sentence for a screen reader. */
export function RecordStep({
  id,
  does,
  words,
  label,
}: {
  id: string;
  does: keyof typeof ONE;
  words: string;
  label: string;
}) {
  const [state, dispatch, pending] = useActionState(ONE[does].run, {});
  return (
    <form action={dispatch} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant={ONE[does].variant} disabled={pending} aria-label={label}>
        {words}
      </Button>
      <Problem state={state} />
    </form>
  );
}

export function DecideForm({ batch, what }: { batch: string; what: string }) {
  const [state, dispatch, pending] = useActionState(decideAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-4" data-decide>
      <input type="hidden" name="batch" value={batch} />
      <Button
        type="submit"
        name="intent"
        value="aceptar"
        variant="secondary"
        disabled={pending}
        aria-label={`Aceptar ${what}`}
        className="self-start"
      >
        Aceptar
      </Button>
      <details open={Boolean(state.error)}>
        <summary className="flex min-h-[44px] cursor-pointer items-center text-[15px] font-medium underline underline-offset-4">
          Devolver a la familia
        </summary>
        <div className="flex flex-col gap-3 pt-2">
          <label className="flex flex-col gap-2">
            <span className={labelText}>Qué hay que corregir</span>
            <KeptTextarea
              name="note"
              rows={2}
              maxLength={300}
              className={cn(field, "py-3 leading-[1.45]")}
            />
          </label>
          <Button
            type="submit"
            name="intent"
            value="devolver"
            variant="secondary"
            disabled={pending}
            className="self-start"
          >
            Devolver con esta nota
          </Button>
        </div>
      </details>
      <Problem state={state} />
    </form>
  );
}
