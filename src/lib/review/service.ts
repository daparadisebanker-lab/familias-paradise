import { z } from "zod";

import { withActor, type Actor, type Tx } from "@/lib/db";
import { LIMITS, text } from "@/lib/domain/schemas";
import type { BehindKind, StageVariant, WindowCheck, WindowStatus } from "@/lib/domain/enums";
import { DELIVERED } from "@/lib/domain/window-state";
import { limaDateKey } from "@/lib/format";

import { mentionsIn } from "@/lib/drafting/checks";
import { loadRecords } from "@/lib/drafting/records";
import { recheckWindow } from "@/lib/drafting/recheck";
import { buildRosterIndex } from "@/lib/drafting/roster";

import { suggestionKind, type CheckFailure } from "./checks";
import { referralRule } from "./referral";
import { scheduledFor } from "./schedule";

/**
 * Review mutations (E4-02, E4-03, E4-04, E4-07). Every function runs under the caller's
 * identity (withActor): RLS decides what they may touch and the triggers in 0004/0400
 * hold the approval gate. These functions only add the review's own rules on top and
 * report outcomes in codes the screen maps to Spanish.
 */

export class ReviewError extends Error {
  constructor(
    readonly code:
      | "not_found"
      | "not_editable"
      | "stale"
      | "not_approver"
      | "incomplete"
      | "flagged"
      | "invalid"
      | "no_suggestion"
      | "names_student",
    message?: string,
  ) {
    super(message ?? code);
  }
}

const uuid = z.uuid();
const hash = z.string().regex(/^[0-9a-f]{64}$/);

type WindowRow = {
  id: string;
  student_id: string;
  week_id: string;
  status: WindowStatus;
  stage_variant: StageVariant;
  moment: string | null;
  child_words: string | null;
  question: string | null;
  tutor_line: string | null;
  hash: string;
  send_at: Date | string;
  first_name: string;
  section_id: string;
};

async function lockWindow(tx: Tx, windowId: string): Promise<WindowRow> {
  const w = await tx.maybeOne<WindowRow>(
    `select w.id, w.student_id, w.week_id, w.status, w.stage_variant, w.moment, w.child_words,
            w.question, w.tutor_line, app.window_content_hash(w) as hash, wk.send_at,
            st.first_name, st.section_id
       from public.windows w
       join public.weeks wk on wk.id = w.week_id
       join public.students st on st.id = w.student_id
      where w.id = $1
      for update of w`,
    [windowId],
  );
  if (!w) throw new ReviewError("not_found");
  return w;
}

/**
 * A hard week gets no automatic checks (Drafting), but a window never names another
 * student, whoever wrote it: the tutor's own words are checked against the section roster
 * before they are saved and again before they are approved. Only certain mentions (a
 * classmate's name, short form or last name) refuse; the student's own names never do.
 */
async function namesAnotherStudent(
  tx: Tx,
  w: Pick<WindowRow, "student_id" | "section_id">,
  fields: { moment: string | null; question: string | null; question_guidance?: string | null },
  behind: string[],
): Promise<boolean> {
  const records = await loadRecords(tx, {
    sectionId: w.section_id,
    studentId: w.student_id,
    observedOn: null,
    schoolYear: 0,
    weekNumber: 1,
  });
  const index = buildRosterIndex(records.roster, w.student_id, records.staffFirstNames);
  return mentionsIn({ ...fields, behind: behind.map((text) => ({ text })) }, index).some((f) =>
    f.mentions.some((m) => m.kind === "name" || m.kind === "diminutive" || m.kind === "last_name"),
  );
}

const EDITABLE: ReadonlySet<WindowStatus> = new Set([
  "borrador",
  "marcado",
  "listo",
  "aprobado",
  "programado",
  "fallido",
]);

/**
 * Re-run Drafting's checks on the window as it is now (same rules and roster as the
 * pipeline, under the tutor's own transaction), close the flags they no longer raise, open
 * the ones they do, and set `listo` or `marcado`. Records a 'revisar' request: Drafting
 * resolves it (model layer when the drafter has one) right after, or in its sweep.
 */
export async function recheck(
  tx: Tx,
  actor: Actor & { kind: "staff" },
  windowId: string,
  now: Date,
) {
  const w = await lockWindow(tx, windowId);
  const failures = await recheckWindow(tx, windowId);
  await tx.query(
    `update public.window_flags set resolved_at = $3, resolved_by = $2
      where window_id = $1 and resolved_at is null`,
    [windowId, actor.id, now],
  );
  for (const f of failures) {
    await tx.query(
      `insert into public.window_flags (window_id, "check", message, suggestion, created_at)
       values ($1, $2, $3, $4, $5)`,
      [windowId, f.check, f.message, f.suggestion, now],
    );
  }
  const next: WindowStatus = failures.length > 0 ? "marcado" : "listo";
  if (w.status !== next) {
    await tx.query("update public.windows set status = $2 where id = $1", [windowId, next]);
  }
  await tx.query(
    `insert into public.review_requests (window_id, student_id, week_id, kind, requested_by, created_at)
     values ($1, $2, $3, 'revisar', $4, $5)
     on conflict (window_id, kind) where resolved_at is null do nothing`,
    [windowId, w.student_id, w.week_id, actor.id, now],
  );
  return { status: next, failures };
}

// ── Edit text (E4-02) ────────────────────────────────────────────────────────────────
export const editInput = z.object({
  windowId: uuid,
  seenHash: hash,
  moment: text(LIMITS.moment),
  question: text(LIMITS.question),
  childWords: text(LIMITS.childWords).nullable().optional(),
  tutorLine: text(LIMITS.tutorLine).nullable().optional(),
  behind: z
    .array(z.object({ position: z.number().int().min(1).max(3), text: text(LIMITS.behindText, 2) }))
    .max(LIMITS.behindRows)
    .default([]),
});
export type EditInput = z.infer<typeof editInput>;

export interface EditResult {
  status: WindowStatus;
  failures: CheckFailure[];
  /** The window had been approved; the edit invalidated that approval. */
  approvalInvalidated: boolean;
}

export async function editWindow(
  actor: Actor & { kind: "staff" },
  raw: unknown,
  now: Date,
): Promise<EditResult> {
  const input = editInput.parse(raw);
  return withActor(actor, async (tx) => {
    const w = await lockWindow(tx, input.windowId);
    if (!EDITABLE.has(w.status) || w.stage_variant === "dificil")
      throw new ReviewError("not_editable");
    if (w.hash !== input.seenHash) throw new ReviewError("stale");
    const wasApproved = ["aprobado", "programado", "fallido"].includes(w.status);
    await tx.query(
      `update public.windows
          set moment = $2, question = $3,
              child_words = case when $4::boolean then $5 else child_words end,
              tutor_line = case when $6::boolean then $7 else tutor_line end
        where id = $1`,
      [
        w.id,
        input.moment,
        input.question,
        input.childWords !== undefined,
        input.childWords ?? null,
        input.tutorLine !== undefined,
        input.tutorLine ?? null,
      ],
    );
    for (const b of input.behind) {
      await tx.query(
        "update public.window_behind set text = $3 where window_id = $1 and position = $2 and text <> $3",
        [w.id, b.position, b.text],
      );
    }
    // The windows_guard trigger has already sent an approved window back to borrador.
    const { status, failures } = await recheck(tx, actor, w.id, now);
    return { status, failures, approvalInvalidated: wasApproved };
  });
}

// ── Accept a flag's suggestion (E4-02) ───────────────────────────────────────────────
export const acceptInput = z.object({ windowId: uuid, flagId: uuid, seenHash: hash });

export async function acceptSuggestion(
  actor: Actor & { kind: "staff" },
  raw: unknown,
  now: Date,
): Promise<EditResult> {
  const input = acceptInput.parse(raw);
  return withActor(actor, async (tx) => {
    const w = await lockWindow(tx, input.windowId);
    if (!EDITABLE.has(w.status) || w.stage_variant === "dificil")
      throw new ReviewError("not_editable");
    if (w.hash !== input.seenHash) throw new ReviewError("stale");
    const flag = await tx.maybeOne<{ check: WindowCheck; suggestion: string | null }>(
      `select "check", suggestion from public.window_flags
        where id = $1 and window_id = $2 and resolved_at is null`,
      [input.flagId, w.id],
    );
    if (!flag) throw new ReviewError("not_found");
    let kind = suggestionKind(flag.check, flag.suggestion);
    if (kind === "replace_moment" && flag.check === "otro_estudiante") {
      // Accept a rewrite only where it fits: the checks must still find another student in
      // the moment and offer exactly this rewrite of it (not of a "detrás" row).
      const now = (await recheckWindow(tx, w.id)).find((f) => f.check === "otro_estudiante");
      if (now?.field !== "moment" || now.suggestion !== flag.suggestion) kind = "edit";
    }
    if (kind === "replace_moment") {
      await tx.query("update public.windows set moment = $2 where id = $1", [
        w.id,
        flag.suggestion,
      ]);
    } else if (kind === "replace_question") {
      await tx.query("update public.windows set question = $2 where id = $1", [
        w.id,
        flag.suggestion,
      ]);
    } else {
      throw new ReviewError("no_suggestion");
    }
    const wasApproved = ["aprobado", "programado", "fallido"].includes(w.status);
    const { status, failures } = await recheck(tx, actor, w.id, now);
    return { status, failures, approvalInvalidated: wasApproved };
  });
}

// ── Approve (E4-03) ──────────────────────────────────────────────────────────────────
export const approveOneInput = z.object({ windowId: uuid, seenHash: hash });
export const approveBulkInput = z.object({
  items: z
    .array(z.object({ windowId: uuid, seenHash: hash }))
    .min(1)
    .max(60),
});

export interface ApproveResult {
  approved: string[];
  skipped: {
    windowId: string;
    reason: "flagged" | "stale" | "not_ready" | "not_approver" | "names_student";
  }[];
  scheduledFor: string | null;
}

async function approveInTx(
  tx: Tx,
  actor: Actor & { kind: "staff" },
  windowId: string,
  seenHash: string,
  bulk: boolean,
  now: Date,
): Promise<
  | { ok: true; scheduledFor: Date }
  | { ok: false; reason: ApproveResult["skipped"][number]["reason"] }
> {
  // Outside the caller's sections RLS hides the window: skip it, say nothing more.
  const w = await lockWindow(tx, windowId).catch((e: unknown) => {
    if (e instanceof ReviewError && e.code === "not_found") return null;
    throw e;
  });
  if (!w) return { ok: false, reason: "not_approver" };
  const capacity = (
    await tx.one<{ c: string | null }>("select app.approver_capacity($1) as c", [windowId])
  ).c;
  if (capacity !== "tutor" && capacity !== "delegate") return { ok: false, reason: "not_approver" };
  const flags = await tx.one<{ open: number; unreviewed: number }>(
    `select count(*) filter (where resolved_at is null)::int as open,
            count(*) filter (where resolved_at is null or resolved_by is null)::int as unreviewed
       from public.window_flags where window_id = $1`,
    [windowId],
  );
  if (w.status === "marcado" || flags.open > 0) return { ok: false, reason: "flagged" };
  // Never in bulk: a hard week, or anything a person has not looked at one by one.
  if (bulk && (w.status !== "listo" || w.stage_variant === "dificil" || flags.unreviewed > 0)) {
    return { ok: false, reason: w.stage_variant === "dificil" ? "not_ready" : "flagged" };
  }
  if (w.status !== "listo" && w.status !== "dificil") return { ok: false, reason: "not_ready" };
  if (!w.moment || !w.question) return { ok: false, reason: "not_ready" };
  if (w.hash !== seenHash) return { ok: false, reason: "stale" };
  if (w.stage_variant === "dificil") {
    const extra = await tx.one<{ context_line: string | null; question_guidance: string | null }>(
      "select context_line, question_guidance from public.windows where id = $1",
      [windowId],
    );
    const behind = await tx.query<{ text: string }>(
      "select text from public.window_behind where window_id = $1 order by position",
      [windowId],
    );
    const named = await namesAnotherStudent(
      tx,
      w,
      {
        moment: [w.moment, extra.context_line].filter(Boolean).join("\n"),
        question: w.question,
        question_guidance: extra.question_guidance,
      },
      behind.map((b) => b.text),
    );
    if (named) return { ok: false, reason: "names_student" };
  }

  await tx.query(
    `insert into public.approvals (window_id, content_hash, approved_by, approved_as, bulk, approved_at)
     values ($1, $2, $3, $4, $5, $6)`,
    [windowId, seenHash, actor.id, capacity, bulk, now],
  );
  const when = scheduledFor(new Date(w.send_at), now);
  await tx.query("update public.windows set status = 'aprobado' where id = $1", [windowId]);
  await tx.query(
    "update public.windows set status = 'programado', scheduled_for = $2 where id = $1",
    [windowId, when],
  );
  if (w.stage_variant === "dificil") await ensureReferral(tx, actor, w, now);
  return { ok: true, scheduledFor: when };
}

export async function approveOne(
  actor: Actor & { kind: "staff" },
  raw: unknown,
  now: Date,
): Promise<ApproveResult> {
  const input = approveOneInput.parse(raw);
  return withActor(actor, async (tx) => {
    const r = await approveInTx(tx, actor, input.windowId, input.seenHash, false, now);
    return r.ok
      ? { approved: [input.windowId], skipped: [], scheduledFor: r.scheduledFor.toISOString() }
      : {
          approved: [],
          skipped: [{ windowId: input.windowId, reason: r.reason }],
          scheduledFor: null,
        };
  });
}

/**
 * "Aprobar las N que pasan": approves, in one transaction, exactly the windows the tutor
 * saw (id + content hash) that still pass. A flagged window in the request is skipped,
 * never approved: the server decides, not the button.
 */
export async function approveBulk(
  actor: Actor & { kind: "staff" },
  raw: unknown,
  now: Date,
): Promise<ApproveResult> {
  const input = approveBulkInput.parse(raw);
  return withActor(actor, async (tx) => {
    const result: ApproveResult = { approved: [], skipped: [], scheduledFor: null };
    for (const item of input.items) {
      const r = await approveInTx(tx, actor, item.windowId, item.seenHash, true, now);
      if (r.ok) {
        result.approved.push(item.windowId);
        result.scheduledFor ??= r.scheduledFor.toISOString();
      } else result.skipped.push({ windowId: item.windowId, reason: r.reason });
    }
    return result;
  });
}

// ── Re-record (E4-02) ────────────────────────────────────────────────────────────────
export const rerecordInput = z.object({
  windowId: uuid,
  check: z
    .enum([
      "hecho_concreto",
      "aprendizaje_vinculado",
      "pregunta_abierta",
      "otro_estudiante",
      "tema_sensible",
    ])
    .nullable()
    .optional(),
});

/** Ask Capture for a new 30 s recording of this student. Idempotent. */
export async function requestRerecord(actor: Actor & { kind: "staff" }, raw: unknown, now: Date) {
  const input = rerecordInput.parse(raw);
  return withActor(actor, async (tx) => {
    const w = await lockWindow(tx, input.windowId);
    if (DELIVERED.has(w.status) || w.status === "descartado" || w.stage_variant === "dificil")
      throw new ReviewError("not_editable");
    await tx.query(
      `insert into public.review_requests (window_id, student_id, week_id, kind, "check", requested_by, created_at)
       values ($1, $2, $3, 'regrabar', $4, $5, $6)
       on conflict (window_id, kind) where resolved_at is null do nothing`,
      [w.id, w.student_id, w.week_id, input.check ?? null, actor.id, now],
    );
    return { studentId: w.student_id };
  });
}

// ── Hard week (E4-02 mark, E4-04 editor) ─────────────────────────────────────────────
export const markHardInput = z.object({ windowId: uuid });

/**
 * Turn a window into a hard week: the automatic draft, photo and child's words are cleared
 * (no automatic draft for hard news) and the tutor writes it from scratch.
 */
export async function markHardWeek(actor: Actor & { kind: "staff" }, raw: unknown, now: Date) {
  const input = markHardInput.parse(raw);
  return withActor(actor, async (tx) => {
    const w = await lockWindow(tx, input.windowId);
    if (DELIVERED.has(w.status) || w.status === "descartado") throw new ReviewError("not_editable");
    if (w.stage_variant === "dificil") return { status: w.status };
    await tx.query(
      `update public.window_flags set resolved_at = $3, resolved_by = $2
        where window_id = $1 and resolved_at is null`,
      [w.id, actor.id, now],
    );
    await tx.query(
      `update public.windows
          set stage_variant = 'dificil', status = 'dificil', drafted_by = 'staff',
              moment = null, context_line = null, child_words = null, child_agreed_to_share = false,
              child_audio_path = null, child_audio_seconds = null, photo_path = null, photo_alt = null,
              drawing_path = null, drawing_alt = null, question = null, question_guidance = null,
              tutor_line = null, ruta_practice_id = null, author_staff_id = $2, observed_on = null
        where id = $1`,
      [w.id, actor.id],
    );
    await tx.query("delete from public.window_behind where window_id = $1", [w.id]);
    return { status: "dificil" as const };
  });
}

/** A hard week for a student who has no window row yet this week. */
export const startHardInput = z.object({ studentId: uuid, weekId: uuid });

export async function startHardWeek(actor: Actor & { kind: "staff" }, raw: unknown) {
  const input = startHardInput.parse(raw);
  return withActor(actor, async (tx) => {
    const existing = await tx.maybeOne<{ id: string }>(
      "select id from public.windows where student_id = $1 and week_id = $2",
      [input.studentId, input.weekId],
    );
    if (existing) return { windowId: existing.id, existed: true };
    const row = await tx.one<{ id: string }>(
      `insert into public.windows (student_id, week_id, stage_variant, status, drafted_by, author_staff_id)
       values ($1, $2, 'dificil', 'dificil', 'staff', $3) returning id`,
      [input.studentId, input.weekId, actor.id],
    );
    return { windowId: row.id, existed: false };
  });
}

export const hardWeekInput = z.object({
  windowId: uuid,
  seenHash: hash,
  moment: text(LIMITS.moment),
  contextLine: text(LIMITS.contextLine).nullable().optional(),
  aula: text(LIMITS.behindText, 2),
  propuesta: text(LIMITS.behindText, 2),
  goal: z
    .object({
      label: text(LIMITS.behindLabel, 2),
      text: text(LIMITS.behindText, 2),
      goalId: uuid.nullable(),
    })
    .nullable()
    .optional(),
  question: text(LIMITS.question),
  guidance: text(LIMITS.questionGuidance).nullable().optional(),
});
export type HardWeekInput = z.infer<typeof hardWeekInput>;

/** Save the tutor's own words for a hard week. Nothing here is drafted by the system. */
export async function saveHardWeek(actor: Actor & { kind: "staff" }, raw: unknown, now: Date) {
  const input = hardWeekInput.parse(raw);
  return withActor(actor, async (tx) => {
    const w = await lockWindow(tx, input.windowId);
    if (w.stage_variant !== "dificil" || DELIVERED.has(w.status) || w.status === "descartado")
      throw new ReviewError("not_editable");
    if (w.hash !== input.seenHash) throw new ReviewError("stale");
    const behindTexts = [input.aula, input.propuesta, ...(input.goal ? [input.goal.text] : [])];
    if (
      await namesAnotherStudent(
        tx,
        w,
        {
          moment: [input.moment, input.contextLine].filter(Boolean).join("\n"),
          question: input.question,
          question_guidance: input.guidance ?? null,
        },
        behindTexts,
      )
    )
      throw new ReviewError("names_student");
    await tx.query(
      `update public.windows
          set moment = $2, context_line = $3, question = $4, question_guidance = $5,
              drafted_by = 'staff', author_staff_id = $6, observed_on = coalesce(observed_on, $7::date)
        where id = $1`,
      [
        w.id,
        input.moment,
        input.contextLine ?? null,
        input.question,
        input.guidance ?? null,
        actor.id,
        limaDateKey(now),
      ],
    );
    const rows: { kind: BehindKind; label: string; text: string; source: string | null }[] = [
      { kind: "aula", label: "En el aula", text: input.aula, source: null },
      { kind: "propuesta", label: "Mi propuesta", text: input.propuesta, source: null },
    ];
    if (input.goal)
      rows.push({
        kind: "mapa",
        label: input.goal.label,
        text: input.goal.text,
        source: input.goal.goalId ? `mapa:${input.goal.goalId}` : null,
      });
    await tx.query("delete from public.window_behind where window_id = $1", [w.id]);
    for (const [i, b] of rows.entries()) {
      await tx.query(
        `insert into public.window_behind (window_id, position, kind, label, text, source_ref)
         values ($1, $2, $3, $4, $5, $6)`,
        [w.id, i + 1, b.kind, b.label, b.text, b.source],
      );
    }
    const referred = await ensureReferral(tx, actor, w, now);
    const after = await tx.one<{ hash: string; status: WindowStatus }>(
      "select app.window_content_hash(w) as hash, status from public.windows w where id = $1",
      [w.id],
    );
    return { hash: after.hash, status: after.status, referred };
  });
}

/** Psicología is informed when the (placeholder, D-06) protocol rule says so. Idempotent. */
async function ensureReferral(
  tx: Tx,
  actor: Actor & { kind: "staff" },
  w: Pick<WindowRow, "id" | "student_id">,
  now: Date,
): Promise<boolean> {
  const rule = referralRule({ stageVariant: "dificil" });
  if (!rule.required) return false;
  const exists = await tx.maybeOne(
    "select 1 from public.psychology_referrals where window_id = $1",
    [w.id],
  );
  if (exists) return true;
  await tx.query(
    `insert into public.psychology_referrals (window_id, student_id, referred_by, reason, created_at)
     values ($1, $2, $3, $4, $5)`,
    [w.id, w.student_id, actor.id, rule.reason, now],
  );
  return true;
}

// ── Discard (E4-02) ──────────────────────────────────────────────────────────────────
export const discardInput = z.object({
  windowId: uuid,
  reason: text(200, 5),
});

export async function discardWindow(actor: Actor & { kind: "staff" }, raw: unknown) {
  const input = discardInput.parse(raw);
  return withActor(actor, async (tx) => {
    const w = await lockWindow(tx, input.windowId);
    if (w.status === "descartado") return { status: "descartado" as const };
    if (DELIVERED.has(w.status)) throw new ReviewError("not_editable");
    await tx.query(
      "update public.windows set status = 'descartado', withdrawn_reason = $2 where id = $1",
      [w.id, input.reason],
    );
    return { status: "descartado" as const };
  });
}

// ── Delegation when the tutor is absent (E4-07) ──────────────────────────────────────
export const delegateInput = z.object({ sectionId: uuid, weekId: uuid, delegateId: uuid });

export async function delegateWeek(actor: Actor & { kind: "staff" }, raw: unknown, now: Date) {
  const input = delegateInput.parse(raw);
  return withActor(actor, async (tx) => {
    const active = await tx.maybeOne<{ id: string }>(
      `select id from public.approval_delegations
        where section_id = $1 and week_id = $2 and delegate_staff_id = $3 and revoked_at is null`,
      [input.sectionId, input.weekId, input.delegateId],
    );
    if (active) return { id: active.id };
    // A revoked grant to the same person is reopened as a new row is not allowed (unique);
    // clear its revocation instead.
    const revoked = await tx.maybeOne<{ id: string }>(
      `update public.approval_delegations set revoked_at = null, granted_at = $4
        where section_id = $1 and week_id = $2 and delegate_staff_id = $3 and granted_by = $5
        returning id`,
      [input.sectionId, input.weekId, input.delegateId, now, actor.id],
    );
    if (revoked) return { id: revoked.id };
    const row = await tx.one<{ id: string }>(
      `insert into public.approval_delegations (section_id, week_id, delegate_staff_id, granted_by, granted_at)
       values ($1, $2, $3, $4, $5) returning id`,
      [input.sectionId, input.weekId, input.delegateId, actor.id, now],
    );
    return { id: row.id };
  });
}

export const revokeDelegationInput = z.object({ delegationId: uuid });

export async function revokeDelegation(actor: Actor & { kind: "staff" }, raw: unknown, now: Date) {
  const input = revokeDelegationInput.parse(raw);
  return withActor(actor, async (tx) => {
    const rows = await tx.query(
      `update public.approval_delegations set revoked_at = $2
        where id = $1 and granted_by = $3 and revoked_at is null returning id`,
      [input.delegationId, now, actor.id],
    );
    if (rows.length === 0) throw new ReviewError("not_found");
    return { ok: true };
  });
}
