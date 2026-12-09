import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CURRENT_WEEK } from "@/seed";
import type { Actor } from "@/lib/db";
import { processStudentWindow } from "@/lib/drafting/pipeline";
import { loadReview } from "@/lib/review/load";
import { approveOne, editWindow } from "@/lib/review/service";
import { declineThisWeek, sendToTutor, type StudentRef } from "@/lib/student/submissions";

import { DEMO_NOW, freshDb, SEED, type TestDb } from "../helpers/db";

/**
 * Student → Drafting → Review (E9-01, E9-03): a Global Secondary student's send becomes a
 * `borrador` window written by the student; Drafting checks it without rewriting it; the
 * review shows who wrote it, lets the tutor add their line and approve; a decline shows in
 * the review with the student's choice about the tutor's line.
 */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const now = new Date(DEMO_NOW);
const FRIDAY = new Date("2027-05-28T14:40:00-05:00");
const student = (key: string): StudentRef => ({ kind: "student", id: SEED.students[key]! });
const diego = () => db.actors.staff("diego") as Actor & { kind: "staff" };
const week = SEED.week(CURRENT_WEEK);

const windowOf = (id: string) =>
  db.system((tx) =>
    tx.one<{ status: string; drafted_by: string | null; moment: string | null; hash: string }>(
      `select status::text, drafted_by::text, moment, app.window_content_hash(w) as hash
         from public.windows w where id = $1`,
      [id],
    ),
  );

describe("Student → Drafting → Review", () => {
  it("a send is checked as written, shown as the student's, and the tutor adds a line and approves", async () => {
    const moment =
      "El martes armé con mi grupo un circuito en serie y medí el voltaje en cada foco.";
    const question = "¿Qué aparato de la casa cree que usa un circuito en paralelo?";
    const { windowId } = await sendToTutor(student("valeria"), now, {
      moment,
      question,
      observedOn: null,
    });
    expect(windowId).toBeTruthy();
    expect((await windowOf(windowId!)).status).toBe("borrador");

    const out = await processStudentWindow(windowId!, { trigger: "student" });
    expect(out.status).toBe("succeeded");
    const checked = await windowOf(windowId!);
    expect(["listo", "marcado"]).toContain(checked.status);
    expect(checked.drafted_by).toBe("student");
    expect(checked.moment).toBe(moment); // never rewritten

    const review = (await loadReview(diego(), { now: FRIDAY, sectionId: SEED.sections["3a"] }))!;
    const row = review.rows.find((r) => r.windowId === windowId)!;
    expect(row.draftedBy).toBe("student");
    expect(row.moment).toBe(moment);

    const edit = await editWindow(
      diego(),
      {
        windowId: windowId!,
        seenHash: checked.hash,
        moment,
        question,
        tutorLine: "Valeria explicó el circuito a otro grupo con mucha paciencia.",
        behind: [],
      },
      FRIDAY,
    );
    expect(edit.status).toBe("listo");
    const ready = await windowOf(windowId!);
    const approved = await approveOne(
      diego(),
      { windowId: windowId!, seenHash: ready.hash },
      FRIDAY,
    );
    expect(approved.approved).toHaveLength(1);
    expect((await windowOf(windowId!)).moment).toBe(moment);
  });

  it("a sensitive send is never drafted around: it goes to the tutor as a hard week", async () => {
    const { windowId } = await sendToTutor(student("sebastian"), now, {
      moment: "Esta semana mis papás se separaron y no pude dormir antes del examen.",
      question: null,
      observedOn: null,
    });
    const out = await processStudentWindow(windowId!, { trigger: "student" });
    expect(out.result?.outcome).toBe("dificil");
    expect((await windowOf(windowId!)).status).toBe("dificil");
  });

  it("a decline shows in the review, with the student's choice about the tutor's line", async () => {
    await declineThisWeek(student("rodrigo"), now, { tutorMaySendLine: true });
    await declineThisWeek(student("ximena"), now, { tutorMaySendLine: false });
    const review = (await loadReview(diego(), { now: FRIDAY, sectionId: SEED.sections["3a"] }))!;
    const choice = (key: string) =>
      review.rows.find((r) => r.studentId === SEED.students[key] && r.weekId === week)
        ?.studentChoice;
    expect(choice("rodrigo")).toEqual({ declined: true, tutorMaySendLine: true });
    expect(choice("ximena")).toEqual({ declined: true, tutorMaySendLine: false });
    expect(choice("valeria")).toBeNull();
  });
});
