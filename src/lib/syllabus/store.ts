import "server-only";

import { BIMESTERS, type Bimester } from "@/lib/academics/bimesters";
import { schoolNow, type SchoolNow } from "@/lib/academics/learning";
import { withActor, type Actor, type Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { limaDateKey } from "@/lib/format";

import {
  emptyUnit,
  MAX_LEFTOVER,
  MAX_TITLE,
  MAX_UNITS,
  unitsInWeek,
  type BimesterState,
  type Unit,
} from "./model";
import { assignBimesters, sortSyllabusText } from "./sorter";

type StaffActor = Extract<Actor, { kind: "staff" }>;

export interface CourseCard {
  id: string;
  key: string;
  name: string;
  stage: Stage;
  grade: number;
  voice: string | null;
  /** This person writes it. */
  writes: boolean;
  /** This person reviews and publishes it. */
  reviews: boolean;
  /** The four bimesters: what stands published, and what is being made (null: nothing). */
  bimesters: {
    bimester: Bimester;
    published: boolean;
    making: "borrador" | "en_revision" | null;
  }[];
}

/** The one state a bimester shows: the work in the making over what stands published. */
export const stateOf = (b: CourseCard["bimesters"][number]): BimesterState =>
  b.making ?? (b.published ? "publicado" : "vacio");

const yearOf = (now: Date) => Number(limaDateKey(now).slice(0, 4));

/** Every course of the grades that have a section this year, as this person may read them. */
export async function loadCourses(
  actor: StaffActor,
  now: Date,
): Promise<{ now: SchoolNow; courses: CourseCard[] }> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<
      Omit<CourseCard, "bimesters"> & {
        states: { bimester: Bimester; status: BimesterState }[] | null;
      }
    >(
      `select c.id, c.area_key as key, c.name, c.stage, c.grade, y.voice,
              exists (select 1 from app.my_syllabus_courses() m
                       where m.subject_id = c.id and m.school_year = $1) as writes,
              c.stage in (select app.my_syllabus_review_stages()) as reviews,
              (select json_agg(json_build_object('bimester', b.bimester, 'status', b.status))
                 from public.syllabus_bimesters b where b.syllabus_id = y.id) as states
         from public.curriculum_subjects c
         left join public.syllabi y on y.subject_id = c.id and y.school_year = $1
        where exists (select 1 from public.sections s
                       where s.school_year = $1 and s.stage = c.stage
                         and app.section_grade(s.grade_label) = c.grade)
        order by c.stage, c.grade, c.position`,
      [yearOf(now)],
    );
    return {
      now: await schoolNow(tx, limaDateKey(now)),
      courses: rows.map(({ states, ...c }) => ({
        ...c,
        bimesters: BIMESTERS.map((bimester) => {
          const mine = (states ?? []).filter((s) => s.bimester === bimester);
          const making = mine.find((s) => s.status !== "publicado")?.status;
          return {
            bimester,
            published: mine.some((s) => s.status === "publicado"),
            making: making === "borrador" || making === "en_revision" ? making : null,
          };
        }),
      })),
    };
  });
}

export interface BimesterVersion {
  id: string;
  bimester: Bimester;
  version: number;
  state: Exclude<BimesterState, "vacio">;
  units: Unit[];
  leftover: string;
  example: boolean;
  writtenBy: string;
  updatedAt: Date;
  submittedAt: Date | null;
  returnNote: string | null;
  returnedBy: string | null;
  publishedBy: string | null;
  publishedAt: Date | null;
}

export interface CourseDetail {
  course: CourseCard;
  now: SchoolNow;
  /** Per bimester: the last published version and the one in the making. */
  published: Partial<Record<Bimester, BimesterVersion>>;
  making: Partial<Record<Bimester, BimesterVersion>>;
  /** What the school's site says the course worked on in each bimester of 2026. */
  worked2026: Record<Bimester, string[]>;
}

export async function loadCourse(
  actor: StaffActor,
  id: string,
  now: Date,
): Promise<CourseDetail | null> {
  const all = await loadCourses(actor, now);
  const course = all.courses.find((c) => c.id === id);
  if (!course) return null;
  return withActor(actor, async (tx) => {
    const rows = await tx.query<{
      id: string;
      bimester: Bimester;
      version: number;
      status: BimesterVersion["state"];
      units: Unit[];
      leftover: string;
      is_example: boolean;
      written_by: string;
      updated_at: Date | string;
      submitted_at: Date | string | null;
      return_note: string | null;
      returned_by: string | null;
      published_by: string | null;
      published_at: Date | string | null;
    }>(
      `select b.id, b.bimester, b.version, b.status, b.units, b.leftover, b.is_example,
              w.display_name as written_by, b.updated_at, b.submitted_at, b.return_note,
              r.display_name as returned_by, p.display_name as published_by, b.published_at
         from public.syllabus_bimesters b
         join public.syllabi y on y.id = b.syllabus_id
         join public.staff w on w.id = b.written_by
         left join public.staff r on r.id = b.returned_by
         left join public.staff p on p.id = b.published_by
        where y.subject_id = $1 and y.school_year = $2
        order by b.bimester, b.version`,
      [id, yearOf(now)],
    );
    const worked = await tx.query<{ text: string; bimesters: number[] | string }>(
      `select text, bimesters from public.curriculum_statements
        where subject_id = $1 and kind = 'trabajado_2026' order by position`,
      [id],
    );
    const published: CourseDetail["published"] = {};
    const making: CourseDetail["making"] = {};
    const at = (d: Date | string | null) => (d ? new Date(d) : null);
    for (const r of rows)
      (r.status === "publicado" ? published : making)[r.bimester] = {
        id: r.id,
        bimester: r.bimester,
        version: r.version,
        state: r.status,
        units: r.units.map((u) => ({ ...emptyUnit(), ...u })),
        leftover: r.leftover,
        example: r.is_example,
        writtenBy: r.written_by,
        updatedAt: new Date(r.updated_at),
        submittedAt: at(r.submitted_at),
        returnNote: r.return_note,
        returnedBy: r.returned_by,
        publishedBy: r.published_by,
        publishedAt: at(r.published_at),
      };
    const inBimester = (b: Bimester) =>
      worked
        .filter((w) => String(w.bimesters).match(/\d/g)?.includes(String(b)))
        .map((w) => w.text);
    return {
      course,
      now: all.now,
      published,
      making,
      worked2026: { 1: inBimester(1), 2: inBimester(2), 3: inBimester(3), 4: inBimester(4) },
    };
  });
}

/** The course's syllabus of the year, made the first time its teacher writes in it. */
async function syllabusId(tx: Tx, subjectId: string, now: Date): Promise<string> {
  const read = () =>
    tx.maybeOne<{ id: string }>(
      "select id from public.syllabi where subject_id = $1 and school_year = $2",
      [subjectId, yearOf(now)],
    );
  const found = await read();
  if (found) return found.id;
  const made = await tx.maybeOne<{ id: string }>(
    `insert into public.syllabi (subject_id, school_year, created_by, created_at)
     values ($1, $2, auth.uid(), $3::timestamptz)
     on conflict (subject_id, school_year) do nothing returning id`,
    [subjectId, yearOf(now), now.toISOString()],
  );
  return (made ?? (await read()))!.id;
}

export async function saveVoice(
  actor: StaffActor,
  subjectId: string,
  voice: string,
  now: Date,
): Promise<void> {
  await withActor(actor, async (tx) => {
    const id = await syllabusId(tx, subjectId, now);
    await tx.one("update public.syllabi set voice = $2 where id = $1 returning id", [id, voice]);
  });
}

/** Saves the draft of a bimester, starting it if there is none. */
async function write(
  tx: Tx,
  syllabus: string,
  bimester: Bimester,
  units: Unit[],
  leftover: string,
  now: Date,
): Promise<string> {
  const saved = await tx.maybeOne<{ id: string }>(
    `update public.syllabus_bimesters
        set units = $3::jsonb, leftover = $4, written_by = auth.uid(), updated_at = $5::timestamptz
      where syllabus_id = $1 and bimester = $2 and status <> 'publicado' returning id`,
    [syllabus, bimester, JSON.stringify(units), leftover, now.toISOString()],
  );
  if (saved) return saved.id;
  return (
    await tx.one<{ id: string }>(
      `insert into public.syllabus_bimesters
         (syllabus_id, bimester, units, leftover, written_by, created_at, updated_at)
       values ($1, $2, $3::jsonb, $4, auth.uid(), $5::timestamptz, $5::timestamptz) returning id`,
      [syllabus, bimester, JSON.stringify(units), leftover, now.toISOString()],
    )
  ).id;
}

const audit = (tx: Tx, action: string, id: string) =>
  tx.query("select app.audit($1, 'syllabus_bimesters', $2, '{}'::jsonb)", [action, id]);

export async function saveDraft(
  actor: StaffActor,
  d: { subjectId: string; bimester: Bimester; units: Unit[]; leftover: string; submit: boolean },
  now: Date,
): Promise<void> {
  await withActor(actor, async (tx) => {
    const id = await write(
      tx,
      await syllabusId(tx, d.subjectId, now),
      d.bimester,
      d.units,
      d.leftover,
      now,
    );
    if (!d.submit) return;
    await tx.one(
      `update public.syllabus_bimesters set status = 'en_revision', submitted_by = auth.uid(),
              submitted_at = $2::timestamptz where id = $1 returning id`,
      [id, now.toISOString()],
    );
    await audit(tx, "syllabi.submitted", id);
  });
}

export const START_FROM = ["blanco", "publicado", "2026"] as const;
export type StartFrom = (typeof START_FROM)[number];

/** Starts a draft: empty, from what is published (a correction), or from 2026's work. */
export async function startDraft(
  actor: StaffActor,
  detail: CourseDetail,
  bimester: Bimester,
  from: StartFrom,
  now: Date,
): Promise<void> {
  const units =
    from === "publicado"
      ? (detail.published[bimester]?.units ?? [])
      : from === "2026"
        ? detail.worked2026[bimester]
            .slice(0, MAX_UNITS)
            .map((t) => ({ ...emptyUnit(), title: t.slice(0, MAX_TITLE) }))
        : [emptyUnit()];
  if (detail.making[bimester]) return;
  await withActor(actor, async (tx) => {
    await write(tx, await syllabusId(tx, detail.course.id, now), bimester, units, "", now);
  });
}

/** Sorts pasted text again on the server and keeps it as drafts, one per bimester found. */
export async function savePasted(
  actor: StaffActor,
  d: { subjectId: string; text: string; bimester: Bimester },
  now: Date,
): Promise<Bimester[]> {
  const found = assignBimesters(sortSyllabusText(d.text), d.bimester);
  if (found.length === 0) throw new Error("syllabus_paste_empty");
  await withActor(actor, async (tx) => {
    const id = await syllabusId(tx, d.subjectId, now);
    for (const b of found) {
      const leftover = b.leftover.join("\n");
      if (leftover.length > MAX_LEFTOVER) throw new Error("syllabus_paste_unread");
      await write(tx, id, b.bimester, b.units, leftover, now);
    }
  });
  return found.map((b) => b.bimester);
}

export type Decision =
  { kind: "publicar" } | { kind: "devolver"; note: string } | { kind: "retirar" };

/** The review: publish it, return it with a note; or its teacher takes it back. */
export async function decide(
  actor: StaffActor,
  id: string,
  decision: Decision,
  now: Date,
): Promise<void> {
  await withActor(actor, async (tx) => {
    if (decision.kind === "publicar")
      await tx.one(
        `update public.syllabus_bimesters set status = 'publicado', published_by = auth.uid(),
                published_at = $2::timestamptz where id = $1 returning id`,
        [id, now.toISOString()],
      );
    else
      await tx.one(
        `update public.syllabus_bimesters set status = 'borrador', return_note = $2::text,
                returned_by = case when $2::text is null then null else auth.uid() end
          where id = $1 returning id`,
        [id, decision.kind === "devolver" ? decision.note : null],
      );
    await audit(
      tx,
      {
        publicar: "syllabi.published",
        devolver: "syllabi.returned",
        retirar: "syllabi.withdrawn",
      }[decision.kind],
      id,
    );
  });
}

export interface NowUnit {
  subjectId: string;
  key: string;
  course: string;
  title: string;
  canDo: string[];
}

/** What each course of a section works on this week, from its published syllabi. */
export async function loadUnitsNow(
  actor: StaffActor,
  sectionId: string,
  now: Date,
): Promise<{ bimester: Bimester; units: NowUnit[] }> {
  return withActor(actor, async (tx) => {
    const school = await schoolNow(tx, limaDateKey(now));
    const rows = await tx.query<{ id: string; key: string; name: string; units: Unit[] }>(
      `select distinct on (c.position, c.id) c.id, c.area_key as key, c.name, b.units
         from public.sections s
         join public.curriculum_subjects c on c.stage = s.stage
                                          and c.grade = app.section_grade(s.grade_label)
         join public.syllabi y on y.subject_id = c.id and y.school_year = s.school_year
         join public.syllabus_bimesters b on b.syllabus_id = y.id and b.status = 'publicado'
        where s.id = $1 and b.bimester = $2
        order by c.position, c.id, b.version desc`,
      [sectionId, school.bimester],
    );
    return {
      bimester: school.bimester,
      units: rows.flatMap((r) =>
        unitsInWeek(r.units, school.bimester, school.week ?? 1).map((u) => ({
          subjectId: r.id,
          key: r.key,
          course: r.name,
          title: u.title,
          canDo: u.can_do,
        })),
      ),
    };
  });
}

const REASONS: [RegExp, string][] = [
  [/syllabus_incomplete/, "Falta completar una unidad. Mire lo que está marcado."],
  [/syllabus_has_leftover/, "Todavía hay líneas sin lugar. Muévalas a una unidad o bórrelas."],
  [/syllabus_in_review/, "Ese bimestre ya está en revisión. Retírelo para cambiarlo."],
  [/syllabus_needs_second_person/, "Lo publica alguien distinto de quien lo escribió."],
  [/syllabus_published/, "Ese bimestre ya se publicó. Prepare una corrección."],
  [/syllabus_paste_empty/, "Pegue primero el texto del sílabo."],
  [
    /syllabus_paste_unread/,
    "Casi nada del texto tiene un título que reconozcamos. Escriba «Unidad 1», «Aprendizajes» o «Evaluación» sobre cada parte y pruebe otra vez.",
  ],
];
export function syllabusProblem(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return (
    REASONS.find(([p]) => p.test(message))?.[1] ?? "No pudimos guardar el cambio. Intente de nuevo."
  );
}
