import type { StaffRole } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";

import type { Issue, Pronoun, RosterPayload, TutorTitle } from "./format";

/**
 * The dry run (E1-03): compare the uploaded roster with what is on file and say exactly
 * what would be created, updated or left alone, and what clashes. Pure: the caller loads
 * the snapshot under the admin's withActor and executes the plan in one transaction.
 */

export interface RosterSnapshot {
  staff: {
    id: string;
    email: string;
    fullName: string;
    displayName: string;
    role: StaffRole;
    phone: string | null;
    active: boolean;
  }[];
  /** Sections of the import's school year. */
  sections: {
    id: string;
    name: string;
    stage: Stage;
    grade: string;
    tutorId: string | null;
    tutorTitle: TutorTitle | null;
  }[];
  assignments: { staffId: string; sectionId: string; area: string | null; ended: boolean }[];
  students: {
    id: string;
    ref: string | null;
    first: string;
    last: string;
    birth: string | null;
    sectionId: string;
    active: boolean;
    pronoun: Pronoun | null;
  }[];
  guardians: {
    id: string;
    ref: string | null;
    fullName: string;
    preferredName: string | null;
    phone: string | null;
    email: string | null;
  }[];
  links: {
    guardianId: string;
    studentId: string;
    relationship: string;
    household: number;
    revoked: boolean;
  }[];
}

export type Entity = "seccion" | "personal" | "asignacion" | "estudiante" | "apoderado" | "vinculo";
export type Action = "crear" | "actualizar" | "sin_cambios";

export type Op =
  | {
      entity: "personal";
      action: Action;
      key: string;
      fields: string[];
      id: string;
      data: RosterPayload["staff"][number];
    }
  | {
      entity: "seccion";
      action: Action;
      key: string;
      fields: string[];
      id: string;
      data: {
        name: string;
        stage: Stage;
        grade: string;
        tutorId: string | null;
        /** null keeps what is on file (an empty CSV cell never erases it). */
        tutorTitle: TutorTitle | null;
      };
    }
  | {
      entity: "asignacion";
      action: Action;
      key: string;
      fields: string[];
      staffId: string;
      sectionId: string;
      area: string | null;
    }
  | {
      entity: "estudiante";
      action: Action;
      key: string;
      fields: string[];
      id: string;
      data: {
        ref: string;
        first: string;
        last: string;
        birth: string | null;
        sectionId: string;
        /** null keeps what is on file (an empty CSV cell never erases it). */
        pronoun: Pronoun | null;
      };
    }
  | {
      entity: "apoderado";
      action: Action;
      key: string;
      fields: string[];
      id: string;
      data: RosterPayload["guardians"][number];
    }
  | {
      entity: "vinculo";
      action: Action;
      key: string;
      fields: string[];
      guardianId: string;
      studentId: string;
      relationship: string;
      household: number;
    };

export interface RosterPlan {
  ops: Op[];
  issues: Issue[];
  counts: Record<Entity, Record<Action, number>>;
  /** True when nothing blocks the apply. */
  ok: boolean;
}

const lower = (s: string | null | undefined) => (s ?? "").toLowerCase();

function diff(pairs: Record<string, [unknown, unknown]>): string[] {
  return Object.entries(pairs)
    .filter(([, [a, b]]) => (a ?? null) !== (b ?? null))
    .map(([k]) => k);
}

export function planRoster(
  payload: RosterPayload,
  snap: RosterSnapshot,
  newId: () => string,
): RosterPlan {
  const ops: Op[] = [];
  const issues: Issue[] = [];
  const push = (op: Op) => ops.push(op);

  // ── Staff (by e-mail) ──
  const staffByEmail = new Map(snap.staff.map((s) => [lower(s.email), s]));
  const staffIds = new Map<string, string>(); // email → id, existing and new
  for (const s of snap.staff) staffIds.set(lower(s.email), s.id);
  for (const s of payload.staff) {
    const cur = staffByEmail.get(s.email);
    if (cur) {
      const fields = diff({
        nombre_completo: [cur.fullName, s.fullName],
        nombre_visible: [cur.displayName, s.displayName],
        rol: [cur.role, s.role],
        telefono: [cur.phone, s.phone],
        activo: [cur.active, s.active],
      });
      push({
        entity: "personal",
        action: fields.length ? "actualizar" : "sin_cambios",
        key: s.email,
        fields,
        id: cur.id,
        data: s,
      });
    } else {
      const id = newId();
      staffIds.set(s.email, id);
      push({ entity: "personal", action: "crear", key: s.email, fields: [], id, data: s });
    }
  }

  // ── Sections (by name within the year) ──
  const sectionByName = new Map(snap.sections.map((s) => [lower(s.name), s]));
  const sectionIds = new Map<string, string>();
  for (const s of snap.sections) sectionIds.set(lower(s.name), s.id);
  for (const s of payload.sections) {
    let tutorId: string | null = null;
    if (s.tutorEmail) {
      const t = staffIds.get(s.tutorEmail);
      if (!t) {
        issues.push({
          file: "secciones",
          line: s.line,
          field: "tutor_correo",
          code: "personal_desconocido",
          level: "conflict",
        });
        continue;
      }
      tutorId = t;
    }
    const cur = sectionByName.get(lower(s.name));
    const data = {
      name: s.name,
      stage: s.stage,
      grade: s.grade,
      tutorId,
      tutorTitle: s.tutorTitle,
    };
    if (cur) {
      // An empty tutor column keeps the tutor on file; the same for the title.
      const nextTutor = s.tutorEmail ? tutorId : cur.tutorId;
      const fields = diff({
        etapa: [cur.stage, s.stage],
        grado: [cur.grade, s.grade],
        tutor: [cur.tutorId, nextTutor],
        tutor_titulo: [cur.tutorTitle, s.tutorTitle ?? cur.tutorTitle],
      });
      push({
        entity: "seccion",
        action: fields.length ? "actualizar" : "sin_cambios",
        key: s.name,
        fields,
        id: cur.id,
        data: { ...data, tutorId: nextTutor },
      });
    } else {
      const id = newId();
      sectionIds.set(lower(s.name), id);
      push({ entity: "seccion", action: "crear", key: s.name, fields: [], id, data });
    }
  }

  // ── Assignments (by e-mail and section) ──
  for (const a of payload.assignments) {
    const staffId = staffIds.get(a.email);
    const sectionId = sectionIds.get(lower(a.section));
    if (!staffId)
      issues.push({
        file: "asignaciones",
        line: a.line,
        field: "correo",
        code: "personal_desconocido",
        level: "conflict",
      });
    if (!sectionId)
      issues.push({
        file: "asignaciones",
        line: a.line,
        field: "seccion",
        code: "seccion_desconocida",
        level: "conflict",
      });
    if (!staffId || !sectionId) continue;
    const cur = snap.assignments.find((x) => x.staffId === staffId && x.sectionId === sectionId);
    const key = `${a.email} · ${a.section}`;
    if (!cur)
      push({
        entity: "asignacion",
        action: "crear",
        key,
        fields: [],
        staffId,
        sectionId,
        area: a.area,
      });
    else {
      const fields = diff({ area: [cur.area, a.area], vigente: [!cur.ended, true] });
      push({
        entity: "asignacion",
        action: fields.length ? "actualizar" : "sin_cambios",
        key,
        fields,
        staffId,
        sectionId,
        area: a.area,
      });
    }
  }

  // ── Students (by code) ──
  const studentByRef = new Map(snap.students.filter((s) => s.ref).map((s) => [lower(s.ref), s]));
  const studentIds = new Map<string, string>();
  for (const s of snap.students) if (s.ref) studentIds.set(lower(s.ref), s.id);
  for (const s of payload.students) {
    const sectionId = sectionIds.get(lower(s.section));
    if (!sectionId) {
      issues.push({
        file: "estudiantes",
        line: s.line,
        field: "seccion",
        code: "seccion_desconocida",
        level: "conflict",
      });
      continue;
    }
    const cur = studentByRef.get(lower(s.ref));
    const data = {
      ref: s.ref,
      first: s.first,
      last: s.last,
      birth: s.birth,
      sectionId,
      pronoun: s.pronoun,
    };
    if (cur) {
      const fields = diff({
        nombres: [cur.first, s.first],
        apellidos: [cur.last, s.last],
        fecha_nacimiento: [cur.birth, s.birth],
        seccion: [cur.sectionId, sectionId],
        pronombre: [cur.pronoun, s.pronoun ?? cur.pronoun],
      });
      push({
        entity: "estudiante",
        action: fields.length ? "actualizar" : "sin_cambios",
        key: s.ref,
        fields,
        id: cur.id,
        data,
      });
      continue;
    }
    const twin = snap.students.find(
      (x) =>
        !x.ref &&
        lower(x.first) === lower(s.first) &&
        lower(x.last) === lower(s.last) &&
        (x.birth ?? null) === (s.birth ?? null),
    );
    if (twin) {
      issues.push({
        file: "estudiantes",
        line: s.line,
        field: "codigo",
        code: "posible_duplicado",
        level: "conflict",
      });
      continue;
    }
    const id = newId();
    studentIds.set(lower(s.ref), id);
    push({ entity: "estudiante", action: "crear", key: s.ref, fields: [], id, data });
  }

  // ── Guardians (by code; phone and e-mail must stay unique) ──
  const guardianByRef = new Map(snap.guardians.filter((g) => g.ref).map((g) => [lower(g.ref), g]));
  const guardianIds = new Map<string, string>();
  for (const g of snap.guardians) if (g.ref) guardianIds.set(lower(g.ref), g.id);
  const contactOwner = new Map<string, string>(); // phone/email → guardian id
  for (const g of snap.guardians) {
    if (g.phone) contactOwner.set(g.phone, g.id);
    if (g.email) contactOwner.set(lower(g.email), g.id);
  }
  for (const g of payload.guardians) {
    const cur = guardianByRef.get(lower(g.ref));
    const id = cur?.id ?? newId();
    const clash = [g.phone, g.email && lower(g.email)].some((c) => {
      if (!c) return false;
      const owner = contactOwner.get(c);
      return owner !== undefined && owner !== id;
    });
    if (clash) {
      issues.push({
        file: "apoderados",
        line: g.line,
        field: "telefono",
        code: "contacto_en_uso",
        level: "conflict",
      });
      continue;
    }
    if (g.phone) contactOwner.set(g.phone, id);
    if (g.email) contactOwner.set(lower(g.email), id);
    guardianIds.set(lower(g.ref), id);
    if (cur) {
      const fields = diff({
        nombre_completo: [cur.fullName, g.fullName],
        nombre_preferido: [cur.preferredName, g.preferredName],
        telefono: [cur.phone, g.phone],
        correo: [cur.email, g.email],
      });
      push({
        entity: "apoderado",
        action: fields.length ? "actualizar" : "sin_cambios",
        key: g.ref,
        fields,
        id,
        data: g,
      });
    } else {
      push({ entity: "apoderado", action: "crear", key: g.ref, fields: [], id, data: g });
    }
  }

  // ── Links (new links wait for the office's verification, E1-06) ──
  for (const l of payload.links) {
    const guardianId = guardianIds.get(lower(l.guardianRef));
    const studentId = studentIds.get(lower(l.studentRef));
    if (!guardianId)
      issues.push({
        file: "vinculos",
        line: l.line,
        field: "codigo_apoderado",
        code: "apoderado_desconocido",
        level: "conflict",
      });
    if (!studentId)
      issues.push({
        file: "vinculos",
        line: l.line,
        field: "codigo_estudiante",
        code: "estudiante_desconocido",
        level: "conflict",
      });
    if (!guardianId || !studentId) continue;
    const cur = snap.links.find((x) => x.guardianId === guardianId && x.studentId === studentId);
    const key = `${l.guardianRef} → ${l.studentRef}`;
    if (cur?.revoked) {
      issues.push({ file: "vinculos", line: l.line, code: "vinculo_revocado", level: "conflict" });
      continue;
    }
    if (!cur)
      push({
        entity: "vinculo",
        action: "crear",
        key,
        fields: [],
        guardianId,
        studentId,
        relationship: l.relationship,
        household: l.household,
      });
    else {
      const fields = diff({
        relacion: [cur.relationship, l.relationship],
        hogar: [cur.household, l.household],
      });
      push({
        entity: "vinculo",
        action: fields.length ? "actualizar" : "sin_cambios",
        key,
        fields,
        guardianId,
        studentId,
        relationship: l.relationship,
        household: l.household,
      });
    }
  }

  const entities: Entity[] = [
    "seccion",
    "personal",
    "asignacion",
    "estudiante",
    "apoderado",
    "vinculo",
  ];
  const counts = Object.fromEntries(
    entities.map((e) => [e, { crear: 0, actualizar: 0, sin_cambios: 0 }]),
  ) as RosterPlan["counts"];
  for (const op of ops) counts[op.entity][op.action] += 1;
  return { ops, issues, counts, ok: issues.length === 0 };
}

/** A stable signature of what the plan would do, ignoring generated ids. */
export function planSignature(plan: RosterPlan): string {
  return plan.ops
    .filter((o) => o.action !== "sin_cambios")
    .map((o) => `${o.entity}|${o.action}|${o.key}|${o.fields.join(",")}`)
    .sort()
    .join("\n");
}
