import { createHash, randomUUID } from "node:crypto";

import { withActor, type Tx } from "@/lib/db";
import type { StaffActor } from "../actor";

import { parseCsv, CsvError, type CsvTable } from "../csv";
import {
  readRosterFiles,
  ROSTER_FILES,
  type Issue,
  type RosterFile,
  type RosterPayload,
} from "./format";
import { planRoster, planSignature, type RosterPlan, type RosterSnapshot } from "./plan";

/**
 * Roster import (E1-03): dry run, then a transactional apply. Everything runs as the
 * signed-in admin under withActor, so RLS applies and the audit triggers record every
 * write. The dry run stores the normalised rows; the apply recomputes the plan inside its
 * own transaction and refuses if it no longer matches what the admin reviewed.
 */

export interface DryRunResult {
  importId: string;
  plan: Omit<RosterPlan, "ops">;
  changes: { entity: string; action: string; key: string; fields: string[] }[];
}

export class ImportError extends Error {
  constructor(
    readonly code: "import_not_found" | "import_stale" | "import_blocked" | "import_empty",
  ) {
    super(`${code}: roster import refused`);
    this.name = "ImportError";
  }
}

export async function loadSnapshot(tx: Tx, schoolYear: number): Promise<RosterSnapshot> {
  const staff = await tx.query<{
    id: string;
    email: string;
    full_name: string;
    display_name: string;
    role: RosterSnapshot["staff"][number]["role"];
    phone_e164: string | null;
    active: boolean;
  }>(
    `select s.id, p.email, p.full_name, s.display_name, s.role, p.phone_e164, s.active
       from public.staff s join public.staff_private p on p.staff_id = s.id`,
  );
  const sections = await tx.query<{
    id: string;
    name: string;
    stage: RosterSnapshot["sections"][number]["stage"];
    grade_label: string;
    tutor_staff_id: string | null;
    tutor_title: RosterSnapshot["sections"][number]["tutorTitle"];
  }>(
    "select id, name, stage, grade_label, tutor_staff_id, tutor_title from public.sections where school_year = $1",
    [schoolYear],
  );
  const assignments = await tx.query<{
    staff_id: string;
    section_id: string;
    area: string | null;
    ended_at: Date | null;
  }>(
    `select ss.staff_id, ss.section_id, ss.area, ss.ended_at from public.staff_sections ss
       join public.sections s on s.id = ss.section_id where s.school_year = $1`,
    [schoolYear],
  );
  const students = await tx.query<{
    id: string;
    external_ref: string | null;
    first_name: string;
    last_name: string;
    birth_date: string | null;
    section_id: string;
    active: boolean;
    family_pronoun: RosterSnapshot["students"][number]["pronoun"];
  }>(
    "select id, external_ref, first_name, last_name, birth_date, section_id, active, family_pronoun from public.students",
  );
  const guardians = await tx.query<{
    id: string;
    external_ref: string | null;
    full_name: string;
    preferred_name: string | null;
    phone_e164: string | null;
    email: string | null;
  }>(
    `select g.id, g.external_ref, g.full_name, g.preferred_name, c.phone_e164, c.email
       from public.guardians g left join public.guardian_contacts c on c.guardian_id = g.id`,
  );
  const links = await tx.query<{
    guardian_id: string;
    student_id: string;
    relationship: string;
    household: number;
    revoked_at: Date | null;
  }>(
    "select guardian_id, student_id, relationship, household, revoked_at from public.guardian_students",
  );
  return {
    staff: staff.map((s) => ({
      id: s.id,
      email: s.email.toLowerCase(),
      fullName: s.full_name,
      displayName: s.display_name,
      role: s.role,
      phone: s.phone_e164,
      active: s.active,
    })),
    sections: sections.map((s) => ({
      id: s.id,
      name: s.name,
      stage: s.stage,
      grade: s.grade_label,
      tutorId: s.tutor_staff_id,
      tutorTitle: s.tutor_title,
    })),
    assignments: assignments.map((a) => ({
      staffId: a.staff_id,
      sectionId: a.section_id,
      area: a.area,
      ended: a.ended_at !== null,
    })),
    students: students.map((s) => ({
      id: s.id,
      ref: s.external_ref,
      first: s.first_name,
      last: s.last_name,
      birth: s.birth_date,
      sectionId: s.section_id,
      active: s.active,
      pronoun: s.family_pronoun,
    })),
    guardians: guardians.map((g) => ({
      id: g.id,
      ref: g.external_ref,
      fullName: g.full_name,
      preferredName: g.preferred_name,
      phone: g.phone_e164,
      email: g.email,
    })),
    links: links.map((l) => ({
      guardianId: l.guardian_id,
      studentId: l.student_id,
      relationship: l.relationship,
      household: l.household,
      revoked: l.revoked_at !== null,
    })),
  };
}

/** Parse the uploaded texts; CSV syntax errors become issues on line 1 (or their line). */
export function parseRosterUploads(
  files: Partial<Record<RosterFile, string>>,
  schoolYear: number,
): { payload: RosterPayload; issues: Issue[] } {
  const tables: Partial<Record<RosterFile, CsvTable>> = {};
  const csvIssues: Issue[] = [];
  for (const f of ROSTER_FILES) {
    const text = files[f];
    if (!text) continue;
    try {
      tables[f] = parseCsv(text);
    } catch (error) {
      if (!(error instanceof CsvError)) throw error;
      csvIssues.push({ file: f, line: error.line ?? 1, code: "campo_requerido", level: "error" });
    }
  }
  const read = readRosterFiles(tables, schoolYear);
  return { payload: read.payload, issues: [...csvIssues, ...read.issues] };
}

const summarise = (plan: RosterPlan) =>
  plan.ops
    .filter((o) => o.action !== "sin_cambios")
    .map((o) => ({ entity: o.entity, action: o.action, key: o.key, fields: o.fields }));

function hashPayload(payload: RosterPayload): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

/** Dry run: nothing in the roster is written; the plan and its report are stored. */
export async function dryRunImport(
  actor: StaffActor,
  files: Partial<Record<RosterFile, string>>,
  schoolYear: number,
  now: Date,
): Promise<DryRunResult> {
  const { payload, issues } = parseRosterUploads(files, schoolYear);
  const total =
    payload.sections.length +
    payload.staff.length +
    payload.students.length +
    payload.guardians.length +
    payload.links.length +
    payload.assignments.length;
  if (total === 0 && issues.length === 0) throw new ImportError("import_empty");
  return withActor(actor, async (tx) => {
    const plan = planRoster(payload, await loadSnapshot(tx, schoolYear), randomUUID);
    const allIssues = [...issues, ...plan.issues];
    const report = {
      counts: plan.counts,
      issues: allIssues,
      signature: createHash("sha256").update(planSignature(plan)).digest("hex"),
      changes: summarise(plan).length,
    };
    const row = await tx.one<{ id: string }>(
      `insert into public.roster_imports (created_by, created_at, school_year, payload_hash, payload, report)
       values ($1, $2, $3, $4, $5::jsonb, $6::jsonb) returning id`,
      [
        actor.id,
        now,
        schoolYear,
        hashPayload(payload),
        JSON.stringify(payload),
        JSON.stringify(report),
      ],
    );
    return {
      importId: row.id,
      plan: { issues: allIssues, counts: plan.counts, ok: allIssues.length === 0 },
      changes: summarise(plan),
    };
  });
}

/** Re-read a stored dry run (for the report page). */
export async function getImport(actor: StaffActor, importId: string) {
  return withActor(actor, async (tx) => {
    const row = await tx.maybeOne<{
      id: string;
      status: string;
      school_year: number;
      created_at: Date;
      applied_at: Date | null;
      payload: RosterPayload | null;
      report: { counts: RosterPlan["counts"]; issues: Issue[]; signature: string; changes: number };
    }>(
      "select id, status, school_year, created_at, applied_at, payload, report from public.roster_imports where id = $1",
      [importId],
    );
    if (!row) return null;
    let changes: DryRunResult["changes"] = [];
    if (row.payload && row.status === "simulado") {
      const plan = planRoster(row.payload, await loadSnapshot(tx, row.school_year), randomUUID);
      changes = summarise(plan);
    }
    return { ...row, changes };
  });
}

/**
 * Apply a reviewed dry run in one transaction. Idempotent: re-importing the same files
 * yields only "sin cambios" and writes nothing to the roster.
 */
export async function applyImport(
  actor: StaffActor,
  importId: string,
  now: Date,
): Promise<RosterPlan["counts"]> {
  return withActor(actor, async (tx) => {
    const row = await tx.maybeOne<{
      status: string;
      school_year: number;
      payload: RosterPayload | null;
      report: { signature: string; issues: Issue[] };
    }>(
      "select status, school_year, payload, report from public.roster_imports where id = $1 for update",
      [importId],
    );
    if (!row || row.status !== "simulado" || !row.payload)
      throw new ImportError("import_not_found");
    if (row.report.issues.length) throw new ImportError("import_blocked");
    const plan = planRoster(row.payload, await loadSnapshot(tx, row.school_year), randomUUID);
    const signature = createHash("sha256").update(planSignature(plan)).digest("hex");
    if (!plan.ok || signature !== row.report.signature) throw new ImportError("import_stale");

    for (const op of plan.ops) {
      if (op.action === "sin_cambios") continue;
      await execute(tx, op, row.school_year);
    }
    await tx.query(
      "update public.roster_imports set status = 'aplicado', applied_at = $2, payload = null where id = $1",
      [importId, now],
    );
    return plan.counts;
  });
}

/** Discard a dry run: its stored rows are cleared. */
export async function discardImport(actor: StaffActor, importId: string): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query(
      "update public.roster_imports set status = 'descartado', payload = null where id = $1 and status = 'simulado'",
      [importId],
    ),
  );
}

async function execute(tx: Tx, op: RosterPlan["ops"][number], schoolYear: number): Promise<void> {
  switch (op.entity) {
    case "personal": {
      const d = op.data;
      if (op.action === "crear") {
        await tx.query(
          "insert into public.staff (id, display_name, role, active) values ($1, $2, $3, $4)",
          [op.id, d.displayName, d.role, d.active],
        );
        await tx.query(
          "insert into public.staff_private (staff_id, full_name, email, phone_e164) values ($1, $2, $3, $4)",
          [op.id, d.fullName, d.email, d.phone],
        );
      } else {
        await tx.query(
          "update public.staff set display_name = $2, role = $3, active = $4 where id = $1",
          [op.id, d.displayName, d.role, d.active],
        );
        await tx.query(
          "update public.staff_private set full_name = $2, phone_e164 = $3 where staff_id = $1",
          [op.id, d.fullName, d.phone],
        );
      }
      return;
    }
    case "seccion": {
      const d = op.data;
      if (op.action === "crear")
        await tx.query(
          "insert into public.sections (id, school_year, stage, name, grade_label, tutor_staff_id, tutor_title) values ($1, $2, $3, $4, $5, $6, $7)",
          [op.id, schoolYear, d.stage, d.name, d.grade, d.tutorId, d.tutorTitle],
        );
      else
        await tx.query(
          "update public.sections set stage = $2, grade_label = $3, tutor_staff_id = $4, tutor_title = coalesce($5, tutor_title) where id = $1",
          [op.id, d.stage, d.grade, d.tutorId, d.tutorTitle],
        );
      return;
    }
    case "asignacion": {
      if (op.action === "crear")
        await tx.query(
          "insert into public.staff_sections (staff_id, section_id, area) values ($1, $2, $3)",
          [op.staffId, op.sectionId, op.area],
        );
      else
        await tx.query(
          "update public.staff_sections set area = $3, ended_at = null where staff_id = $1 and section_id = $2",
          [op.staffId, op.sectionId, op.area],
        );
      return;
    }
    case "estudiante": {
      const d = op.data;
      if (op.action === "crear")
        await tx.query(
          "insert into public.students (id, external_ref, first_name, last_name, birth_date, section_id, family_pronoun) values ($1, $2, $3, $4, $5, $6, $7)",
          [op.id, d.ref, d.first, d.last, d.birth, d.sectionId, d.pronoun],
        );
      else
        await tx.query(
          "update public.students set first_name = $2, last_name = $3, birth_date = $4, section_id = $5, family_pronoun = coalesce($6, family_pronoun) where id = $1",
          [op.id, d.first, d.last, d.birth, d.sectionId, d.pronoun],
        );
      return;
    }
    case "apoderado": {
      const d = op.data;
      if (op.action === "crear") {
        await tx.query(
          "insert into public.guardians (id, external_ref, full_name, preferred_name) values ($1, $2, $3, $4)",
          [op.id, d.ref, d.fullName, d.preferredName],
        );
        await tx.query(
          "insert into public.guardian_contacts (guardian_id, phone_e164, email) values ($1, $2, $3)",
          [op.id, d.phone, d.email],
        );
      } else {
        await tx.query(
          "update public.guardians set full_name = $2, preferred_name = $3 where id = $1",
          [op.id, d.fullName, d.preferredName],
        );
        // A phone removed by the import also ends the WhatsApp opt-in (the check requires it).
        await tx.query(
          `insert into public.guardian_contacts (guardian_id, phone_e164, email) values ($1, $2, $3)
           on conflict (guardian_id) do update set phone_e164 = excluded.phone_e164, email = excluded.email,
             whatsapp_opt_in_at = case when excluded.phone_e164 is distinct from public.guardian_contacts.phone_e164
                                       then null else public.guardian_contacts.whatsapp_opt_in_at end`,
          [op.id, d.phone, d.email],
        );
      }
      return;
    }
    case "vinculo": {
      if (op.action === "crear")
        await tx.query(
          "insert into public.guardian_students (guardian_id, student_id, relationship, household) values ($1, $2, $3, $4)",
          [op.guardianId, op.studentId, op.relationship, op.household],
        );
      else
        await tx.query(
          "update public.guardian_students set relationship = $3, household = $4 where guardian_id = $1 and student_id = $2",
          [op.guardianId, op.studentId, op.relationship, op.household],
        );
      return;
    }
  }
}

/** Recent imports for the console (no payloads). */
export async function listImports(actor: StaffActor) {
  return withActor(actor, (tx) =>
    tx.query<{
      id: string;
      status: string;
      school_year: number;
      created_at: Date;
      applied_at: Date | null;
      changes: number | null;
      issues: number;
    }>(
      `select id, status, school_year, created_at, applied_at, (report ->> 'changes')::int as changes,
              coalesce(jsonb_array_length(report -> 'issues'), 0) as issues
         from public.roster_imports order by created_at desc limit 20`,
    ),
  );
}
