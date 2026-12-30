"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { CalendarError, createSchoolYear, updateWeek } from "@/lib/admin/calendar";
import { CSV_MAX_BYTES } from "@/lib/admin/csv";
import { LinkError, revokeLink, verifyLink } from "@/lib/admin/links";
import {
  addAssignment,
  endAssignment,
  setStudentPronoun,
  setTutor,
  updateStaff,
  withdrawStudent,
} from "@/lib/admin/people";
import { resolveRequest } from "@/lib/admin/requests";
import { updateRetention } from "@/lib/admin/retention";
import { ROSTER_FILES, type RosterFile } from "@/lib/admin/roster/format";
import { applyImport, discardImport, dryRunImport, ImportError } from "@/lib/admin/roster/import";
import { publishTextVersion, TextError } from "@/lib/admin/texts";
import { honestErrorCode } from "@/lib/honest/errors";
import { reviewRestriction } from "@/lib/honest/staff";
import { log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

/**
 * Every admin write: re-check the role here (the layout guard is not enough for a server
 * action), run it under the admin's own identity so RLS and the audit trigger see who did
 * it, then come back to the page with a short message code. Error codes are known codes,
 * never raw messages.
 */
async function run(back: string, ok: string, fn: (now: Date) => Promise<unknown>): Promise<never> {
  const now = (await requestClock()).now();
  let to = withParam(back, "ok", ok);
  try {
    await fn(now);
  } catch (error) {
    to = withParam(back, "error", codeOf(error));
  }
  redirect(to);
}

function codeOf(error: unknown): string {
  if (
    error instanceof LinkError ||
    error instanceof CalendarError ||
    error instanceof TextError ||
    error instanceof ImportError
  )
    return error.code;
  if (error instanceof z.ZodError) return "datos";
  const own = honestErrorCode(error);
  if (own === "honest_restriction_not_pending" || own === "honest_reason_required") return own;
  if (error instanceof Error && error.message.startsWith("self_lockout")) return "self_lockout";
  log.error("admin.action.failed", error);
  return "guardar";
}

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const withParam = (back: string, key: string, value: string) => {
  const [path, hash] = back.split("#");
  return `${path}${path!.includes("?") ? "&" : "?"}${key}=${value}${hash ? `#${hash}` : ""}`;
};
const backTo = (form: FormData, fallback: string) => {
  const v = str(form, "volver");
  return v.startsWith("/admin") && !v.startsWith("//") ? v : fallback;
};

// Links (E1-06)
export async function verifyLinkAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run(backTo(form, "/admin/vinculos"), "verificado", (now) =>
    verifyLink(
      actor,
      { guardianId: str(form, "apoderado"), studentId: str(form, "estudiante") },
      now,
    ),
  );
}

export async function revokeLinkAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run(backTo(form, "/admin/vinculos"), "rechazado", (now) =>
    revokeLink(
      actor,
      {
        guardianId: str(form, "apoderado"),
        studentId: str(form, "estudiante"),
        reason: str(form, "motivo"),
      },
      now,
    ),
  );
}

// Sections and staff (E1-09)
export async function setTutorAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run("/admin/secciones", "tutor", () =>
    setTutor(actor, {
      sectionId: str(form, "seccion"),
      staffId: str(form, "tutor") || null,
      tutorTitle: str(form, "titulo") || null,
    }),
  );
}

export async function addAssignmentAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run("/admin/secciones", "asignacion", () =>
    addAssignment(actor, {
      sectionId: str(form, "seccion"),
      staffId: str(form, "personal"),
      area: str(form, "area") || undefined,
    }),
  );
}

export async function endAssignmentAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run("/admin/secciones", "asignacion_fin", (now) =>
    endAssignment(actor, { sectionId: str(form, "seccion"), staffId: str(form, "personal") }, now),
  );
}

export async function updateStaffAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run("/admin/secciones#personal", "personal", () =>
    updateStaff(actor, {
      staffId: str(form, "personal"),
      role: str(form, "rol") as never,
      active: form.get("activo") === "si",
    }),
  );
}

// Students (E1-10)
export async function withdrawStudentAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  if (form.get("confirmo") !== "si")
    redirect(withParam(backTo(form, "/admin/nomina"), "error", "datos"));
  return run(backTo(form, "/admin/nomina"), "retiro", (now) =>
    withdrawStudent(actor, { studentId: str(form, "estudiante") }, now),
  );
}

// Calendar (E1-09)
export async function updateWeekAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run(backTo(form, "/admin/calendario"), "semana", () =>
    updateWeek(actor, {
      weekId: str(form, "semana"),
      captureClosesAt: str(form, "cierre"),
      sendAt: str(form, "envio"),
      isHoliday: form.get("feriado") === "si",
      holidayLabel: str(form, "motivo") || undefined,
    }),
  );
}

export async function createSchoolYearAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run("/admin/anio", "anio", (now) =>
    createSchoolYear(
      actor,
      {
        schoolYear: str(form, "anio"),
        firstMonday: str(form, "lunes"),
        weeks: str(form, "semanas"),
        captureCloses: str(form, "cierre") || undefined,
        send: str(form, "envio") || undefined,
        endPreviousAssignments: form.get("terminar") === "si",
      },
      now,
    ),
  );
}

// Consent texts (E1-07)
export async function publishTextAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run("/admin/textos", "texto", () =>
    publishTextVersion(actor, {
      kind: str(form, "tipo") as never,
      version: str(form, "version"),
      title: str(form, "titulo"),
      summary: str(form, "resumen") || undefined,
      body: String(form.get("cuerpo") ?? ""),
      effectiveFrom: str(form, "vigencia"),
      legalApproved: form.get("legal") === "si",
    }),
  );
}

// Requests (E1-08)
export async function resolveRequestAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run("/admin/solicitudes", "solicitud", (now) =>
    resolveRequest(
      actor,
      {
        requestId: str(form, "solicitud"),
        status: str(form, "estado") as never,
        note: str(form, "nota") || undefined,
      },
      now,
    ),
  );
}

// Retention (E1-10)
export async function updateRetentionAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run("/admin/anio#conservacion", "retencion", (now) =>
    updateRetention(
      actor,
      {
        captureAudioDays: str(form, "dias"),
        mode: str(form, "modo") as never,
        legalConfirmed: form.get("legal") === "si",
      },
      now,
    ),
  );
}

// Roster import (E1-03)
export async function dryRunImportAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const year = Number(str(form, "anio"));
  const files: Partial<Record<RosterFile, string>> = {};
  for (const f of ROSTER_FILES) {
    const file = form.get(f);
    if (!(file instanceof File) || file.size === 0) continue;
    if (file.size > CSV_MAX_BYTES) redirect("/admin/importar?error=csv");
    files[f] = await file.text();
  }
  let id = "";
  try {
    const now = (await requestClock()).now();
    id = (await dryRunImport(actor, files, year, now)).importId;
  } catch (error) {
    redirect(`/admin/importar?error=${codeOf(error)}`);
  }
  redirect(`/admin/importar/${id}`);
}

export async function applyImportAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const id = z.uuid().catch("").parse(str(form, "importacion"));
  return run(`/admin/importar/${id}`, "importado", (now) => applyImport(actor, id, now));
}

export async function discardImportAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const id = z.uuid().catch("").parse(str(form, "importacion"));
  return run("/admin/importar", "descartado", () => discardImport(actor, id));
}

/** How family-facing copy refers to the child (students.family_pronoun). */
export async function setPronounAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  return run(backTo(form, "/admin/nomina"), "pronombre", () =>
    setStudentPronoun(actor, {
      studentId: str(form, "estudiante"),
      pronoun: str(form, "pronombre") || null,
    }),
  );
}

// Food restrictions (Honest, docs/HONEST.md)
export async function reviewRestrictionAction(form: FormData) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const confirm = str(form, "decision") === "confirmar";
  return run("/admin/restricciones", confirm ? "restriccion_si" : "restriccion_no", (now) =>
    reviewRestriction(actor, { id: str(form, "id"), confirm, note: str(form, "motivo") }, now),
  );
}
