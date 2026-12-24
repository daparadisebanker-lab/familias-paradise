import "server-only";

import { randomUUID } from "node:crypto";

import { withActor, type Actor, type Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { formatSection, studentShortName } from "@/lib/format";

import {
  FAMILY_PARTS,
  partState,
  type FamilyPart,
  type Part,
  type PartData,
  type ProfileRecord,
} from "./model";

type StaffActor = Extract<Actor, { kind: "staff" }>;
type GuardianActor = Extract<Actor, { kind: "guardian" }>;

// ── Reading ──────────────────────────────────────────────────────────────────────────
type Row = {
  id: string;
  student_id: string;
  part: Part;
  household: number;
  data: ProfileRecord["data"] | string;
  status: ProfileRecord["status"];
  source: ProfileRecord["source"];
  given_by_guardian: string | null;
  given_by: string | null;
  given_at: Date | string;
  note: string | null;
  batch: string;
  confirmed_at: Date | string | null;
};
/** Every record of these students that this person may read, newest first. */
async function records(tx: Tx, studentIds: readonly string[]): Promise<ProfileRecord[]> {
  const rows = await tx.query<Row>(
    `select r.id, r.student_id, r.part, r.household, r.data, r.status, r.source,
            r.given_by_guardian, coalesce(g.full_name, t.display_name) as given_by,
            r.given_at, r.note, r.batch, c.confirmed_at
       from public.profile_records r
       join public.students st on st.id = r.student_id
       join public.sections s on s.id = st.section_id
       left join public.guardians g on g.id = r.given_by_guardian
       left join public.staff t on t.id = r.given_by_staff
       left join lateral (
         select max(x.confirmed_at) as confirmed_at from public.profile_confirmations x
          where x.record_id = r.id and x.school_year = s.school_year) c on true
      where r.student_id = any($1::uuid[]) and r.status <> 'retirado'
      order by r.given_at desc, (r.status = 'propuesto') desc, r.id`,
    [studentIds],
  );
  return rows.map((r) => ({
    id: r.id,
    studentId: r.student_id,
    part: r.part,
    household: r.household,
    data: typeof r.data === "string" ? JSON.parse(r.data) : r.data,
    status: r.status,
    source: r.source,
    givenByGuardian: r.given_by_guardian,
    givenBy: r.given_by,
    givenAt: new Date(r.given_at),
    note: r.note,
    batch: r.batch,
    confirmedAt: r.confirmed_at ? new Date(r.confirmed_at) : null,
  }));
}

/** The records of one part, typed. */
export const ofPart = <P extends Part>(
  all: readonly ProfileRecord[],
  part: P,
  household?: number,
): ProfileRecord<P>[] =>
  all.filter(
    (r) => r.part === part && (household === undefined || r.household === household),
  ) as ProfileRecord<P>[];
export const current = <P extends Part>(rs: readonly ProfileRecord<P>[]) =>
  rs.find((r) => r.status === "vigente") ?? null;
export const proposed = <P extends Part>(rs: readonly ProfileRecord<P>[]) =>
  rs.find((r) => r.status === "propuesto") ?? null;

export interface ProfileStudent {
  id: string;
  firstName: string;
  lastName: string;
  shortName: string;
  birthDate: string | null;
  sectionId: string;
  sectionName: string;
  stage: Stage;
  schoolYear: number;
  tutor: string | null;
  tutorId: string | null;
}
type StudentRow = {
  id: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  section_id: string;
  section_name: string;
  stage: Stage;
  school_year: number;
  tutor: string | null;
  tutor_id: string | null;
};
const studentSql = (
  more = "",
) => `select st.id, st.first_name, st.last_name, st.birth_date::text as birth_date,
    s.id as section_id, s.name as section_name, s.stage, s.school_year,
    t.display_name as tutor, s.tutor_staff_id as tutor_id${more}
  from public.students st join public.sections s on s.id = st.section_id
  left join public.staff t on t.id = s.tutor_staff_id`;
const toStudent = (r: StudentRow): ProfileStudent => ({
  id: r.id,
  firstName: r.first_name,
  lastName: r.last_name,
  shortName: studentShortName(r.first_name, r.last_name),
  birthDate: r.birth_date,
  sectionId: r.section_id,
  sectionName: formatSection(r.section_name),
  stage: r.stage,
  schoolYear: Number(r.school_year),
  tutor: r.tutor,
  tutorId: r.tutor_id,
});

export interface Adult {
  id: string;
  name: string;
  relationship: string;
  household: number;
  verified: boolean;
  /** Office only: the rest of the staff reach a family through a conversation. */
  phone: string | null;
  email: string | null;
}
export interface StaffProfile {
  student: ProfileStudent;
  /** Empty for whoever may not read the family. */
  adults: Adult[];
  records: ProfileRecord[];
  /** The section is one of this person's: they read its records and write to its families. */
  mine: boolean;
  /** Whether this person reads whom to call. */
  readsCalls: boolean;
}

/** The profile as a member of staff may read it; null when the student is not theirs to see. */
export async function loadStaffProfile(
  actor: StaffActor,
  studentId: string,
): Promise<StaffProfile | null> {
  return withActor(actor, async (tx) => {
    const st = await tx.maybeOne<StudentRow & { mine: boolean; calls: boolean }>(
      `${studentSql(", st.section_id in (select app.my_section_ids()) as mine, app.has_staff_role('admin') or app.may_call_family(st.id) as calls")}
        where st.id = $1 and st.active`,
      [studentId],
    );
    if (!st) return null;
    const adults = await tx.query<{
      id: string;
      full_name: string;
      relationship: string;
      household: number;
      verified: boolean;
      phone_e164: string | null;
      email: string | null;
    }>(
      `select g.id, g.full_name, gs.relationship, gs.household,
              gs.verified_at is not null as verified, c.phone_e164, c.email
         from public.guardian_students gs join public.guardians g on g.id = gs.guardian_id
         left join public.guardian_contacts c on c.guardian_id = g.id
        where gs.student_id = $1 and gs.revoked_at is null
        order by gs.household, g.full_name`,
      [studentId],
    );
    return {
      student: toStudent(st),
      adults: adults.map((a) => ({
        id: a.id,
        name: a.full_name,
        relationship: a.relationship,
        household: a.household,
        verified: a.verified,
        phone: a.phone_e164,
        email: a.email,
      })),
      records: await records(tx, [studentId]),
      mine: st.mine,
      readsCalls: st.calls,
    };
  });
}

export interface ClassSection {
  id: string;
  name: string;
  stage: Stage;
  mine: boolean;
}
export interface ClassStudent {
  id: string;
  name: string;
  /** No one to call in an emergency yet. Null: this person does not read it. */
  nobodyToCall: boolean | null;
}
/** SW-09: the sections this person may open, and the students of one of them. */
export async function loadClass(
  actor: StaffActor,
  asked: string | undefined,
  schoolYear: number,
): Promise<{ sections: ClassSection[]; section: ClassSection | null; students: ClassStudent[] }> {
  return withActor(actor, async (tx) => {
    const sections = await tx.query<{ id: string; name: string; stage: Stage; mine: boolean }>(
      `select s.id, s.name, s.stage, s.id in (select app.my_section_ids()) as mine
         from public.sections s
        where s.school_year = $1
          and (app.is_school_wide_staff() or s.id in (select app.my_section_ids()))
        order by mine desc, s.stage, app.section_grade(s.grade_label), s.name`,
      [schoolYear],
    );
    const section = sections.find((s) => s.id === asked) ?? sections[0] ?? null;
    if (!section) return { sections, section, students: [] };
    const students = await tx.query<{
      id: string;
      first_name: string;
      last_name: string;
      reads: boolean;
      has: boolean;
    }>(
      `select st.id, st.first_name, st.last_name,
              app.has_staff_role('admin') or app.may_call_family(st.id) as reads,
              exists (select 1 from public.profile_records r
                       where r.student_id = st.id and r.part = 'emergencia'
                         and r.status in ('vigente', 'propuesto')) as has
         from public.students st where st.section_id = $1 and st.active
        order by st.first_name, st.last_name`,
      [section.id],
    );
    return {
      sections,
      section,
      students: students.map((s) => ({
        id: s.id,
        name: studentShortName(s.first_name, s.last_name),
        nobodyToCall: s.reads ? !s.has : null,
      })),
    };
  });
}

export interface FamilyFile {
  student: ProfileStudent;
  household: number;
  records: ProfileRecord[];
  /** The guardian's other children, to give the same home or contacts once. */
  siblings: { id: string; firstName: string }[];
  teachers: { name: string; area: string | null; tutor: boolean }[];
  /** People of this guardian's own household; never the names of another. */
  people: { name: string; relationship: string; self: boolean }[];
}
/** The family's own reading of one child; null for any child that is not theirs. */
export async function loadFamilyFile(
  actor: GuardianActor,
  studentId: string,
): Promise<FamilyFile | null> {
  return withActor(actor, async (tx) => {
    const kids = await tx.query<StudentRow & { household: number }>(
      `${studentSql(", app.my_household_of(st.id) as household")}
        where st.id in (select app.my_student_ids()) and st.active
        order by st.birth_date nulls last, st.first_name`,
    );
    const me = kids.find((k) => k.id === studentId);
    if (!me) return null;
    const teachers = await tx.query<{
      student_id: string;
      display_name: string;
      area: string | null;
      is_tutor: boolean;
    }>("select * from app.my_children_teachers() order by is_tutor desc, display_name");
    const people = await tx.query<{
      full_name: string | null;
      relationship: string | null;
      same_household: boolean;
      is_self: boolean;
    }>("select * from app.my_family_access() where student_id = $1 and verified", [studentId]);
    return {
      student: toStudent(me),
      household: me.household,
      records: await records(tx, [studentId]),
      siblings: kids
        .filter((k) => k.id !== studentId)
        .map((k) => ({ id: k.id, firstName: k.first_name })),
      teachers: teachers
        .filter((t) => t.student_id === studentId)
        .map((t) => ({ name: t.display_name, area: t.area, tutor: t.is_tutor })),
      people: people
        .filter((p) => p.same_household && p.full_name)
        .map((p) => ({
          name: p.full_name!,
          relationship: p.relationship ?? "",
          self: p.is_self,
        })),
    };
  });
}

/** The family parts of each child that ask for something now, for Inicio and «Cuenta». */
export async function loadFamilyPending(actor: GuardianActor): Promise<
  {
    studentId: string;
    firstName: string;
    parts: FamilyPart[];
    /** The most pressing part the school has nothing for. */
    missing: FamilyPart | null;
  }[]
> {
  return withActor(actor, async (tx) => {
    const kids = await tx.query<{
      id: string;
      first_name: string;
      school_year: number;
      household: number;
    }>(
      `select st.id, st.first_name, s.school_year, app.my_household_of(st.id) as household
         from public.students st join public.sections s on s.id = st.section_id
        where st.id in (select app.my_student_ids()) and st.active
        order by st.birth_date nulls last, st.first_name`,
    );
    const all = await records(
      tx,
      kids.map((k) => k.id),
    );
    return kids.map((k) => {
      const state = (p: FamilyPart) =>
        partState(
          all.filter(
            (r) =>
              r.studentId === k.id &&
              r.part === p &&
              (p === "identidad" || r.household === k.household),
          ),
          Number(k.school_year),
        );
      return {
        studentId: k.id,
        firstName: k.first_name,
        parts: FAMILY_PARTS.filter((p) =>
          ["falta", "devuelto", "por_confirmar"].includes(state(p)),
        ),
        missing:
          (["emergencia", "hogar", "identidad"] as const).find((p) => state(p) === "falta") ?? null,
      };
    });
  });
}

export interface Proposal {
  batch: string;
  part: FamilyPart;
  givenBy: string | null;
  givenAt: Date;
  data: ProfileRecord["data"];
  students: {
    id: string;
    name: string;
    section: string;
    before: ProfileRecord["data"] | null;
  }[];
}
/** What families gave and the office has not decided, oldest first; siblings together. */
export async function loadProposals(actor: StaffActor): Promise<Proposal[]> {
  return withActor(actor, async (tx) => {
    const ids = await tx.query<StudentRow>(
      `${studentSql()} where st.id in (select student_id from public.profile_records where status = 'propuesto')
        order by st.first_name`,
    );
    const students = ids.map(toStudent);
    const all = await records(
      tx,
      students.map((s) => s.id),
    );
    const out = new Map<string, Proposal>();
    for (const r of all.filter((x) => x.status === "propuesto")) {
      const st = students.find((s) => s.id === r.studentId)!;
      const p = out.get(r.batch) ?? {
        batch: r.batch,
        part: r.part as FamilyPart,
        givenBy: r.givenBy,
        givenAt: r.givenAt,
        data: r.data,
        students: [],
      };
      p.students.push({
        id: st.id,
        name: studentShortName(st.firstName, st.lastName),
        section: st.sectionName,
        before:
          current(ofPart(all, r.part, r.household).filter((x) => x.studentId === st.id))?.data ??
          null,
      });
      out.set(r.batch, p);
    }
    return [...out.values()].sort((a, b) => a.givenAt.getTime() - b.givenAt.getTime());
  });
}

// ── Writing ──────────────────────────────────────────────────────────────────────────

/** The family gives or corrects a part, for one child or for several siblings at once. */
export async function propose<P extends FamilyPart>(
  actor: GuardianActor,
  part: P,
  studentIds: readonly string[],
  data: PartData[P],
  now: Date,
): Promise<void> {
  const batch = randomUUID();
  await withActor(actor, async (tx) => {
    for (const id of new Set(studentIds))
      await tx.query(
        `insert into public.profile_records
           (student_id, part, household, data, status, source, given_by_guardian, given_at, batch)
         values ($1, $2, case when $2 = 'identidad' then 0 else app.my_household_of($1) end,
                 $3::jsonb, 'propuesto', 'familia', auth.uid(), $4::timestamptz, $5)`,
        [id, part, JSON.stringify(data), now.toISOString(), batch],
      );
  });
}

/** The family takes back what the office has not decided. */
export async function withdraw(actor: GuardianActor, recordId: string): Promise<void> {
  await withActor(actor, (tx) =>
    tx.one("update public.profile_records set status = 'retirado' where id = $1 returning id", [
      recordId,
    ]),
  );
}

/** «Sigue igual». */
export async function confirmRecord(
  actor: GuardianActor,
  recordId: string,
  now: Date,
): Promise<void> {
  await withActor(actor, (tx) =>
    tx.one(
      `insert into public.profile_confirmations (record_id, school_year, guardian_id, confirmed_at)
       select r.id, s.school_year, auth.uid(), $2::timestamptz
         from public.profile_records r join public.students st on st.id = r.student_id
         join public.sections s on s.id = st.section_id
        where r.id = $1
       returning id`,
      [recordId, now.toISOString()],
    ),
  );
}

/** The office accepts or returns what a family gave: every sibling of the batch at once. */
export async function decide(
  actor: StaffActor,
  batch: string,
  decision: { accept: true } | { accept: false; note: string },
  now: Date,
): Promise<number> {
  return withActor(
    actor,
    async (tx) =>
      (
        await tx.query(
          `update public.profile_records
              set status = $2, note = $3, decided_by = auth.uid(), decided_at = $4::timestamptz
            where batch = $1 and status = 'propuesto' returning id`,
          [
            batch,
            decision.accept ? "vigente" : "devuelto",
            decision.accept ? null : decision.note,
            now.toISOString(),
          ],
        )
      ).length,
  );
}

/** The office records a value itself (a paper form, a phone call). */
export async function record<P extends Part>(
  actor: StaffActor,
  part: P,
  studentId: string,
  household: number,
  data: PartData[P],
  now: Date,
): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query(
      `insert into public.profile_records
         (student_id, part, household, data, status, source, given_by_staff, given_at)
       values ($1, $2, $3, $4::jsonb, 'vigente', 'oficina', auth.uid(), $5::timestamptz)`,
      [studentId, part, household, JSON.stringify(data), now.toISOString()],
    ),
  );
}
