"use server";

import { refresh } from "next/cache";

import { addEvidence, evidenceInput, resultInput, setResult } from "@/lib/academics/learning";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

export type LearningFormState =
  { status: "idle" } | { status: "saved"; message: string } | { status: "error"; error: string };

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" && v.trim() !== "" ? v : null;
};

function failure(event: string, error: unknown): LearningFormState {
  const code = errorCode(error);
  log.warn(event, { errorCode: code });
  if (code === "learning_subject_mismatch")
    return { status: "error", error: "Ese curso no corresponde al grado del estudiante." };
  if (code === "learning_statement_mismatch")
    return { status: "error", error: "Ese aprendizaje no corresponde al curso." };
  return { status: "error", error: "No pudimos guardar. Intente de nuevo." };
}

/**
 * «Registrar evidencia»: one sentence of what the student did, the day, the bimester and,
 * optionally, the «lo que ya puede hacer» it shows and a value of the scale. Validated with
 * zod here and in the write path; RLS limits it to students of the teacher's sections.
 */
export async function addEvidenceAction(
  _prev: LearningFormState,
  form: FormData,
): Promise<LearningFormState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const parsed = evidenceInput.safeParse({
    studentId: form.get("studentId"),
    subjectId: form.get("subjectId"),
    statementId: text(form, "statementId"),
    bimester: Number(form.get("bimester")),
    observedOn: form.get("observedOn"),
    what: form.get("what") ?? "",
    scaleValue: text(form, "scaleValue"),
  });
  if (!parsed.success)
    return { status: "error", error: parsed.error.issues[0]?.message ?? "Revise el formulario." };
  try {
    await addEvidence(actor, parsed.data, now);
  } catch (error) {
    return failure("learning.evidence_failed", error);
  }
  refresh();
  return { status: "saved", message: "Evidencia registrada. La familia ya la ve." };
}

/** «Resultado del bimestre»: one value of the scale per subject and bimester (it can be corrected). */
export async function setResultAction(
  _prev: LearningFormState,
  form: FormData,
): Promise<LearningFormState> {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const parsed = resultInput.safeParse({
    studentId: form.get("studentId"),
    subjectId: form.get("subjectId"),
    bimester: Number(form.get("bimester")),
    scaleValue: text(form, "scaleValue") ?? "",
    note: text(form, "note"),
  });
  if (!parsed.success)
    return { status: "error", error: parsed.error.issues[0]?.message ?? "Revise el formulario." };
  try {
    await setResult(actor, parsed.data, now);
  } catch (error) {
    return failure("learning.result_failed", error);
  }
  refresh();
  return { status: "saved", message: "Resultado guardado." };
}
