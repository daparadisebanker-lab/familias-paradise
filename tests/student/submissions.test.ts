import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  declineThisWeek,
  loadStudentHome,
  pastWindows,
  requestTalk,
  saveDraft,
  sendToTutor,
  undoDecline,
  withdraw,
  type StudentRef,
} from "@/lib/student/submissions";
import type { TutorRef } from "@/lib/student/class-codes";
import { markTalkSeen, openTalkRequests } from "@/lib/student/talk";
import { CURRENT_WEEK } from "@/seed";

import { DEMO_NOW, DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const now = new Date(DEMO_NOW); // Thursday of week 13, 10:00 Lima: writing is open
const student = (key: string): StudentRef => ({ kind: "student", id: SEED.students[key]! });
const week = SEED.week(CURRENT_WEEK);
const win = (key: string) =>
  db.system((tx) =>
    tx.one<{
      id: string;
      status: string;
      drafted_by: string | null;
      moment: string | null;
      question: string | null;
    }>(
      "select id, status, drafted_by, moment, question from public.windows where student_id = $1 and week_id = $2",
      [SEED.students[key], week],
    ),
  );
const sub = (key: string) =>
  db.system((tx) =>
    tx.maybeOne<{
      status: string;
      moment: string | null;
      window_id: string | null;
      declined_at: Date | null;
      tutor_may_send_line: boolean;
      share_with_family: boolean;
    }>(
      "select status, moment, window_id, declined_at, tutor_may_send_line, share_with_family from public.student_submissions where student_id = $1 and week_id = $2",
      [SEED.students[key], week],
    ),
  );
const approve = (windowId: string) =>
  db.system(async (tx) => {
    const { hash } = await tx.one<{ hash: string }>(
      "select app.window_content_hash(w) as hash from public.windows w where id = $1",
      [windowId],
    );
    await tx.query("update public.windows set status = 'listo' where id = $1", [windowId]);
    await tx.query(
      "insert into public.approvals (window_id, content_hash, approved_by, approved_as) values ($1, $2, $3, 'tutor')",
      [windowId, hash, SEED.staff.diego],
    );
    await tx.query("update public.windows set status = 'aprobado' where id = $1", [windowId]);
  });

const MOMENT = "El martes presenté mi maqueta de energía y respondí dos preguntas del jurado.";

describe("E9-01 · a student writes this week's window", () => {
  it("a draft stays with the student: no window is touched", async () => {
    const before = await win("valeria");
    expect(before.status).toBe("sin_momento");
    await saveDraft(student("valeria"), now, { moment: MOMENT, question: null, observedOn: null });
    expect((await sub("valeria"))?.status).toBe("borrador");
    expect((await win("valeria")).status).toBe("sin_momento");
    expect((await loadStudentHome(student("valeria"), now)).progress).toBe("borrador");
  });

  it("sending builds the tutor's draft: status borrador, drafted by the student", async () => {
    await sendToTutor(student("valeria"), now, {
      moment: MOMENT,
      question: "¿Qué pregunta del jurado te sorprendió?",
      observedOn: "2027-05-25",
    });
    const w = await win("valeria");
    expect(w).toMatchObject({ status: "borrador", drafted_by: "student", moment: MOMENT });
    const s = await sub("valeria");
    expect(s).toMatchObject({ status: "enviado", window_id: w.id, share_with_family: true });
    expect((await loadStudentHome(student("valeria"), now)).progress).toBe("con_tutor");
  });

  it("nothing reaches a family without the tutor's approval", async () => {
    const w = await win("valeria");
    // The family cannot read it, and neither can the student (not delivered).
    const guardian = await db.system((tx) =>
      tx.one<{ key: string }>(
        "select guardian_id as key from public.guardian_students where student_id = $1 limit 1",
        [SEED.students.valeria],
      ),
    );
    expect(
      await db.as
        .actor({ kind: "guardian", id: guardian.key })
        .query("select id from public.windows where id = $1", [w.id]),
    ).toEqual([]);
    expect(
      await db.as.student("valeria").query("select id from public.windows where id = $1", [w.id]),
    ).toEqual([]);
    // A student cannot approve, schedule or deliver it.
    await expectRefused(
      db.as
        .student("valeria")
        .query(
          "insert into public.approvals (window_id, content_hash, approved_by, approved_as) values ($1, $2, $3, 'tutor')",
          [w.id, "a".repeat(64), SEED.staff.diego],
        ),
      /permission denied/,
    );
    expect(
      await db.as
        .student("valeria")
        .query("update public.windows set status = 'aprobado' where id = $1 returning id", [w.id]),
    ).toEqual([]);
    // Even the system cannot deliver it without an approval record.
    await expectRefused(
      db.system((tx) =>
        tx
          .query("update public.windows set status = 'listo' where id = $1", [w.id])
          .then(() =>
            tx.query("update public.windows set status = 'aprobado' where id = $1", [w.id]),
          ),
      ),
      /approval_required/,
    );
  });

  it("a window the pipeline had drafted is replaced by the student's words and back to borrador", async () => {
    expect((await win("sebastian")).status).toBe("listo");
    await sendToTutor(student("sebastian"), now, {
      moment: MOMENT,
      question: "¿Qué te preguntó el jurado?",
      observedOn: null,
    });
    expect(await win("sebastian")).toMatchObject({
      status: "borrador",
      drafted_by: "student",
      moment: MOMENT,
    });
  });

  it("changing the text after the tutor approved it sends it back for a new approval", async () => {
    const w = await win("sebastian");
    await approve(w.id);
    expect((await loadStudentHome(student("sebastian"), now)).progress).toBe("aprobada");
    await sendToTutor(student("sebastian"), now, {
      moment: `${MOMENT} Lo repetí el jueves.`,
      question: "¿Qué te preguntó el jurado?",
      observedOn: null,
    });
    expect((await win("sebastian")).status).toBe("borrador");
    expect((await loadStudentHome(student("sebastian"), now)).progress).toBe("con_tutor");
  });

  it("once delivered, the student's text is locked", async () => {
    const w = await win("sebastian");
    await approve(w.id);
    await db.system(async (tx) => {
      await tx.query("update public.windows set status = 'programado' where id = $1", [w.id]);
      await tx.query(
        "update public.windows set status = 'entregado', delivered_at = now() where id = $1",
        [w.id],
      );
    });
    expect((await loadStudentHome(student("sebastian"), now)).progress).toBe("entregada");
    await expectRefused(
      sendToTutor(student("sebastian"), now, {
        moment: "Otro texto distinto.",
        question: null,
        observedOn: null,
      }),
      /submission_locked/,
    );
    await expectRefused(withdraw(student("sebastian"), now), /submission_locked/);
    expect((await pastWindows(student("sebastian"))).map((p) => p.id)).toContain(w.id);
  });

  it("a hard week is never touched: the tutor writes it", async () => {
    const w = await win("alonso");
    await db.system((tx) =>
      tx.query(
        "update public.windows set stage_variant = 'dificil', status = 'dificil', drafted_by = 'staff', moment = null, question = null where id = $1",
        [w.id],
      ),
    );
    await sendToTutor(student("alonso"), now, { moment: MOMENT, question: null, observedOn: null });
    expect(await win("alonso")).toMatchObject({ status: "dificil", moment: null });
    expect((await sub("alonso"))?.window_id).toBeNull();
  });

  it("withdrawing discards the student's window before it reaches the family", async () => {
    await sendToTutor(student("ximena"), now, { moment: MOMENT, question: null, observedOn: null });
    await withdraw(student("ximena"), now);
    expect((await win("ximena")).status).toBe("descartado");
    expect((await loadStudentHome(student("ximena"), now)).progress).toBe("retirada");
    await expectRefused(
      sendToTutor(student("ximena"), now, { moment: MOMENT, question: null, observedOn: null }),
      /submission_window_closed/,
    );
  });
});

describe("E9-01 · declining to share this week", () => {
  it("records the decline, keeps no text and builds no window", async () => {
    const before = await win("rodrigo");
    await saveDraft(student("rodrigo"), now, {
      moment: "Algo que no quiero contar.",
      question: null,
      observedOn: null,
    });
    await declineThisWeek(student("rodrigo"), now, { tutorMaySendLine: true });
    const s = await sub("rodrigo");
    expect(s).toMatchObject({
      status: "enviado",
      moment: null,
      window_id: null,
      tutor_may_send_line: true,
      share_with_family: false,
    });
    expect(s?.declined_at).not.toBeNull();
    expect(await win("rodrigo")).toMatchObject({ status: before.status, moment: before.moment });
    expect((await loadStudentHome(student("rodrigo"), now)).progress).toBe("no_compartida");
  });
  it("the student can change their mind before Friday", async () => {
    await undoDecline(student("rodrigo"), now);
    expect(await sub("rodrigo")).toMatchObject({
      status: "borrador",
      declined_at: null,
      tutor_may_send_line: false,
    });
  });
  it("cannot decline after sending: withdrawing is the way", async () => {
    await expectRefused(
      declineThisWeek(student("valeria"), now, { tutorMaySendLine: false }),
      /submission_already_sent/,
    );
  });
});

describe("E9-01 · boundaries", () => {
  it("writing closes on Friday at 3:00 p. m.", async () => {
    const friday = new Date("2027-05-28T15:01:00-05:00");
    await expectRefused(
      saveDraft(student("leonardo"), friday, { moment: MOMENT, question: null, observedOn: null }),
      /writing_closed/,
    );
    expect((await loadStudentHome(student("leonardo"), friday)).open).toBe(false);
  });
  it("only Global Secondary students write their window", async () => {
    await expectRefused(
      sendToTutor(student("valentina"), now, { moment: MOMENT, question: null, observedOn: null }),
      /submission_wrong_stage/,
    );
  });
  it("the chosen day must be a weekday of this week", async () => {
    await expectRefused(
      saveDraft(student("fernanda"), now, {
        moment: MOMENT,
        question: null,
        observedOn: "2027-05-18",
      }),
      /submission_day_outside_week/,
    );
  });
  it("limits come from the domain schemas", async () => {
    await expectRefused(
      saveDraft(student("fernanda"), now, {
        moment: "x".repeat(221),
        question: null,
        observedOn: null,
      }),
      /220/,
    );
  });
  it("a student cannot read or change another student's submission or progress", async () => {
    expect(
      await db.as
        .student("daniela")
        .query("select id from public.student_submissions where student_id = $1", [
          SEED.students.valeria,
        ]),
    ).toEqual([]);
    expect(
      await db.as
        .student("daniela")
        .query(
          "update public.student_submissions set moment = 'Cambiado por otra persona.' where student_id = $1 returning id",
          [SEED.students.valeria],
        ),
    ).toEqual([]);
    const progress = await db.as
      .student("daniela")
      .query("select * from app.student_week_progress()");
    expect(progress).toEqual([]);
  });
  it("a student cannot set the window link or the sent time themselves", async () => {
    await db.as
      .student("matias")
      .query(
        "insert into public.student_submissions (student_id, week_id, moment, status, window_id) values ($1, $2, 'Un momento mío.', 'borrador', $3)",
        [SEED.students.matias, week, SEED.window("mateo", CURRENT_WEEK)],
      );
    expect((await sub("matias"))?.window_id).toBeNull();
  });
  it("families and leadership never read submissions", async () => {
    expect(
      await db.as.guardian("rosa_torres").query("select id from public.student_submissions"),
    ).toEqual([]);
    expect(await db.as.staff("teresa").query("select id from public.student_submissions")).toEqual(
      [],
    );
  });
  it("the student's past windows are their own delivered ones only", async () => {
    const rows = await pastWindows(student("mateo"));
    expect(rows.length).toBe(11); // weeks 1–12 without the holiday week
    const ids = await db.system((tx) =>
      tx.query<{ id: string }>(
        "select id from public.windows where student_id = $1 and status in ('entregado','abierto','respondido')",
        [SEED.students.mateo],
      ),
    );
    expect(new Set(rows.map((r) => r.id))).toEqual(new Set(ids.map((r) => r.id)));
  });
});

describe("Hablar con mi tutor", () => {
  it("records one open request, idempotently", async () => {
    await requestTalk(student("andrea"));
    await requestTalk(student("andrea"));
    const rows = await db.system((tx) =>
      tx.query("select id from public.student_talk_requests where student_id = $1", [
        SEED.students.andrea,
      ]),
    );
    expect(rows).toHaveLength(1);
    expect((await loadStudentHome(student("andrea"), now)).talkRequested).toBe(true);
  });
  it("reaches only the section tutor, who marks it attended in their own name", async () => {
    const diego = db.actors.staff("diego") as TutorRef;
    const lucia = db.actors.staff("lucia") as TutorRef;
    const open = await openTalkRequests(diego);
    expect(open.map((r) => r.student_id)).toEqual([SEED.students.andrea]);
    expect(Object.keys(open[0]!).sort()).toEqual(
      ["created_at", "id", "name", "section", "student_id"].sort(),
    );
    expect(await openTalkRequests(lucia)).toEqual([]);
    expect(await markTalkSeen(lucia, { requestId: open[0]!.id }, now)).toBe(false);
    expect(await markTalkSeen(diego, { requestId: open[0]!.id }, now)).toBe(true);
    expect(await openTalkRequests(diego)).toEqual([]);
    expect((await loadStudentHome(student("andrea"), now)).talkRequested).toBe(false);
    const seen = await db.system((tx) =>
      tx.one<{ seen_by: string }>(
        "select seen_by from public.student_talk_requests where id = $1",
        [open[0]!.id],
      ),
    );
    expect(seen.seen_by).toBe(SEED.staff.diego);
  });
  it("is refused for anyone but the student", async () => {
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query("insert into public.student_talk_requests (student_id) values ($1)", [
          SEED.students.mateo,
        ]),
      DENIED,
    );
  });
});
