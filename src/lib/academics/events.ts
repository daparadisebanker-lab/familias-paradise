import "server-only";

import { z } from "zod";

import {
  EVENT_KINDS,
  EVENT_KIND_LABEL,
  SOURCE_DOCUMENT_IDS,
  SOURCE_DOCUMENTS,
  type Audience,
  type CalendarEvent,
  type EventKind,
  type EventSource,
  type SourceDocumentId,
} from "@/lib/calendar/types";
import { withActor, type Actor } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";

/**
 * School dates and notices (migration 0022) read and written as the calendar's one event
 * model, `CalendarEvent` (src/lib/calendar/types.ts): the same type the calendar components
 * draw, whatever the source (the document files, the app's weeks, these rows).
 */
export { EVENT_KINDS, EVENT_KIND_LABEL, type CalendarEvent, type EventKind };

/** What a teacher may add for their section (the database allows exactly these). */
export const TEACHER_EVENT_KINDS = ["aviso", "actividad", "evaluacion", "conferencia"] as const;

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elija una fecha.");

/** A teacher's date or notice for their section. */
export const sectionEventInput = z
  .object({
    sectionId: z.uuid(),
    kind: z.enum(TEACHER_EVENT_KINDS),
    title: z.string().trim().min(3, "Escriba un título.").max(120, "Hasta 120 caracteres."),
    body: z.string().trim().max(600, "Hasta 600 caracteres.").nullable().optional(),
    startsOn: isoDay,
    endsOn: isoDay.nullable().optional(),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora no válida.")
      .nullable()
      .optional(),
  })
  .refine((d) => !d.endsOn || d.endsOn > d.startsOn, {
    message: "La fecha final va después de la inicial.",
    path: ["endsOn"],
  });
export type SectionEventInput = z.infer<typeof sectionEventInput>;

export type EventRow = {
  id: string;
  kind: EventKind;
  title: string;
  body: string | null;
  starts_on: string;
  ends_on: string | null;
  at_time: string | null;
  audience: "todos" | "etapa" | "grado" | "seccion";
  audience_stage: Stage | null;
  audience_grade: number | null;
  audience_section_id: string | null;
  section_name: string | null;
  created_by: string | null;
  source: string;
  source_page: string | null;
  is_example: boolean;
};

/** A document the row names, as one of the calendar's SOURCE_DOCUMENTS when it is one. */
function documentOf(source: string): SourceDocumentId | null {
  const name = source.toLocaleLowerCase("es-PE");
  for (const id of SOURCE_DOCUMENT_IDS) {
    const doc = SOURCE_DOCUMENTS[id];
    if (name === doc.title.toLocaleLowerCase("es-PE")) return id;
    if (name === doc.file.toLocaleLowerCase("es-PE")) return id;
    if (name === (doc.file.split("/").at(-1) ?? "").toLocaleLowerCase("es-PE")) return id;
  }
  return null;
}

/** Where a row comes from, as the calendar's source model. */
function sourceOf(r: EventRow): EventSource {
  // Entered by someone at school: the line written when it was registered.
  if (r.created_by) return { kind: "registro", line: r.source };
  const doc = documentOf(r.source);
  const page = r.source_page ? Number(r.source_page) : NaN;
  if (doc && Number.isInteger(page) && page > 0) return { kind: "document", document: doc, page };
  return {
    kind: "colegio",
    document: r.source,
    ...(r.source_page ? { page: r.source_page } : {}),
  };
}

/** Pure: a row as the calendar's CalendarEvent. */
export function toCalendarEvent(r: EventRow): CalendarEvent {
  const audience: Audience =
    r.audience === "todos"
      ? { scope: "all" }
      : r.audience === "etapa"
        ? { scope: "stage", stages: [r.audience_stage!] }
        : r.audience === "grado"
          ? { scope: "grade", stage: r.audience_stage!, grades: [r.audience_grade!] }
          : { scope: "section", sections: [r.audience_section_id!] };
  return {
    id: r.id,
    date: r.starts_on,
    ...(r.ends_on ? { end: r.ends_on } : {}),
    ...(r.at_time ? { time: r.at_time.slice(0, 5) } : {}),
    kind: r.kind,
    title: r.title,
    ...(r.body ? { body: r.body } : {}),
    audience,
    source: sourceOf(r),
    ...(r.is_example ? { example: true } : {}),
  };
}

const EVENT_COLUMNS = `e.id, e.kind, e.title, e.body, e.starts_on::text as starts_on,
  e.ends_on::text as ends_on, e.at_time::text as at_time, e.audience, e.audience_stage,
  e.audience_grade, e.audience_section_id, s.name as section_name, e.created_by, e.source,
  e.source_page,
  e.is_example`;

/**
 * Dates from `from` on, as the actor may read them (families: what reaches their children's
 * sections; staff: the school's). `sectionId` narrows to what reaches that section.
 */
export async function loadEvents(
  actor: Actor,
  options: { from: string; sectionId?: string; limit?: number },
): Promise<CalendarEvent[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<EventRow>(
      `select ${EVENT_COLUMNS}
         from public.school_events e
         left join public.sections s on s.id = e.audience_section_id
        where e.withdrawn_at is null and coalesce(e.ends_on, e.starts_on) >= $1::date
          and ($2::uuid is null or e.audience = 'todos'
               or e.audience_section_id = $2
               or exists (select 1 from public.sections x where x.id = $2
                           and ((e.audience = 'etapa' and x.stage = e.audience_stage)
                             or (e.audience = 'grado' and x.stage = e.audience_stage
                                 and app.section_grade(x.grade_label) = e.audience_grade))))
        order by e.starts_on, e.at_time nulls first, e.created_at
        limit $3`,
      [options.from, options.sectionId ?? null, options.limit ?? 50],
    );
    return rows.map(toCalendarEvent);
  });
}

/**
 * A teacher adds a date or a notice for a section they work in. The source line names
 * them and the day; the database checks the section and the kind. Audited.
 */
export async function addSectionEvent(
  actor: Actor,
  input: SectionEventInput,
  now: Date,
  source: (staffName: string) => string,
): Promise<{ id: string }> {
  const d = sectionEventInput.parse(input);
  return withActor(actor, async (tx) => {
    const me = await tx.one<{ display_name: string }>(
      "select display_name from public.staff where id = auth.uid()",
    );
    const row = await tx.one<{ id: string }>(
      `insert into public.school_events
         (kind, title, body, starts_on, ends_on, at_time, audience, audience_section_id,
          created_by, source, created_at)
       values ($1, $2, $3, $4::date, $5::date, $6::time, 'seccion', $7, auth.uid(), $8, $9::timestamptz)
       returning id`,
      [
        d.kind,
        d.title,
        d.body || null,
        d.startsOn,
        d.endsOn || null,
        d.time || null,
        d.sectionId,
        source(me.display_name),
        now.toISOString(),
      ],
    );
    await tx.query("select app.audit($1, 'school_events', $2, $3::jsonb)", [
      "school_events.added",
      row.id,
      JSON.stringify({ kind: d.kind, section: d.sectionId }),
    ]);
    return row;
  });
}
