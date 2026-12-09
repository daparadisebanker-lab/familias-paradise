import { z } from "zod";

import { STAFF_ROLES, withActor, type StaffRole } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";

import type { StaffActor } from "./actor";
import { endGuardianSessions } from "./links";

/**
 * Roster, sections, staff and assignments for the admin console (E1-09), and student
 * withdrawal (E1-10). The admin reads names, sections and contacts; RLS gives the admin no
 * access to windows, replies or captures, so nothing here can show their content.
 */

export interface SectionRow {
  id: string;
  name: string;
  stage: Stage;
  grade: string;
  tutorId: string | null;
  tutorName: string | null;
  /** Family-facing title ("su tutora"); null = neutral wording. */
  tutorTitle: "tutora" | "tutor" | "maestra" | "maestro" | null;
  students: number;
  teachers: { staffId: string; name: string; area: string | null }[];
}

export interface StaffRow {
  id: string;
  displayName: string;
  fullName: string;
  email: string;
  role: StaffRole;
  active: boolean;
}

export interface StudentRow {
  id: string;
  firstName: string;
  lastName: string;
  ref: string | null;
  sectionId: string;
  sectionName: string;
  active: boolean;
  withdrawnAt: Date | null;
  /** How family-facing copy refers to the child; null = neutral wording. */
  pronoun: "el" | "ella" | null;
  guardians: {
    name: string;
    relationship: string;
    status: "verificado" | "pendiente" | "retirado";
  }[];
}

export async function listSections(actor: StaffActor, schoolYear: number): Promise<SectionRow[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<{
      id: string;
      name: string;
      stage: Stage;
      grade_label: string;
      tutor_staff_id: string | null;
      tutor: string | null;
      tutor_title: SectionRow["tutorTitle"];
      students: number;
    }>(
      `select s.id, s.name, s.stage, s.grade_label, s.tutor_staff_id, t.display_name as tutor, s.tutor_title,
              (select count(*)::int from public.students st where st.section_id = s.id and st.active) as students
         from public.sections s left join public.staff t on t.id = s.tutor_staff_id
        where s.school_year = $1 order by s.stage, s.name`,
      [schoolYear],
    );
    const teachers = await tx.query<{
      section_id: string;
      staff_id: string;
      display_name: string;
      area: string | null;
    }>(
      `select ss.section_id, ss.staff_id, t.display_name, ss.area
         from public.staff_sections ss join public.staff t on t.id = ss.staff_id
         join public.sections s on s.id = ss.section_id
        where s.school_year = $1 and ss.ended_at is null order by t.display_name`,
      [schoolYear],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      stage: r.stage,
      grade: r.grade_label,
      tutorId: r.tutor_staff_id,
      tutorName: r.tutor,
      tutorTitle: r.tutor_title,
      students: r.students,
      teachers: teachers
        .filter((t) => t.section_id === r.id)
        .map((t) => ({ staffId: t.staff_id, name: t.display_name, area: t.area })),
    }));
  });
}

export async function listStaff(actor: StaffActor): Promise<StaffRow[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<{
        id: string;
        display_name: string;
        full_name: string;
        email: string;
        role: StaffRole;
        active: boolean;
      }>(
        `select s.id, s.display_name, p.full_name, p.email, s.role, s.active
           from public.staff s join public.staff_private p on p.staff_id = s.id
          order by s.active desc, s.display_name`,
      )
    ).map((r) => ({
      id: r.id,
      displayName: r.display_name,
      fullName: r.full_name,
      email: r.email,
      role: r.role,
      active: r.active,
    })),
  );
}

export async function listStudents(
  actor: StaffActor,
  filter: { sectionId?: string; q?: string; includeWithdrawn?: boolean },
): Promise<StudentRow[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<{
      id: string;
      first_name: string;
      last_name: string;
      external_ref: string | null;
      section_id: string;
      name: string;
      active: boolean;
      withdrawn_at: Date | null;
      family_pronoun: StudentRow["pronoun"];
    }>(
      `select st.id, st.first_name, st.last_name, st.external_ref, st.section_id, s.name, st.active, st.withdrawn_at, st.family_pronoun
         from public.students st join public.sections s on s.id = st.section_id
        where ($1::uuid is null or st.section_id = $1)
          and ($2::text is null or (st.first_name || ' ' || st.last_name || ' ' || coalesce(st.external_ref, '')) ilike '%' || $2 || '%')
          and ($3 or st.active)
        order by s.name, st.last_name, st.first_name
        limit 300`,
      [filter.sectionId ?? null, filter.q?.trim() || null, Boolean(filter.includeWithdrawn)],
    );
    const links = await tx.query<{
      student_id: string;
      full_name: string;
      relationship: string;
      verified_at: Date | null;
      revoked_at: Date | null;
    }>(
      `select gs.student_id, g.full_name, gs.relationship, gs.verified_at, gs.revoked_at
         from public.guardian_students gs join public.guardians g on g.id = gs.guardian_id
        where gs.student_id = any($1::uuid[]) order by gs.household, g.full_name`,
      [rows.map((r) => r.id)],
    );
    return rows.map((r) => ({
      id: r.id,
      firstName: r.first_name,
      lastName: r.last_name,
      ref: r.external_ref,
      sectionId: r.section_id,
      sectionName: r.name,
      active: r.active,
      withdrawnAt: r.withdrawn_at,
      pronoun: r.family_pronoun,
      guardians: links
        .filter((l) => l.student_id === r.id)
        .map((l) => ({
          name: l.full_name,
          relationship: l.relationship,
          status: l.revoked_at ? "retirado" : l.verified_at ? "verificado" : "pendiente",
        })),
    }));
  });
}

export const tutorSchema = z.object({
  sectionId: z.uuid(),
  staffId: z.uuid().nullable(),
  /** Family-facing title; null = neutral wording ("su tutoría"); absent keeps it. */
  tutorTitle: z.enum(["tutora", "tutor", "maestra", "maestro"]).nullable().optional(),
});
/** Validated here (zod): callers pass form values as they came. */
export async function setTutor(actor: StaffActor, input: unknown) {
  const v = tutorSchema.parse(input);
  await withActor(actor, (tx) =>
    tx.query(
      `update public.sections set tutor_staff_id = $2,
              tutor_title = case when $4 then $3 else tutor_title end
        where id = $1`,
      [v.sectionId, v.staffId, v.tutorTitle ?? null, v.tutorTitle !== undefined],
    ),
  );
}

export const pronounSchema = z.object({
  studentId: z.uuid(),
  /** How family-facing copy refers to the child; null = neutral wording. */
  pronoun: z.enum(["el", "ella"]).nullable(),
});
/** Validated here (zod): callers pass form values as they came. */
export async function setStudentPronoun(actor: StaffActor, input: unknown) {
  const v = pronounSchema.parse(input);
  await withActor(actor, async (tx) => {
    const rows = await tx.query(
      "update public.students set family_pronoun = $2 where id = $1 returning id",
      [v.studentId, v.pronoun],
    );
    if (rows.length === 0) throw new Error("not_found: student");
  });
}

export const assignmentSchema = z.object({
  sectionId: z.uuid(),
  staffId: z.uuid(),
  area: z.string().trim().max(60).optional(),
});
export async function addAssignment(actor: StaffActor, input: z.infer<typeof assignmentSchema>) {
  const v = assignmentSchema.parse(input);
  await withActor(actor, (tx) =>
    tx.query(
      `insert into public.staff_sections (staff_id, section_id, area) values ($1, $2, $3)
       on conflict (staff_id, section_id) do update set area = excluded.area, ended_at = null`,
      [v.staffId, v.sectionId, v.area || null],
    ),
  );
}

export async function endAssignment(
  actor: StaffActor,
  input: { sectionId: string; staffId: string },
  now: Date,
) {
  const v = assignmentSchema.pick({ sectionId: true, staffId: true }).parse(input);
  await withActor(actor, (tx) =>
    tx.query(
      "update public.staff_sections set ended_at = $3 where staff_id = $1 and section_id = $2 and ended_at is null",
      [v.staffId, v.sectionId, now],
    ),
  );
}

export const staffUpdateSchema = z.object({
  staffId: z.uuid(),
  role: z.enum(STAFF_ROLES),
  active: z.boolean(),
});
/** Role or active changes end the person's sessions on their next request (sessions.ts). */
export async function updateStaff(actor: StaffActor, input: z.infer<typeof staffUpdateSchema>) {
  const v = staffUpdateSchema.parse(input);
  if (v.staffId === actor.id && (!v.active || v.role !== "admin"))
    throw new Error("self_lockout: an admin cannot remove their own access");
  await withActor(actor, (tx) =>
    tx.query("update public.staff set role = $2, active = $3 where id = $1", [
      v.staffId,
      v.role,
      v.active,
    ]),
  );
}

export const withdrawSchema = z.object({ studentId: z.uuid() });

/**
 * Withdrawal (E1-10): the student is deactivated, every guardian link ends (with the reason
 * "retiro"), the student account is disabled and the retention clock starts (withdrawn_at,
 * D-10). Nothing is deleted. Guardians left without any verified child are signed out.
 */
export async function withdrawStudent(
  actor: StaffActor,
  input: z.infer<typeof withdrawSchema>,
  now: Date,
) {
  const v = withdrawSchema.parse(input);
  const orphaned = await withActor(actor, async (tx) => {
    const st = await tx.query(
      "update public.students set active = false, withdrawn_at = $2 where id = $1 and active returning id",
      [v.studentId, now],
    );
    if (!st.length) throw new Error("student_not_active: already withdrawn or not found");
    const guardians = await tx.query<{ guardian_id: string }>(
      `update public.guardian_students set revoked_at = $2, revoked_by = $3, decision_note = 'Retiro del estudiante'
        where student_id = $1 and revoked_at is null returning guardian_id`,
      [v.studentId, now, actor.id],
    );
    await tx.query(
      "update public.student_accounts set disabled_at = $2 where student_id = $1 and disabled_at is null",
      [v.studentId, now],
    );
    const left: string[] = [];
    for (const g of guardians) {
      const still = await tx.maybeOne(
        `select 1 from public.guardian_students where guardian_id = $1 and verified_at is not null
            and revoked_at is null limit 1`,
        [g.guardian_id],
      );
      if (!still) left.push(g.guardian_id);
    }
    return left;
  });
  for (const g of orphaned) await endGuardianSessions(g, now);
}
