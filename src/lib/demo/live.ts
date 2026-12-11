import "server-only";

import { asSystem, withActor, type Actor } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { formatSection } from "@/lib/format";
import { allGuardians, SEED } from "@/seed";
import { DEMO_NOW, SECTIONS, STAFF } from "@/seed/data";

import { rememberSharedClock, type SharedClockValue } from "./clock";
import { signViewLink } from "./link";
import type { LiveView } from "./views";

/**
 * The live demo (v2 §6): who it is about, where it stands, and the three moves that change
 * it (reset, choose a student, «Adelantar al viernes 4:00 p. m.»). Server only, demo mode
 * only: every caller is under /dev or behind `isDemo()`, and the database functions refuse
 * on a database without the fictional seed (0041).
 */

/** The students a presenter can choose: one per stage, and the three Ascend scenarios. */
const LIVE_STUDENT_KEYS = ["thiago", "valentina", "mateo", "4a_noelia", "5b_naomi"] as const;
const ASCEND_LINE: Record<string, string> = {
  mateo: "Ascend · todavía no decide",
  "4a_noelia": "Ascend · estudiar en el Perú",
  "5b_naomi": "Ascend · estudiar fuera del Perú",
};

export interface LiveStudent {
  key: string;
  id: string;
  firstName: string;
  sectionId: string;
  sectionName: string;
  stage: Stage;
  stageLabel: string;
  note: string | null;
  tutor: { id: string; name: string };
  guardian: { id: string; name: string };
}

let roster: LiveStudent[] | null = null;

/** From the fictional seed (ids are stable: SEED). */
export function liveStudents(): LiveStudent[] {
  if (roster) return roster;
  const guardians = allGuardians();
  roster = LIVE_STUDENT_KEYS.map((key) => {
    const section = SECTIONS.find((s) => s.students.some((st) => st.key === key))!;
    const st = section.students.find((s) => s.key === key)!;
    const guardian = guardians.find((g) =>
      g.children.some((c) => c.student === key && c.verified),
    )!;
    const tutor = STAFF.find((s) => s.key === section.tutor)!;
    return {
      key,
      id: SEED.students[key]!,
      firstName: st.first,
      sectionId: SEED.sections[section.key]!,
      sectionName: formatSection(section.name),
      stage: section.stage,
      stageLabel: STAGE_LABEL[section.stage],
      note: ASCEND_LINE[key] ?? null,
      tutor: { id: SEED.staff[tutor.key]!, name: tutor.displayName },
      guardian: { id: SEED.guardians[guardian.key]!, name: guardian.fullName },
    };
  });
  return roster;
}

export function liveStudent(id: string | null | undefined): LiveStudent | null {
  return liveStudents().find((s) => s.id === id) ?? null;
}

/** The start of the script: the seed's "now" (Thursday of week 13, 10:00 a. m. Lima). */
export const LIVE_START = DEMO_NOW;

export interface LiveState {
  studentId: string;
  sectionId: string;
  weekId: string | null;
  windowStatus: string | null;
  asistencia: boolean;
  aprendizaje: boolean;
  evento: boolean;
  respuesta: boolean;
}

function parseState(s: Record<string, unknown> | null | undefined): LiveState | null {
  if (!s || typeof s.student_id !== "string") return null;
  return {
    studentId: s.student_id,
    sectionId: String(s.section_id ?? ""),
    weekId: typeof s.week_id === "string" ? s.week_id : null,
    windowStatus: typeof s.window_status === "string" ? s.window_status : null,
    asistencia: s.asistencia === true,
    aprendizaje: s.aprendizaje === true,
    evento: s.evento === true,
    respuesta: s.respuesta === true,
  };
}

/** Where the script stands, read as the person asking (booleans and a status only). */
export async function readLiveState(actor: Actor): Promise<LiveState | null> {
  if (actor.kind === "anonymous") return null;
  const row = await withActor(actor, (tx) =>
    tx.maybeOne<{ s: Record<string, unknown> | null }>("select app.demo_live_state() as s"),
  );
  return parseState(row?.s);
}

/** The same, for the /dev/en-vivo pages, where the presenter need not be signed in. */
export async function readLiveStateForDev(): Promise<LiveState | null> {
  const row = await asSystem("demo.live.overview", (tx) =>
    tx.maybeOne<{ s: Record<string, unknown> | null }>("select app.demo_live_state() as s"),
  );
  return parseState(row?.s);
}

export const SCRIPT_STEPS = 5;

export interface LiveStep {
  /** 1–5, or 6 when the script is complete. */
  n: number;
  title: string;
  /** One line: what to do next. */
  prompt: string;
  /** Where each view goes for this step. */
  docente: string;
  familia: string;
}

const DELIVERED = new Set(["entregado", "abierto", "respondido"]);
const DRAFTING = new Set(["capturado", "transcrito", "borrador"]);
const REVIEW = new Set(["listo", "marcado", "dificil"]);
const APPROVED = new Set(["aprobado", "programado"]);

/** The first step not done yet, and what to do. Pure: tested on its own. */
export function liveStep(state: LiveState, student: LiveStudent): LiveStep {
  const name = student.firstName;
  const learning = `/aprendizajes/${student.id}`;
  if (!state.asistencia) {
    return {
      n: 1,
      title: "Asistencia",
      prompt: `Docente: marque la asistencia de hoy. Familia: la puerta de ${name} en Inicio dice cómo llegó hoy, y Bienestar lo guarda.`,
      docente: `/docente/asistencia?seccion=${student.sectionId}`,
      familia: "/",
    };
  }
  const status = state.windowStatus ?? "sin_momento";
  if (!DELIVERED.has(status)) {
    if (DRAFTING.has(status)) {
      return {
        n: 2,
        title: "Momento",
        prompt: "Se escriben el borrador y sus tres controles. Abra Revisión.",
        docente: "/docente/revision",
        familia: "/",
      };
    }
    if (REVIEW.has(status)) {
      return {
        n: 2,
        title: "Momento",
        prompt: `Docente: revise los controles y apruebe. Familia no ve nada hasta la aprobación y el envío.`,
        docente: "/docente/revision",
        familia: "/",
      };
    }
    if (APPROVED.has(status)) {
      return {
        n: 2,
        title: "Momento",
        prompt: `Aprobado. Pulse «Adelantar al viernes 4:00 p. m.»: el envío real lo entrega y la puerta de ${name} dice que llegó.`,
        docente: "/docente/revision",
        familia: "/",
      };
    }
    return {
      n: 2,
      title: "Momento",
      prompt: `Docente: capture un momento de ${name} (Dictar por escrito · solo demo). Familia: la puerta de ${name} dice cuándo llega.`,
      docente: `/docente/captura?seccion=${student.sectionId}&estudiante=${student.id}`,
      familia: "/",
    };
  }
  if (!state.aprendizaje) {
    return {
      n: 3,
      title: "Aprendizajes",
      prompt: `Docente: registre una evidencia de ${name} en un curso. Familia: Aprendizajes, en el mundo de ${name}.`,
      docente: `/docente/aprendizajes?seccion=${student.sectionId}&estudiante=${student.id}`,
      familia: learning,
    };
  }
  if (!state.evento) {
    return {
      n: 4,
      title: "Calendario",
      prompt: "Docente: agregue un aviso o una fecha para la sección. Familia: Calendario.",
      docente: `/docente/avisos?seccion=${student.sectionId}`,
      familia: "/calendario",
    };
  }
  if (!state.respuesta) {
    return {
      n: 5,
      title: "Respuesta",
      prompt: `Familia: «Ver el Momento» en la puerta de ${name}, y responda. Llega a Respuestas de su tutoría y a «La semana».`,
      docente: "/docente/respuestas",
      familia: "/",
    };
  }
  return {
    n: 6,
    title: "Completo",
    prompt: "Guion completo. «Reiniciar» lo deja listo para empezar otra vez.",
    docente: "/docente/respuestas",
    familia: "/",
  };
}

// ── Moves (system, audited by the database functions and asSystem) ───────────────────

/** Back to the start of the script for this student and section (0041). */
export async function resetLive(studentId: string): Promise<SharedClockValue> {
  const student = liveStudent(studentId);
  if (!student) throw new Error("live_unknown_student");
  const value = { anchor: new Date(LIVE_START), setAt: new Date() };
  await asSystem("demo.live.reset", (tx) =>
    tx.query("select app.demo_live_reset($1, $2, $3)", [student.id, value.anchor, value.setAt]),
  );
  rememberSharedClock(value);
  return value;
}

/**
 * «Adelantar al viernes 4:00 p. m.»: the shared clock moves to this week's send time (or
 * stays where it is if it is already later), so the real delivery job runs at that moment.
 */
export async function advanceClockToSend(now: Date): Promise<SharedClockValue> {
  const value = await asSystem("demo.live.advance", async (tx) => {
    const week = await tx.maybeOne<{ send_at: Date | string }>(
      `select send_at from public.weeks
        where starts_on <= ($1::timestamptz at time zone 'America/Lima')::date
          and not is_holiday
        order by starts_on desc limit 1`,
      [now],
    );
    const sendAt = week ? new Date(week.send_at) : now;
    const v = { anchor: sendAt > now ? sendAt : now, setAt: new Date() };
    await tx.query("select app.demo_live_set(null, $1, $2)", [v.anchor, v.setAt]);
    return v;
  });
  rememberSharedClock(value);
  return value;
}

/**
 * The signed link that opens `view` for this student: their tutor on Docente, their first
 * verified guardian on Familia, landing on `next` (default: the view's start).
 */
export async function viewLinkFor(
  view: LiveView,
  student: LiveStudent,
  next?: string,
): Promise<string> {
  const token = await signViewLink(
    view === "docente"
      ? { view, kind: "staff", sub: student.tutor.id, next: next ?? "/docente" }
      : { view, kind: "guardian", sub: student.guardian.id, next: next ?? "/" },
  );
  return `/dev/en-vivo/abrir?t=${token}`;
}

/** Whether the person signed in to this view is the one the script needs. */
export function isViewPersona(view: LiveView, actor: Actor, student: LiveStudent): boolean {
  if (view === "docente") return actor.kind === "staff" && actor.id === student.tutor.id;
  return actor.kind === "guardian" && actor.id === student.guardian.id;
}
