"use client";

import { useActionState, useDeferredValue, useEffect, useMemo, useState } from "react";

import { field, labelText } from "@/components/mensajes/fields";
import { Button, cn } from "@/components/ui";
import { KeptTextarea } from "@/components/ui/KeptField";
import { bimesterName, BIMESTERS, type Bimester } from "@/lib/academics/bimesters";
import {
  emptyUnit,
  FIELD_LABEL,
  MAX_PASTE,
  MAX_TITLE,
  MAX_UNITS,
  MAX_WEEK,
  missingIn,
  UNIT_FIELDS,
  type Unit,
  type UnitField,
} from "@/lib/syllabus/model";
import { assignBimesters, sortSyllabusText, type Place } from "@/lib/syllabus/sorter";

import {
  decideAction,
  pasteAction,
  saveDraftAction,
  startAction,
  voiceAction,
  type SyllabusState,
} from "./actions";
import { Missing, UnitList } from "./UnitList";

function Outcome({ state }: { state: SyllabusState }) {
  return (
    <div aria-live="polite">
      {state.error ? (
        <p role="alert" className="m-0 rounded-block bg-alert-bg p-3 text-14 text-alert-ink">
          {state.error}
        </p>
      ) : state.saved ? (
        <p className="m-0 text-14 font-medium">{state.saved}</p>
      ) : null}
    </div>
  );
}
const area = cn(field, "py-3 leading-[1.45] [field-sizing:content]");

export function VoiceForm({ course, voice }: { course: string; voice: string | null }) {
  const [state, dispatch, pending] = useActionState(voiceAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-3" data-voice-form>
      <input type="hidden" name="course" value={course} />
      <label className="flex flex-col gap-2">
        <span className={labelText}>La frase que presenta su curso</span>
        <KeptTextarea
          key={voice}
          initial={voice ?? ""}
          name="voice"
          rows={2}
          maxLength={160}
          className={area}
        />
      </label>
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">
        Guardar la frase
      </Button>
      <Outcome state={state} />
    </form>
  );
}

export function StartButtons({
  course,
  bimester,
  options,
}: {
  course: string;
  bimester: Bimester;
  options: { from: "blanco" | "publicado" | "2026"; label: string }[];
}) {
  const [state, dispatch, pending] = useActionState(startAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-3">
      <input type="hidden" name="course" value={course} />
      <input type="hidden" name="bimester" value={bimester} />
      <div className="flex flex-wrap gap-3">
        {options.map((o) => (
          <Button
            key={o.from}
            type="submit"
            name="from"
            value={o.from}
            variant="secondary"
            disabled={pending}
          >
            {o.label}
          </Button>
        ))}
      </div>
      <Outcome state={state} />
    </form>
  );
}

/** The reviewer's decision, or the teacher taking it back while it waits. */
export function DecideForm({
  id,
  bimester,
  reviews,
  writes,
}: {
  id: string;
  bimester: Bimester;
  reviews: boolean;
  writes: boolean;
}) {
  const [state, dispatch, pending] = useActionState(decideAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-4" data-decide data-print="hide">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="bimester" value={bimester} />
      {reviews ? (
        <>
          <Button type="submit" name="intent" value="publicar" disabled={pending}>
            Publicar el {bimesterName(bimester)}
          </Button>
          <label className="flex flex-col gap-2">
            <span className={labelText}>Qué falta o qué cambiaría</span>
            <KeptTextarea name="note" rows={3} maxLength={600} className={area} />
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
        </>
      ) : writes ? (
        <Button
          type="submit"
          name="intent"
          value="retirar"
          variant="secondary"
          disabled={pending}
          className="self-start"
        >
          Retirar para cambiarlo
        </Button>
      ) : null}
      <Outcome state={state} />
    </form>
  );
}

// ── The editor ───────────────────────────────────────────────────────────────────────

/** A unit while it is typed: each part is text, one idea per line. */
type Typed = Pick<Unit, "title" | "from_week" | "to_week"> & Record<UnitField, string>;
const toTyped = (u: Unit): Typed => ({
  ...u,
  can_do: u.can_do.join("\n"),
  topics: u.topics.join("\n"),
  assessed: u.assessed.join("\n"),
  materials: u.materials.join("\n"),
});
const lines = (s: string) =>
  s
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
const toUnit = (t: Typed): Unit => ({
  from_week: t.from_week,
  to_week: t.to_week,
  title: t.title.trim(),
  can_do: lines(t.can_do),
  topics: lines(t.topics),
  assessed: lines(t.assessed),
  materials: lines(t.materials),
});
const WEEKS = Array.from({ length: MAX_WEEK }, (_, i) => i + 1);

export function EditorForm({
  course,
  bimester,
  units,
  leftover,
}: {
  course: string;
  bimester: Bimester;
  units: Unit[];
  leftover: string;
}) {
  const [typed, setTyped] = useState<(Typed & { key: number })[]>(() =>
    (units.length ? units : [emptyUnit()]).map((u, key) => ({ ...toTyped(u), key })),
  );
  const [loose, setLoose] = useState(leftover);
  const [showLoose] = useState(leftover !== "");
  const [state, dispatch, pending] = useActionState(saveDraftAction, {});
  const value = JSON.stringify(typed.map((t) => toUnit(t)));
  const now = value + loose;
  const [first] = useState(now);
  const [sent, setSent] = useState(first);
  // The last text sent counts as saved unless the server refused it.
  const dirty = state.error ? true : now !== sent;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (i: number, change: Partial<Typed>) =>
    setTyped((all) => all.map((t, n) => (n === i ? { ...t, ...change } : t)));

  return (
    <form
      action={(f) => {
        setSent(now);
        dispatch(f);
      }}
      className="flex flex-col gap-6"
      data-editor
    >
      <input type="hidden" name="course" value={course} />
      <input type="hidden" name="bimester" value={bimester} />
      <input type="hidden" name="units" value={value} />
      {showLoose ? (
        <label className="flex flex-col gap-2 rounded-block bg-alert-bg p-4 text-alert-ink">
          <span className="font-semibold">Líneas sin lugar</span>
          <span className="text-14">
            No supimos a qué parte pertenecen. Páselas a su unidad o bórrelas antes de enviar.
          </span>
          <textarea
            name="leftover"
            rows={3}
            value={loose}
            onChange={(e) => setLoose(e.target.value)}
            className={area}
          />
        </label>
      ) : null}
      <ol className="m-0 flex list-none flex-col gap-6 p-0">
        {typed.map((t, i) => {
          const missing = missingIn(toUnit(t));
          return (
            <li key={t.key} className="rounded-panel surface-paper p-4 tablet:p-6">
              <fieldset className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
                <legend className="float-left p-0 pb-2 font-voice text-24 leading-[1.1] font-semibold [font-variant-numeric:lining-nums]">
                  Unidad {i + 1}
                </legend>
                <div className="grid grid-cols-2 gap-4 tablet:grid-cols-[minmax(0,1fr)_136px_136px]">
                  <label className="flex flex-col gap-2 max-tablet:col-span-2">
                    <span className={labelText}>Título</span>
                    <input
                      value={t.title}
                      maxLength={MAX_TITLE}
                      onChange={(e) => set(i, { title: e.target.value })}
                      className={field}
                    />
                  </label>
                  {(
                    [
                      ["from_week", "Desde la semana"],
                      ["to_week", "Hasta la semana"],
                    ] as const
                  ).map(([k, label]) => (
                    <label key={k} className="flex flex-col gap-2">
                      <span className={labelText}>{label}</span>
                      <select
                        value={t[k] ?? ""}
                        onChange={(e) => set(i, { [k]: Number(e.target.value) || null })}
                        className={field}
                      >
                        <option value="">Sin fijar</option>
                        {WEEKS.map((w) => (
                          <option key={w} value={w}>
                            {w}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
                  {UNIT_FIELDS.map((f) => (
                    <label key={f} className="flex flex-col gap-2">
                      <span className={labelText}>{FIELD_LABEL[f]}</span>
                      <textarea
                        rows={3}
                        value={t[f]}
                        onChange={(e) => set(i, { [f]: e.target.value })}
                        className={area}
                      />
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {missing.length ? <Missing words={missing} /> : <span />}
                  {typed.length > 1 ? (
                    <Button
                      variant="text"
                      onClick={() => setTyped((all) => all.filter((_, n) => n !== i))}
                    >
                      Quitar la unidad {i + 1}
                    </Button>
                  ) : null}
                </div>
              </fieldset>
            </li>
          );
        })}
      </ol>
      {typed.length < MAX_UNITS ? (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() =>
            setTyped((all) => [
              ...all,
              { ...toTyped(emptyUnit()), key: Math.max(0, ...all.map((t) => t.key)) + 1 },
            ])
          }
        >
          Agregar una unidad
        </Button>
      ) : null}
      <Outcome state={dirty && !state.error ? {} : state} />
      <div className="flex flex-col gap-3 tablet:flex-row tablet:items-center">
        <Button
          type="submit"
          name="intent"
          value="enviar"
          disabled={pending}
          className="tablet:w-auto"
        >
          Enviar a revisión
        </Button>
        <Button type="submit" name="intent" value="guardar" variant="secondary" disabled={pending}>
          Guardar borrador
        </Button>
      </div>
    </form>
  );
}

// ── Pasted text ──────────────────────────────────────────────────────────────────────

const PLACE_LABEL: Record<Place, string> = {
  bimestre: "Bimestre",
  unidad: "Unidad",
  semanas: "Semanas",
  titulo_campo: "Título de una parte",
  suelta: "Sin lugar",
  ...FIELD_LABEL,
};

/** The original on one side, the syllabus it becomes on the other, while the teacher pastes. */
export function PasteForm({
  course,
  bimester,
  drafts,
}: {
  course: string;
  bimester: Bimester;
  /** Bimesters that already have a draft: saving replaces it. */
  drafts: Bimester[];
}) {
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<Bimester>(bimester);
  const [state, dispatch, pending] = useActionState(pasteAction, {});
  const read = useDeferredValue(text);
  const sorted = useMemo(() => sortSyllabusText(read), [read]);
  const result = useMemo(() => assignBimesters(sorted, chosen), [sorted, chosen]);
  const asks =
    sorted.bimesters.length > 0 &&
    (sorted.bimesters.every((b) => b.bimester === null) ||
      sorted.bimesters.some((b) => b.bimester === null && b.units.length > 0));
  const replaced = result.filter((b) => drafts.includes(b.bimester));
  return (
    <form
      action={dispatch}
      className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2"
      data-paste-form
    >
      <input type="hidden" name="course" value={course} />
      <input type="hidden" name="bimester" value={chosen} />
      <div className="flex min-w-0 flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className={labelText}>El texto de su sílabo</span>
          <textarea
            name="text"
            rows={16}
            maxLength={MAX_PASTE}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={cn(field, "max-h-[70dvh] py-3 leading-[1.45]")}
          />
        </label>
        <p className="m-0 text-14 text-muted">
          Sirve lo que copie de Word, de una hoja de cálculo o de una herramienta de IA. No pegue
          nombres ni datos de estudiantes.
        </p>
        {asks ? (
          <label className="flex flex-col gap-2">
            <span className={labelText}>El texto no dice de qué bimestre es</span>
            <select
              value={chosen}
              onChange={(e) => setChosen(Number(e.target.value) as Bimester)}
              className={field}
            >
              {BIMESTERS.map((b) => (
                <option key={b} value={b}>
                  {bimesterName(b)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {result.length ? (
          <details>
            <summary className="flex min-h-[44px] cursor-pointer items-center font-medium underline underline-offset-4">
              Ver dónde quedó cada línea
            </summary>
            <ul className="m-0 flex list-none flex-col p-0" data-lines>
              {sorted.lines.map((l, i) =>
                l.place ? (
                  <li
                    key={i}
                    className="grid grid-cols-[112px_minmax(0,1fr)] gap-3 border-t border-line py-2 text-14"
                  >
                    <span className={l.place === "suelta" ? "font-semibold" : "text-muted"}>
                      {PLACE_LABEL[l.place]}
                    </span>
                    <span className="[overflow-wrap:anywhere]">{l.text.trim()}</span>
                  </li>
                ) : null,
              )}
            </ul>
          </details>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <section
          aria-label="Así queda"
          className="flex flex-col gap-8 rounded-panel surface-paper p-4 tablet:p-6"
          data-paste-result
        >
          {result.length === 0 ? (
            <p className="m-0 text-muted">
              Aquí aparece su sílabo ordenado mientras pega el texto. Usamos sus títulos: bimestre,
              unidad, aprendizajes, temas, evaluación y materiales.
            </p>
          ) : (
            result.map((b) => (
              <div key={b.bimester} className="flex flex-col gap-4">
                <h2 className="m-0 text-16 font-semibold">{bimesterName(b.bimester)}</h2>
                {b.units.length ? <UnitList units={b.units} /> : null}
                {b.leftover.length ? (
                  <div className="flex flex-col gap-1 rounded-block bg-alert-bg p-4 text-14 text-alert-ink">
                    <p className="m-0 font-semibold">Sin lugar todavía</p>
                    {b.leftover.map((l, i) => (
                      <p key={i} className="m-0 [overflow-wrap:anywhere]">
                        {l}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </section>
        {replaced.length ? (
          <p className="m-0 text-14 font-medium">
            Reemplaza el borrador que ya tiene del{" "}
            {replaced.map((b) => bimesterName(b.bimester)).join(" y del ")}.
          </p>
        ) : null}
        <Outcome state={state} />
        <Button type="submit" disabled={pending || result.length === 0}>
          Guardar y corregir
        </Button>
      </div>
    </form>
  );
}
