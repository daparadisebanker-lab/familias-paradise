import { afterAll, beforeAll, describe, expect, it } from "vitest";

import * as E from "@/lib/domain/enums";
import {
  APPROVAL_REQUIRED,
  DELIVERED,
  guardTransition,
  statusAfterEdit,
  WINDOW_TRANSITIONS,
  type TransitionContext,
} from "@/lib/domain/window-state";
import { LIMITS, windowContentInput } from "@/lib/domain/schemas";

import { freshDb, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb({ seeded: false });
});
afterAll(() => db.close());

const ctx = (over: Partial<TransitionContext> = {}): TransitionContext => ({
  stageVariant: "global_primary",
  draftedBy: "pipeline",
  hasValidApproval: false,
  openFlags: 0,
  by: "staff",
  ...over,
});

describe("TypeScript and database agree", () => {
  it("on the transition table", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ from_status: string; to_status: string }>(
        "select from_status::text, to_status::text from app.window_transitions",
      ),
    );
    const db_ = rows.map((r) => `${r.from_status}>${r.to_status}`).sort();
    const ts = Object.entries(WINDOW_TRANSITIONS)
      .flatMap(([f, tos]) => tos.map((t) => `${f}>${t}`))
      .sort();
    expect(ts).toEqual(db_);
  });
  it("on which states need an approval and which are delivered", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ s: string; a: boolean; d: boolean }>(
        "select s::text as s, app.status_requires_approval(s) as a, app.status_is_delivered(s) as d from unnest(enum_range(null::public.window_status)) s",
      ),
    );
    for (const r of rows) {
      expect([r.s, APPROVAL_REQUIRED.has(r.s as E.WindowStatus)]).toEqual([r.s, r.a]);
      expect([r.s, DELIVERED.has(r.s as E.WindowStatus)]).toEqual([r.s, r.d]);
    }
  });
  it("on every enum", async () => {
    const pairs: [string, readonly string[]][] = [
      ["stage", E.STAGES],
      ["stage_variant", E.STAGE_VARIANTS],
      ["subject_kind", E.SUBJECT_KINDS],
      ["consent_kind", E.CONSENT_KINDS],
      ["window_status", E.WINDOW_STATUSES],
      ["drafted_by", E.DRAFTED_BY],
      ["behind_kind", E.BEHIND_KINDS],
      ["pdp_question", E.PDP_QUESTIONS],
      ["window_check", E.WINDOW_CHECKS],
      ["channel", E.CHANNELS],
      ["delivery_status", E.DELIVERY_STATUSES],
      ["week_marker_kind", E.WEEK_MARKER_KINDS],
      ["submission_status", E.SUBMISSION_STATUSES],
      ["job_status", E.JOB_STATUSES],
    ];
    for (const [type, values] of pairs) {
      const rows = await db.system((tx) =>
        tx.query<{ v: string }>(
          "select e.enumlabel as v from pg_enum e join pg_type t on t.oid = e.enumtypid join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'public' and t.typname = $1 order by e.enumsortorder",
          [type],
        ),
      );
      expect([type, rows.map((r) => r.v)]).toEqual([type, [...values]]);
    }
  });
  it("on the content limits", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ def: string }>(
        "select pg_get_constraintdef(c.oid) as def from pg_constraint c where c.conrelid = 'public.windows'::regclass and c.contype = 'c'",
      ),
    );
    const max = (col: string) => {
      const m = rows
        .map((r) => new RegExp(`char_length\\(${col}\\) <= (\\d+)`).exec(r.def))
        .find(Boolean);
      return m ? Number(m[1]) : null;
    };
    expect(max("moment")).toBe(LIMITS.moment);
    expect(max("context_line")).toBe(LIMITS.contextLine);
    expect(max("child_words")).toBe(LIMITS.childWords);
    expect(max("question")).toBe(LIMITS.question);
    expect(max("question_guidance")).toBe(LIMITS.questionGuidance);
    expect(max("tutor_line")).toBe(LIMITS.tutorLine);
    expect(max("photo_alt")).toBe(LIMITS.photoAlt);
  });
});

describe("guardTransition", () => {
  it("allows the normal path with an approval", () => {
    expect(guardTransition("listo", "aprobado", ctx({ hasValidApproval: true }))).toEqual({
      ok: true,
    });
    expect(
      guardTransition("aprobado", "programado", ctx({ hasValidApproval: true, by: "system" })),
    ).toEqual({ ok: true });
  });
  it("refuses transitions not in the table", () => {
    expect(guardTransition("borrador", "entregado", ctx())).toMatchObject({
      ok: false,
      code: "invalid_transition",
    });
    expect(guardTransition("descartado", "borrador", ctx())).toMatchObject({
      ok: false,
      code: "invalid_transition",
    });
  });
  it("refuses approval without a matching approval record", () => {
    expect(guardTransition("listo", "aprobado", ctx())).toMatchObject({
      ok: false,
      code: "approval_required",
    });
    expect(guardTransition("aprobado", "programado", ctx({ by: "system" }))).toMatchObject({
      ok: false,
      code: "approval_required",
    });
  });
  it("only staff approve", () => {
    expect(
      guardTransition("listo", "aprobado", ctx({ hasValidApproval: true, by: "pipeline" })),
    ).toMatchObject({ code: "not_allowed_for_actor" });
    expect(
      guardTransition("listo", "aprobado", ctx({ hasValidApproval: true, by: "student" })),
    ).toMatchObject({ code: "not_allowed_for_actor" });
  });
  it("refuses approval with open flags", () => {
    expect(
      guardTransition("listo", "aprobado", ctx({ hasValidApproval: true, openFlags: 1 })),
    ).toMatchObject({ code: "open_flags" });
  });
  it("never lets the pipeline draft a hard week", () => {
    expect(
      guardTransition(
        "dificil",
        "aprobado",
        ctx({ stageVariant: "dificil", by: "pipeline", hasValidApproval: true }),
      ),
    ).toMatchObject({ code: "dificil_no_automatic_draft" });
    expect(
      guardTransition("transcrito", "borrador", ctx({ stageVariant: "dificil", by: "pipeline" })),
    ).toMatchObject({ code: "dificil_no_automatic_draft" });
    expect(guardTransition("listo", "dificil", ctx({ draftedBy: "pipeline" }))).toMatchObject({
      code: "dificil_no_automatic_draft",
    });
    expect(guardTransition("listo", "dificil", ctx({ draftedBy: "staff" }))).toEqual({ ok: true });
    // The pipeline may route a sensitive capture to the hard-week path.
    expect(
      guardTransition("transcrito", "dificil", ctx({ by: "pipeline", draftedBy: null })),
    ).toEqual({ ok: true });
  });
  it("needs a reason to withdraw a delivered window", () => {
    expect(guardTransition("entregado", "descartado", ctx())).toMatchObject({
      code: "reason_required",
    });
    expect(guardTransition("entregado", "descartado", ctx({ reason: "  " }))).toMatchObject({
      code: "reason_required",
    });
    expect(
      guardTransition("entregado", "descartado", ctx({ reason: "Pedido de la familia" })),
    ).toEqual({ ok: true });
  });
  it("messages are Spanish without exclamation marks", () => {
    const r = guardTransition("listo", "aprobado", ctx());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).not.toMatch(/[!¡]/);
  });
});

describe("statusAfterEdit", () => {
  it("sends an approved window back to review, and a hard week back to dificil", () => {
    expect(statusAfterEdit("aprobado", "global_primary")).toBe("borrador");
    expect(statusAfterEdit("programado", "early_years")).toBe("borrador");
    expect(statusAfterEdit("aprobado", "dificil")).toBe("dificil");
  });
  it("leaves unapproved and delivered windows alone", () => {
    expect(statusAfterEdit("listo", "global_primary")).toBe("listo");
    expect(statusAfterEdit("entregado", "global_primary")).toBe("entregado");
  });
});

describe("windowContentInput", () => {
  const base = {
    stage_variant: "global_primary",
    moment: "Midió la sombra del poste tres veces.",
    question: "¿Por qué tres veces?",
    behind: [],
  };
  it("accepts a valid window", () => {
    expect(windowContentInput.safeParse(base).success).toBe(true);
  });
  it("refuses content over the limits", () => {
    expect(
      windowContentInput.safeParse({ ...base, moment: "a".repeat(LIMITS.moment + 1) }).success,
    ).toBe(false);
    expect(
      windowContentInput.safeParse({ ...base, question: "a".repeat(LIMITS.question + 1) }).success,
    ).toBe(false);
    const row = { kind: "aprendizaje", label: "Lo que aprendió", text: "Medir." };
    expect(windowContentInput.safeParse({ ...base, behind: [row, row, row, row] }).success).toBe(
      false,
    );
  });
});
