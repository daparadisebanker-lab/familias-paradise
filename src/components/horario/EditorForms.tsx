"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui";
import { field, labelText } from "@/components/mensajes/fields";
import type { Block } from "@/lib/timetable/model";

import { publishAction, saveBlockAction, startDraftAction, type TimetableState } from "./actions";

function Problem({ state }: { state: TimetableState }) {
  return state.error ? (
    <p role="alert" className="m-0 rounded-block bg-alert-bg p-3 text-14 text-alert-ink">
      {state.error}
    </p>
  ) : null;
}

export function StartDraftForm({ sectionId, first }: { sectionId: string; first: boolean }) {
  const [state, dispatch, pending] = useActionState(startDraftAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-3 self-start">
      <input type="hidden" name="sectionId" value={sectionId} />
      <Button type="submit" disabled={pending} className="tablet:w-auto">
        {first ? "Crear el horario" : "Preparar un cambio"}
      </Button>
      <Problem state={state} />
    </form>
  );
}

/** One hour of the draft: course or activity, who teaches it, and a room if it is not theirs. */
export function BlockForm({
  sectionId,
  timetableId,
  weekday,
  position,
  block,
  courses,
  teachers,
  title,
}: {
  sectionId: string;
  timetableId: string;
  weekday: number;
  position: number;
  block: Block | null;
  courses: { id: string; name: string }[];
  teachers: { id: string; name: string }[];
  /** «Lunes, 1.ª hora». */
  title: string;
}) {
  const [state, dispatch, pending] = useActionState(saveBlockAction, {});
  const [subject, setSubject] = useState(block ? (block.subjectId ?? "") : (courses[0]?.id ?? ""));
  return (
    <form
      action={dispatch}
      className="flex flex-col gap-4 rounded-panel surface-paper p-6"
      data-block-form
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="m-0 text-20 font-semibold">{title}</h2>
        <Link
          href={`/docente/horario/${sectionId}?editar=1`}
          scroll={false}
          className="inline-flex min-h-[44px] items-center text-[15px] font-medium underline underline-offset-4"
        >
          Cerrar
        </Link>
      </div>
      <input type="hidden" name="sectionId" value={sectionId} />
      <input type="hidden" name="timetableId" value={timetableId} />
      <input type="hidden" name="weekday" value={weekday} />
      <input type="hidden" name="position" value={position} />
      <label className="flex flex-col gap-2">
        <span className={labelText}>Curso</span>
        <select
          name="subjectId"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          className={field}
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value="">Otra actividad</option>
        </select>
      </label>
      {subject === "" ? (
        <label className="flex flex-col gap-2">
          <span className={labelText}>Actividad</span>
          <input
            name="activity"
            maxLength={40}
            defaultValue={block?.subjectId ? "" : block?.title}
            className={field}
          />
        </label>
      ) : (
        <input type="hidden" name="activity" value="" />
      )}
      <label className="flex flex-col gap-2">
        <span className={labelText}>Docente</span>
        <select name="teacherId" defaultValue={block?.teacherId ?? ""} className={field}>
          <option value="">Por asignar</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-2">
        <span className={labelText}>Ambiente (vacío: el aula de la sección)</span>
        <input name="room" maxLength={40} defaultValue={block?.room ?? ""} className={field} />
      </label>
      <Problem state={state} />
      <Button type="submit" name="intent" value="guardar" disabled={pending}>
        {pending ? "Guardando…" : "Guardar esta hora"}
      </Button>
      {block ? (
        <Button type="submit" variant="text" name="intent" value="liberar" disabled={pending}>
          Dejar la hora libre
        </Button>
      ) : null}
    </form>
  );
}

export function PublishForm({
  id,
  startsOn,
  today,
}: {
  id: string;
  startsOn: string;
  today: string;
}) {
  const [state, dispatch, pending] = useActionState(publishAction, {});
  return (
    <form action={dispatch} className="flex flex-col gap-4" data-publish>
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-2">
        <span className={labelText}>Rige desde</span>
        <input
          type="date"
          name="startsOn"
          required
          min={today}
          defaultValue={startsOn < today ? today : startsOn}
          className={field}
        />
      </label>
      <Problem state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Publicando…" : "Publicar el horario"}
      </Button>
    </form>
  );
}
