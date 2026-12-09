import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AuthError } from "@/lib/auth/errors";
import { resolveSession } from "@/lib/auth/sessions";
import {
  CLASS_CODE,
  formatClassCode,
  issueClassCode,
  normaliseClassCode,
  redeemClassCode,
  signInWithClassCode,
  type TutorRef,
} from "@/lib/student/class-codes";
import { saveChildWords, type StaffRef } from "@/lib/student/child-words";
import { mapaName, myGoals, setGoalShared } from "@/lib/student/goals";
import { CURRENT_WEEK } from "@/seed";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const mateo = { kind: "student" as const, id: SEED.students.mateo! };
const daniela = { kind: "student" as const, id: SEED.students.daniela! };
const staff = (key: string) => db.actors.staff(key) as StaffRef;

describe("E9-03 · what the student shares from the Mapa Personal", () => {
  it("the student sees all their goals and shares one more", async () => {
    const goals = await myGoals(mateo);
    expect(goals.map((g) => g.question)).toEqual(["ser", "oficio", "caracter"]);
    const ser = goals.find((g) => g.question === "ser")!;
    expect(ser.shared_with_family).toBe(false);
    // Families see only shared goals, at the database level.
    const before = await db.as
      .guardian("rosa_torres")
      .query<{ id: string }>("select id from public.mapa_goals where student_id = $1", [
        SEED.students.mateo,
      ]);
    expect(before.map((r) => r.id)).not.toContain(ser.id);
    expect(await setGoalShared(mateo, { goalId: ser.id, shared: true })).toBe(true);
    const after = await db.as
      .guardian("jorge_quispe")
      .query<{ id: string }>("select id from public.mapa_goals where student_id = $1", [
        SEED.students.mateo,
      ]);
    expect(after.map((r) => r.id)).toContain(ser.id);
    await setGoalShared(mateo, { goalId: ser.id, shared: false });
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("select id from public.mapa_goals where id = $1", [ser.id]),
    ).toEqual([]);
  });
  it("another family never sees the goals, shared or not", async () => {
    expect(
      await db.as
        .guardian("milagros_huaman")
        .query("select id from public.mapa_goals where student_id = $1", [SEED.students.mateo]),
    ).toEqual([]);
  });
  it("a student cannot share another student's goal", async () => {
    const theirs = (await myGoals(daniela))[0]!;
    expect(await setGoalShared(mateo, { goalId: theirs.id, shared: true })).toBe(false);
    expect((await myGoals(daniela))[0]!.shared_with_family).toBe(false);
  });
  it("a family cannot change what is shared", async () => {
    const goal = (await myGoals(mateo))[0]!;
    expect(
      await db.as
        .guardian("rosa_torres")
        .query(
          "update public.mapa_goals set shared_with_family = true where id = $1 returning id",
          [goal.id],
        ),
    ).toEqual([]);
  });
  it("progress is the tutor's to record, not the student's", async () => {
    const goal = (await myGoals(mateo))[0]!;
    await expectRefused(
      db.as
        .student("mateo")
        .query("update public.mapa_goals set progress = 'consolidado' where id = $1", [goal.id]),
      /mapa_progress_staff_only/,
    );
    await db.as
      .staff("diego")
      .query("update public.mapa_goals set progress = 'consolidado' where id = $1", [goal.id]);
  });
  it("Early Years calls it «Mi camino» (display only)", () => {
    expect(mapaName("early_years")).toBe("Mi camino");
    expect(mapaName("global_secondary")).toBe("Mapa Personal");
  });
});

describe("E9-04 · tutor-issued class codes", () => {
  const diego = () => db.actors.staff("diego") as TutorRef;

  it("codes use an alphabet without look-alikes and normalise what the student types", () => {
    expect(normaliseClassCode("acde-fh34")).toBe("ACDEFH34");
    expect(normaliseClassCode("ACDE FH3O")).toBeNull(); // O is not in the alphabet
    expect(formatClassCode("ACDEFH34")).toBe("ACDE-FH34");
    expect(CLASS_CODE.alphabet).not.toMatch(/[01OIL5S28B]/);
  });

  it("the tutor issues a code; the student spends it once and gets a one-class session", async () => {
    const issued = await issueClassCode(diego(), SEED.students.mateo!, db.clock);
    expect(issued.code).toHaveLength(8);
    const session = await signInWithClassCode(formatClassCode(issued.code), db.clock);
    expect(session.actor).toMatchObject({ kind: "student", id: SEED.students.mateo });
    expect(session.expiresAt.getTime() - db.clock.now().getTime()).toBe(
      CLASS_CODE.sessionHours * 3_600_000,
    );
    expect(await resolveSession(session.token, db.clock)).toMatchObject({ kind: "student" });
    db.clock.advance(CLASS_CODE.sessionHours * 3_600_000 + 1000);
    expect(await resolveSession(session.token, db.clock)).toBeNull();
    await expectRefused(redeemClassCode(issued.code, db.clock), /code_used/);
  });

  it("a code expires after twenty minutes and a new one revokes the old", async () => {
    const first = await issueClassCode(diego(), SEED.students.daniela!, db.clock);
    const second = await issueClassCode(diego(), SEED.students.daniela!, db.clock);
    await expectRefused(redeemClassCode(first.code, db.clock), /code_invalid/);
    db.clock.advance(CLASS_CODE.ttlMinutes * 60_000 + 1000);
    await expectRefused(redeemClassCode(second.code, db.clock), /code_expired/);
  });

  it("another tutor cannot issue a code for a student who is not theirs", async () => {
    await expectRefused(
      issueClassCode(db.actors.staff("lucia") as TutorRef, SEED.students.mateo!, db.clock),
      /permission denied/,
    );
  });

  it("a Global Secondary student without an account cannot receive a code", async () => {
    await expectRefused(
      issueClassCode(diego(), SEED.students.valeria!, db.clock),
      /permission denied/,
    );
  });

  it("wrong codes are refused the same way, and many failures close the door for a while", async () => {
    await expectRefused(redeemClassCode("ACDE-FH34", db.clock), /code_invalid/);
    await expectRefused(redeemClassCode("nada", db.clock), /code_invalid/);
    for (let i = 0; i < CLASS_CODE.failedAttempts.count; i += 1) {
      await redeemClassCode("ACDE-FH34", db.clock).catch((e: unknown) => {
        if (!(e instanceof AuthError)) throw e;
      });
    }
    const fresh = await issueClassCode(diego(), SEED.students.mateo!, db.clock);
    await expectRefused(redeemClassCode(fresh.code, db.clock), /rate_limited/);
  });
});

describe("E9-02 · the child's sentence in Global Primary", () => {
  const valentina13 = SEED.window("valentina", CURRENT_WEEK);
  const joaquin13 = SEED.window("joaquin", CURRENT_WEEK);

  it("the tutor records the sentence and the child's agreement", async () => {
    const r = await saveChildWords(staff("lucia"), {
      windowId: valentina13,
      words: "Medí la planta más alta dos veces para estar segura.",
      agreed: true,
    });
    expect(r).toMatchObject({ agreed: true, status: "listo" });
    const audit = await db.system((tx) =>
      tx.query(
        "select actor_id from public.audit_log where action = 'window.child_words_recorded' and entity_id = $1",
        [valentina13],
      ),
    );
    expect(audit).toEqual([{ actor_id: SEED.staff.lucia }]);
  });
  it("without the child's agreement the words are not kept", async () => {
    const r = await saveChildWords(staff("lucia"), {
      windowId: valentina13,
      words: "No quiero que lo lean.",
      agreed: false,
    });
    expect(r).toMatchObject({ words: null, agreed: false });
  });
  it("the database refuses words without agreement even if someone bypasses the form", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "update public.windows set child_words = 'Algo', child_agreed_to_share = false where id = $1",
          [valentina13],
        ),
      /windows_child_words_agreement/,
    );
  });
  it("adding words to an approved window sends it back for approval", async () => {
    const r = await saveChildWords(staff("lucia"), {
      windowId: joaquin13,
      words: "Medí tres veces porque la primera me salió rara.",
      agreed: true,
    });
    // The approval no longer holds; the same re-check as a tutor's edit runs at once, and
    // Drafting is asked to resolve it ('revisar').
    expect(["listo", "marcado"]).toContain(r.status);
    const open = await db.system((tx) =>
      tx.query<{ kind: string }>(
        "select kind::text from public.review_requests where window_id = $1 and resolved_at is null",
        [joaquin13],
      ),
    );
    expect(open.map((q) => q.kind)).toContain("revisar");
  });
  it("a teacher of another section cannot write it", async () => {
    await expectRefused(
      saveChildWords(staff("diego"), { windowId: valentina13, words: "Prueba", agreed: true }),
      /not_found/,
    );
    await expectRefused(
      db.as
        .staff("diego")
        .query(
          "update public.windows set child_words = 'x', child_agreed_to_share = true where id = $1 returning id",
          [valentina13],
        )
        .then((rows) => {
          if (rows.length === 0) throw new Error("permission denied: no rows");
        }),
      DENIED,
    );
  });
  it("only Global Primary windows take it this way", async () => {
    await expectRefused(
      saveChildWords(staff("diego"), {
        windowId: SEED.window("mateo", CURRENT_WEEK),
        words: "Prueba",
        agreed: true,
      }),
      /child_words_wrong_stage/,
    );
  });
});
