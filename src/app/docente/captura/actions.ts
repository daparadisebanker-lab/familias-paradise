"use server";

import { revalidatePath } from "next/cache";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { markAbsent } from "@/lib/capture/absence";
import { CaptureError, captureErrorCopy } from "@/lib/capture/errors";
import { errorCode, log } from "@/lib/log";
import { requestClock } from "@/lib/request-clock";

export type AbsenceResult = { ok: true } | { ok: false; message: string };

/** "Ausente toda la semana" for the open week. Re-checks the actor; RLS decides the rest. */
export async function markStudentAbsent(studentId: string): Promise<AbsenceResult> {
  const actor = await requireStaff(AREA_ROLES.docente);
  try {
    await markAbsent(actor, { studentId }, (await requestClock()).now());
  } catch (error) {
    if (error instanceof CaptureError) return { ok: false, message: captureErrorCopy(error.code) };
    log.error("capture.absence.failed", error, { code: errorCode(error) });
    return { ok: false, message: "No se pudo marcar. Intente de nuevo en unos minutos." };
  }
  revalidatePath("/docente/captura");
  return { ok: true };
}
