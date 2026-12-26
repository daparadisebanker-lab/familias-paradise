import "server-only";

import { withActor, type Actor, type Tx } from "@/lib/db";
import { limaDateKey } from "@/lib/format";
import { gradeOfSection } from "@/lib/calendar/events";
import type { Stage } from "@/lib/domain/enums";

import type { Block, BlockInput, Clash, Period, Timetable } from "./model";

type StaffActor = Extract<Actor, { kind: "staff" }>;

type BlockRow = {
  weekday: number;
  position: number;
  subject_id: string | null;
  title: string;
  teacher_staff_id: string | null;
  teacher: string | null;
  room: string | null;
};

const toBlock = (b: BlockRow): Block => ({
  weekday: b.weekday,
  position: b.position,
  subjectId: b.subject_id,
  title: b.title,
  teacherId: b.teacher_staff_id,
  teacher: b.teacher,
  room: b.room,
});

type PeriodRow = {
  position: number;
  kind: Period["kind"];
  label: string;
  starts_at: string;
  ends_at: string;
};
const toPeriod = (p: PeriodRow): Period => ({
  position: p.position,
  kind: p.kind,
  label: p.label,
  start: p.starts_at.slice(0, 5),
  end: p.ends_at.slice(0, 5),
});

async function read(
  tx: Tx,
  sectionId: string,
  which: { on: string } | "borrador",
): Promise<Timetable | null> {
  const t = await tx.maybeOne<{
    id: string;
    starts_on: string;
    status: string;
    is_example: boolean;
  }>(
    `select id, starts_on::text as starts_on, status, is_example from public.timetables
      where section_id = $1 and ${which === "borrador" ? "status = 'borrador' and $2::date is null" : "status = 'publicado' and starts_on <= $2::date"}
      order by starts_on desc, published_at desc limit 1`,
    [sectionId, which === "borrador" ? null : which.on],
  );
  if (!t) return null;
  const [periods, blocks] = [
    await tx.query<PeriodRow>(
      `select p.position, p.kind, p.label, p.starts_at::text as starts_at, p.ends_at::text as ends_at
         from public.bell_periods p join public.sections s
           on s.stage = p.stage and s.school_year = p.school_year
        where s.id = $1 order by p.position`,
      [sectionId],
    ),
    await tx.query<BlockRow>(
      `select b.weekday, b.position, b.subject_id, coalesce(c.name, b.activity) as title,
              b.teacher_staff_id, t.display_name as teacher, b.room
         from public.timetable_blocks b
         left join public.curriculum_subjects c on c.id = b.subject_id
         left join public.staff t on t.id = b.teacher_staff_id
        where b.timetable_id = $1 order by b.weekday, b.position`,
      [t.id],
    ),
  ];
  return {
    id: t.id,
    sectionId,
    startsOn: t.starts_on,
    draft: t.status === "borrador",
    example: t.is_example,
    periods: periods.map(toPeriod),
    blocks: blocks.map(toBlock),
  };
}

/** The timetable in force for a section on `now`'s day, as this person may read it. */
export async function loadTimetable(
  actor: Actor,
  sectionId: string,
  now: Date,
): Promise<Timetable | null> {
  return withActor(actor, (tx) => read(tx, sectionId, { on: limaDateKey(now) }));
}

/**
 * The timetables in force for several sections, by section id: one reading for a family with
 * several children (Inicio's «Hoy» is refreshed live, so it must not read per child).
 */
export async function loadTimetables(
  actor: Actor,
  sectionIds: readonly string[],
  now: Date,
): Promise<Map<string, Timetable>> {
  const ids = [...new Set(sectionIds)];
  if (ids.length === 0) return new Map();
  return withActor(actor, async (tx) => {
    const tables = await tx.query<{
      id: string;
      section_id: string;
      starts_on: string;
      is_example: boolean;
    }>(
      `select distinct on (section_id) id, section_id, starts_on::text as starts_on, is_example
         from public.timetables t
        where section_id = any($1::uuid[]) and status = 'publicado' and t.starts_on <= $2::date
        order by section_id, t.starts_on desc, published_at desc`,
      [ids, limaDateKey(now)],
    );
    if (tables.length === 0) return new Map();
    const periods = await tx.query<PeriodRow & { section_id: string }>(
      `select s.id as section_id, p.position, p.kind, p.label, p.starts_at::text as starts_at,
              p.ends_at::text as ends_at
         from public.bell_periods p join public.sections s
           on s.stage = p.stage and s.school_year = p.school_year
        where s.id = any($1::uuid[]) order by p.position`,
      [tables.map((t) => t.section_id)],
    );
    const blocks = await tx.query<BlockRow & { timetable_id: string }>(
      `select b.timetable_id, b.weekday, b.position, b.subject_id,
              coalesce(c.name, b.activity) as title, b.teacher_staff_id,
              t.display_name as teacher, b.room
         from public.timetable_blocks b
         left join public.curriculum_subjects c on c.id = b.subject_id
         left join public.staff t on t.id = b.teacher_staff_id
        where b.timetable_id = any($1::uuid[]) order by b.weekday, b.position`,
      [tables.map((t) => t.id)],
    );
    return new Map(
      tables.map((t) => [
        t.section_id,
        {
          id: t.id,
          sectionId: t.section_id,
          startsOn: t.starts_on,
          draft: false,
          example: t.is_example,
          periods: periods.filter((x) => x.section_id === t.section_id).map(toPeriod),
          blocks: blocks.filter((x) => x.timetable_id === t.id).map(toBlock),
        },
      ]),
    );
  });
}

/** One hour of a teacher's own week, across every section and stage they teach in. */
export interface TeacherHour {
  weekday: number;
  start: string;
  end: string;
  title: string;
  section: string;
  sectionId: string;
  stage: Stage;
  room: string | null;
}

export async function loadTeacherWeek(actor: StaffActor, now: Date): Promise<TeacherHour[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<{
        weekday: number;
        starts_at: string;
        ends_at: string;
        title: string;
        section: string;
        section_id: string;
        stage: Stage;
        room: string | null;
      }>(
        `select b.weekday, p.starts_at::text as starts_at, p.ends_at::text as ends_at,
                coalesce(c.name, b.activity) as title, s.name as section, s.id as section_id,
                s.stage, b.room
           from public.sections s
           join lateral (
             select t.id from public.timetables t
              where t.section_id = s.id and t.status = 'publicado' and t.starts_on <= $1::date
              order by t.starts_on desc, t.published_at desc limit 1
           ) t on true
           join public.timetable_blocks b on b.timetable_id = t.id
           join public.bell_periods p on p.stage = s.stage and p.school_year = s.school_year
                                     and p.position = b.position
           left join public.curriculum_subjects c on c.id = b.subject_id
          where b.teacher_staff_id = auth.uid()
            and s.school_year = extract(year from $1::date)
          order by b.weekday, p.starts_at`,
        [limaDateKey(now)],
      )
    ).map((r) => ({
      weekday: r.weekday,
      start: r.starts_at.slice(0, 5),
      end: r.ends_at.slice(0, 5),
      title: r.title,
      section: r.section,
      sectionId: r.section_id,
      stage: r.stage,
      room: r.room,
    })),
  );
}

export type TimetableSection = {
  id: string;
  name: string;
  stage: Stage;
  /** This person writes its timetable (the stage's coordinator). */
  edits: boolean;
  published: string | null;
  draft: boolean;
};

/** The sections whose timetable this person sees here: the ones they edit, or work in. */
export async function loadTimetableSections(
  actor: StaffActor,
  now: Date,
): Promise<TimetableSection[]> {
  return withActor(actor, (tx) =>
    tx.query<TimetableSection>(
      `select s.id, s.name, s.stage, s.id in (select app.my_timetable_section_ids()) as edits,
              (select max(t.starts_on)::text from public.timetables t
                where t.section_id = s.id and t.status = 'publicado') as published,
              exists (select 1 from public.timetables t
                       where t.section_id = s.id and t.status = 'borrador') as draft
         from public.sections s
        where s.school_year = extract(year from $1::date)
          and (s.id in (select app.my_section_ids()) or s.id in (select app.my_timetable_section_ids()))
        order by s.stage, s.name`,
      [limaDateKey(now)],
    ),
  );
}

export interface TimetableEditor {
  draft: Timetable | null;
  clashes: Clash[];
  courses: { id: string; name: string; hours: number | null }[];
  teachers: { id: string; name: string }[];
}

/** What the coordinator needs to edit: the draft, its clashes, the courses and the teachers. */
export async function loadEditor(
  actor: StaffActor,
  section: { id: string; name: string; stage: Stage },
): Promise<TimetableEditor> {
  return withActor(actor, async (tx) => {
    const draft = await read(tx, section.id, "borrador");
    const clashes = draft
      ? await tx.query<Clash>(
          `select weekday, "position", kind, who, other_section as section
             from app.timetable_clashes($1) order by weekday, "position"`,
          [draft.id],
        )
      : [];
    const courses = await tx.query<{ id: string; name: string; hours: number | null }>(
      `select id, name, hours_per_week as hours from public.curriculum_subjects
        where stage = $1 and grade = $2 order by position`,
      [section.stage, gradeOfSection(section.name)],
    );
    const teachers = await tx.query<{ id: string; name: string }>(
      `select t.id, t.display_name as name from public.staff t
        where t.active and (t.id = (select tutor_staff_id from public.sections where id = $1)
           or exists (select 1 from public.staff_sections ss
                       where ss.section_id = $1 and ss.staff_id = t.id and ss.ended_at is null))
        order by t.display_name`,
      [section.id],
    );
    return { draft, clashes, courses, teachers };
  });
}

/**
 * Starts the next version as a draft: a copy of the one in force, so a correction is one
 * change and not a new timetable.
 */
export async function startDraft(
  actor: StaffActor,
  sectionId: string,
  startsOn: string,
  now: Date,
): Promise<void> {
  await withActor(actor, async (tx) => {
    const current = await read(tx, sectionId, { on: "2100-12-31" });
    const { id } = await tx.one<{ id: string }>(
      `insert into public.timetables (section_id, starts_on, created_by, created_at)
       values ($1, $2::date, auth.uid(), $3::timestamptz) returning id`,
      [sectionId, startsOn, now.toISOString()],
    );
    if (current)
      await tx.query(
        `insert into public.timetable_blocks
           (timetable_id, weekday, position, subject_id, activity, teacher_staff_id, room)
         select $1, b.weekday, b.position, b.subject_id, b.activity,
                -- Someone who no longer teaches the section leaves an hour to fill.
                case when b.teacher_staff_id = s.tutor_staff_id or exists (
                       select 1 from public.staff_sections ss where ss.section_id = s.id
                          and ss.staff_id = b.teacher_staff_id and ss.ended_at is null)
                     then b.teacher_staff_id end,
                b.room
           from public.timetable_blocks b, public.sections s
          where b.timetable_id = $2 and s.id = $3`,
        [id, current.id, sectionId],
      );
  });
}

export async function saveBlock(actor: StaffActor, d: BlockInput): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query(
      `insert into public.timetable_blocks
         (timetable_id, weekday, position, subject_id, activity, teacher_staff_id, room)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (timetable_id, weekday, position) do update
         set subject_id = excluded.subject_id, activity = excluded.activity,
             teacher_staff_id = excluded.teacher_staff_id, room = excluded.room`,
      [
        d.timetableId,
        d.weekday,
        d.position,
        d.subjectId || null,
        d.subjectId ? null : d.activity,
        d.teacherId || null,
        d.room || null,
      ],
    ),
  );
}

export async function clearBlock(
  actor: StaffActor,
  d: Pick<BlockInput, "timetableId" | "weekday" | "position">,
): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query(
      "delete from public.timetable_blocks where timetable_id = $1 and weekday = $2 and position = $3",
      [d.timetableId, d.weekday, d.position],
    ),
  );
}

/** Publishes the whole draft; the database refuses it empty or with a clash. */
export async function publishTimetable(
  actor: StaffActor,
  id: string,
  startsOn: string,
  now: Date,
): Promise<void> {
  await withActor(actor, async (tx) => {
    await tx.query("update public.timetables set starts_on = $2::date where id = $1", [
      id,
      startsOn,
    ]);
    await tx.one(
      `update public.timetables
          set status = 'publicado', published_by = auth.uid(), published_at = $2::timestamptz
        where id = $1 returning id`,
      [id, now.toISOString()],
    );
    await tx.query("select app.audit('timetables.published', 'timetables', $1, '{}'::jsonb)", [id]);
  });
}
