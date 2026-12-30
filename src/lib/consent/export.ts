import { withActor, type Tx } from "@/lib/db";
import { CONSENT_LABEL } from "./state";
import type { ConsentKind } from "@/lib/domain/enums";
import { STAGE_LABEL, type Stage } from "@/lib/domain/enums";
import { readNotificationPreferences } from "@/lib/delivery/preferences";
import { formatDateTime, formatLongDate } from "@/lib/format";
import { exportHonest, type HonestExport } from "@/lib/honest/export";
import { formatSoles } from "@/lib/honest/rules";

import { partLines, PART_TITLE, type Part, type ProfileRecord } from "@/lib/profile/model";

import type { GuardianActor } from "./service";

/**
 * "Descargar mis datos" (E1-08). Everything the school holds about this guardian and their
 * children that the guardian is entitled to see, read under the guardian's own withActor:
 * row-level security bounds it, so another family's data cannot appear even if a query
 * here were too broad. Audio and photos are listed by reference (they are served only
 * through short-lived signed links). Each download is recorded as an attended request.
 */

export const EXPORT_FORMAT_VERSION = 1;

export interface DataExport {
  format: "familias-paradise-export";
  version: number;
  generatedAt: string;
  guardian: {
    fullName: string;
    preferredName: string | null;
    phone: string | null;
    email: string | null;
    whatsappOptInAt: string | null;
  };
  children: {
    firstName: string;
    lastName: string;
    birthDate: string | null;
    section: string;
    grade: string;
    stage: string;
    relationship: string;
    household: number;
    verifiedAt: string | null;
    tutorAndTeachers: string[];
    householdWithAccess: { name: string; relationship: string }[];
    windows: {
      week: number;
      weekEndsOn: string;
      moment: string | null;
      contextLine: string | null;
      childWords: string | null;
      question: string | null;
      questionGuidance: string | null;
      tutorLine: string | null;
      behind: { label: string; text: string }[];
      hasPhoto: boolean;
      hasDrawing: boolean;
      hasChildAudio: boolean;
      deliveredAt: string | null;
      openedAt: string | null;
    }[];
    sharedGoals: { question: string; text: string; progress: string }[];
    /** Honest by Paradise: what was ordered, and what the child must not eat. */
    honest: HonestExport;
    /** The child's file, every version this guardian may read, newest first. */
    file: { part: Part; status: string; givenAt: string; note: string | null; lines: string[] }[];
  }[];
  pendingLinks: { relationship: string }[];
  consents: {
    child: string;
    kind: ConsentKind;
    version: string;
    decision: string;
    at: string;
  }[];
  replies: {
    week: number;
    child: string;
    text: string | null;
    transcript: string | null;
    hasAudio: boolean;
    sentAt: string;
    acknowledgedAt: string | null;
  }[];
  notificationPreferences: {
    /** null: no choice saved (WhatsApp when possible, otherwise e-mail). */
    channel: string | null;
    quietHoursStart: string;
    quietHoursEnd: string;
    quietHoursAreDefault: boolean;
  } | null;
  requests: { kind: string; status: string; requestedAt: string; resolvedAt: string | null }[];
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

async function collect(tx: Tx, actor: GuardianActor, now: Date): Promise<DataExport> {
  const g = await tx.one<{ full_name: string; preferred_name: string | null }>(
    "select full_name, preferred_name from public.guardians where id = $1",
    [actor.id],
  );
  const c = await tx.maybeOne<{
    phone_e164: string | null;
    email: string | null;
    whatsapp_opt_in_at: Date | null;
  }>(
    "select phone_e164, email, whatsapp_opt_in_at from public.guardian_contacts where guardian_id = $1",
    [actor.id],
  );
  const kids = await tx.query<{
    id: string;
    first_name: string;
    last_name: string;
    birth_date: string | null;
    name: string;
    grade_label: string;
    stage: Stage;
    relationship: string;
    household: number;
    verified_at: Date | null;
  }>(
    `select st.id, st.first_name, st.last_name, st.birth_date, s.name, s.grade_label, s.stage,
            gs.relationship, gs.household, gs.verified_at
       from public.guardian_students gs
       join public.students st on st.id = gs.student_id
       join public.sections s on s.id = st.section_id
      where gs.guardian_id = $1 and st.id in (select app.my_student_ids())
      order by st.birth_date nulls last`,
    [actor.id],
  );
  const pendingLinks = await tx.query<{ relationship: string }>(
    `select relationship from public.guardian_students
      where guardian_id = $1 and verified_at is null and revoked_at is null`,
    [actor.id],
  );
  const teachers = await tx.query<{
    student_id: string;
    display_name: string;
    area: string | null;
  }>("select student_id, display_name, area from app.my_children_teachers()");
  const access = await tx.query<{
    student_id: string;
    full_name: string | null;
    relationship: string | null;
    is_self: boolean;
  }>(
    "select student_id, full_name, relationship, is_self from app.my_family_access() where same_household",
  );
  const windows = await tx.query<{
    id: string;
    student_id: string;
    number: number;
    ends_on: string;
    moment: string | null;
    context_line: string | null;
    child_words: string | null;
    question: string | null;
    question_guidance: string | null;
    tutor_line: string | null;
    photo_path: string | null;
    drawing_path: string | null;
    child_audio_path: string | null;
    delivered_at: Date | null;
    opened_at: Date | null;
  }>(
    `select w.id, w.student_id, wk.number, wk.ends_on, w.moment, w.context_line, w.child_words,
            w.question, w.question_guidance, w.tutor_line, w.photo_path, w.drawing_path,
            w.child_audio_path, w.delivered_at, w.opened_at
       from public.windows w join public.weeks wk on wk.id = w.week_id
      where w.student_id in (select app.my_student_ids())
        and w.status in ('entregado', 'abierto', 'respondido')
      order by wk.starts_on`,
  );
  const behind = await tx.query<{ window_id: string; label: string; text: string }>(
    `select b.window_id, b.label, b.text from public.window_behind b
      where b.window_id = any($1::uuid[]) order by b.window_id, b.position`,
    [windows.map((w) => w.id)],
  );
  const goals = await tx.query<{
    student_id: string;
    question: string;
    text: string;
    progress: string;
  }>(
    `select student_id, question, text, progress from public.mapa_goals
      where shared_with_family and student_id in (select app.my_student_ids()) order by created_at`,
  );
  const file = await tx.query<{
    student_id: string;
    part: Part;
    status: string;
    given_at: Date;
    note: string | null;
    data: ProfileRecord["data"] | string;
  }>(
    `select student_id, part, status, given_at, note, data from public.profile_records
      where student_id in (select app.my_student_ids()) order by part, given_at desc`,
  );
  const decisions = await tx.query<{
    student_id: string;
    kind: ConsentKind;
    version: string;
    decision: string;
    decided_at: Date;
  }>(
    `select student_id, kind, version, decision, decided_at from public.consent_decisions
      where guardian_id = $1 order by decided_at`,
    [actor.id],
  );
  const replies = await tx.query<{
    student_id: string;
    number: number;
    text: string | null;
    transcript: string | null;
    audio_path: string | null;
    created_at: Date;
    acknowledged_at: Date | null;
  }>(
    `select w.student_id, wk.number, r.text, r.transcript, r.audio_path, r.created_at, r.acknowledged_at
       from public.replies r
       join public.windows w on w.id = r.window_id
       join public.weeks wk on wk.id = w.week_id
      where r.guardian_id = $1 order by r.created_at`,
    [actor.id],
  );
  const honest = await exportHonest(tx);
  const prefs = await readNotificationPreferences(tx, actor.id);
  const requests = await tx.query<{
    kind: string;
    status: string;
    requested_at: Date;
    resolved_at: Date | null;
  }>(
    "select kind, status, requested_at, resolved_at from public.data_requests where guardian_id = $1 order by requested_at",
    [actor.id],
  );

  const firstName = new Map(kids.map((k) => [k.id, k.first_name]));
  return {
    format: "familias-paradise-export",
    version: EXPORT_FORMAT_VERSION,
    generatedAt: now.toISOString(),
    guardian: {
      fullName: g.full_name,
      preferredName: g.preferred_name,
      phone: c?.phone_e164 ?? null,
      email: c?.email ?? null,
      whatsappOptInAt: iso(c?.whatsapp_opt_in_at ?? null),
    },
    children: kids.map((k) => ({
      firstName: k.first_name,
      lastName: k.last_name,
      birthDate: k.birth_date,
      section: k.name,
      grade: k.grade_label,
      stage: STAGE_LABEL[k.stage],
      relationship: k.relationship,
      household: k.household,
      verifiedAt: iso(k.verified_at),
      tutorAndTeachers: teachers
        .filter((t) => t.student_id === k.id)
        .map((t) => (t.area ? `${t.display_name} (${t.area})` : t.display_name)),
      householdWithAccess: access
        .filter((a) => a.student_id === k.id && !a.is_self && a.full_name)
        .map((a) => ({ name: a.full_name!, relationship: a.relationship ?? "" })),
      windows: windows
        .filter((w) => w.student_id === k.id)
        .map((w) => ({
          week: w.number,
          weekEndsOn: w.ends_on,
          moment: w.moment,
          contextLine: w.context_line,
          childWords: w.child_words,
          question: w.question,
          questionGuidance: w.question_guidance,
          tutorLine: w.tutor_line,
          behind: behind
            .filter((b) => b.window_id === w.id)
            .map((b) => ({ label: b.label, text: b.text })),
          hasPhoto: Boolean(w.photo_path),
          hasDrawing: Boolean(w.drawing_path),
          hasChildAudio: Boolean(w.child_audio_path),
          deliveredAt: iso(w.delivered_at),
          openedAt: iso(w.opened_at),
        })),
      sharedGoals: goals
        .filter((x) => x.student_id === k.id)
        .map((x) => ({ question: x.question, text: x.text, progress: x.progress })),
      honest: honest(k.id),
      file: file
        .filter((r) => r.student_id === k.id)
        .map((r) => ({
          part: r.part,
          status: r.status,
          givenAt: new Date(r.given_at).toISOString(),
          note: r.note,
          lines: partLines(r.part, typeof r.data === "string" ? JSON.parse(r.data) : r.data),
        })),
    })),
    pendingLinks: pendingLinks.map((p) => ({ relationship: p.relationship })),
    consents: decisions.map((d) => ({
      child: firstName.get(d.student_id) ?? "",
      kind: d.kind,
      version: d.version,
      decision: d.decision,
      at: d.decided_at.toISOString(),
    })),
    replies: replies.map((r) => ({
      week: r.number,
      child: firstName.get(r.student_id) ?? "",
      text: r.text,
      transcript: r.transcript,
      hasAudio: Boolean(r.audio_path),
      sentAt: r.created_at.toISOString(),
      acknowledgedAt: iso(r.acknowledged_at),
    })),
    notificationPreferences: prefs.saved
      ? {
          channel: prefs.preferredChannel,
          quietHoursStart: prefs.quietStart!,
          quietHoursEnd: prefs.quietEnd!,
          quietHoursAreDefault: prefs.quietIsDefault,
        }
      : null,
    requests: requests.map((r) => ({
      kind: r.kind,
      status: r.status,
      requestedAt: r.requested_at.toISOString(),
      resolvedAt: iso(r.resolved_at),
    })),
  };
}

/** Build the export and record the download as an attended request, in one transaction. */
export async function exportMyData(actor: GuardianActor, now: Date): Promise<DataExport> {
  return withActor(actor, async (tx) => {
    const data = await collect(tx, actor, now);
    await tx.query(
      `insert into public.data_requests (guardian_id, kind, status, requested_at, resolved_at)
       values ($1, 'exportacion', 'atendida', $2, $2)`,
      [actor.id, now],
    );
    return data;
  });
}

const DECISION_WORD: Record<string, string> = {
  otorgado: "Autorizó",
  denegado: "No autorizó",
  retirado: "Retiró la autorización",
};

const FILE_WORD: Record<string, string> = {
  propuesto: "por aceptar",
  vigente: "en uso",
  reemplazado: "anterior",
  devuelto: "devuelto por la oficina",
  retirado: "retirado",
};

/** The same export as plain text a family can read and print (es-PE). */
export function renderExportText(data: DataExport): string {
  const out: string[] = [];
  const line = (s = "") => out.push(s);
  const when = (s: string | null) => (s ? formatDateTime(s) : "—");
  line("FAMILIAS PARADISE · SUS DATOS");
  line(`Generado: ${formatDateTime(data.generatedAt)} (hora de Lima)`);
  line();
  line("USTED");
  line(`Nombre: ${data.guardian.fullName}`);
  if (data.guardian.preferredName) line(`Cómo le llamamos: ${data.guardian.preferredName}`);
  line(`Celular: ${data.guardian.phone ?? "no registrado"}`);
  line(`Correo: ${data.guardian.email ?? "no registrado"}`);
  line(
    `WhatsApp: ${data.guardian.whatsappOptInAt ? `aceptado el ${when(data.guardian.whatsappOptInAt)}` : "no aceptado"}`,
  );
  if (data.notificationPreferences) {
    const p = data.notificationPreferences;
    line(
      `Avisos: ${
        p.channel === null
          ? "por WhatsApp si es posible, si no por correo"
          : `por ${p.channel === "whatsapp" ? "WhatsApp" : "correo"}`
      }, en silencio de ${p.quietHoursStart} a ${p.quietHoursEnd}`,
    );
  }
  for (const k of data.children) {
    line();
    line(`${k.firstName.toUpperCase()} ${k.lastName.toUpperCase()}`);
    line(
      `${k.section} · ${k.stage}${k.birthDate ? ` · nació el ${formatLongDate(k.birthDate)}` : ""}`,
    );
    line(`Usted es su ${k.relationship}. Vínculo confirmado por la oficina: ${when(k.verifiedAt)}`);
    if (k.tutorAndTeachers.length) line(`Docentes: ${k.tutorAndTeachers.join(", ")}`);
    if (k.householdWithAccess.length)
      line(
        `También tienen acceso en su hogar: ${k.householdWithAccess.map((h) => `${h.name} (${h.relationship})`).join(", ")}`,
      );
    for (const r of k.file) {
      line(`${PART_TITLE[r.part]} (${FILE_WORD[r.status] ?? r.status}, ${when(r.givenAt)}):`);
      for (const l of r.lines) line(`  ${l}`);
      if (r.note) line(`  Nota de la oficina: ${r.note}`);
    }
    for (const goal of k.sharedGoals) line(`Meta compartida (${goal.question}): ${goal.text}`);
    for (const r of k.honest.restrictions)
      line(
        `Alergias y restricciones declaradas el ${when(r.declaredAt)}: ${r.allergens.join(", ") || "ninguna"}${r.note ? `. ${r.note}` : ""} (${r.status})`,
      );
    line(`Pedidos de comida: ${k.honest.orders.length}`);
    for (const o of k.honest.orders)
      line(
        `  ${formatLongDate(o.day)} · ${o.meal} · ${o.dishes.join(", ")} · ${formatSoles(o.totalCents)} · ${o.status}`,
      );
    line(`Momentos entregados: ${k.windows.length}`);
    for (const w of k.windows) {
      line();
      line(`  Semana ${w.week} · entregado ${when(w.deliveredAt)}`);
      if (w.moment) line(`  El momento: ${w.moment}`);
      if (w.contextLine) line(`  ${w.contextLine}`);
      if (w.childWords) line(`  En sus palabras: «${w.childWords}»`);
      for (const b of w.behind) line(`  ${b.label}: ${b.text}`);
      if (w.tutorLine) line(`  Una línea de su tutor: ${w.tutorLine}`);
      if (w.question) line(`  La pregunta: «${w.question}»`);
      const media = [
        w.hasPhoto && "una foto",
        w.hasDrawing && "un dibujo",
        w.hasChildAudio && "un audio",
      ].filter(Boolean);
      if (media.length) line(`  Incluye ${media.join(", ")} (se ven en la aplicación).`);
    }
  }
  if (data.pendingLinks.length) {
    line();
    line(`Vínculos que la oficina aún no confirma: ${data.pendingLinks.length}`);
  }
  line();
  line("SUS AUTORIZACIONES");
  for (const c of data.consents)
    line(
      `${when(c.at)} · ${c.child} · ${CONSENT_LABEL[c.kind].title} · ${DECISION_WORD[c.decision] ?? c.decision} (texto v${c.version})`,
    );
  line();
  line("SUS RESPUESTAS");
  if (!data.replies.length) line("Ninguna todavía.");
  for (const r of data.replies) {
    line(`${when(r.sentAt)} · ${r.child} · semana ${r.week}`);
    if (r.text) line(`  ${r.text}`);
    if (r.transcript) line(`  Transcripción de su audio: ${r.transcript}`);
  }
  line();
  line("SUS SOLICITUDES");
  for (const r of data.requests)
    line(
      `${when(r.requestedAt)} · ${r.kind === "eliminacion" ? "Eliminación" : "Descarga"} · ${r.status.replace("_", " ")}`,
    );
  line();
  line(
    "Este archivo incluye lo que usted puede ver en la aplicación. Si cree que falta algo, escriba a la oficina.",
  );
  return out.join("\n") + "\n";
}
