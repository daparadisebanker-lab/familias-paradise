import { afterAll, beforeAll, expect, it } from "vitest";

import { CURRENT_WEEK } from "@/seed";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const W = SEED.window;
const NOW = CURRENT_WEEK;
const reply =
  "insert into public.replies (window_id, guardian_id, text) values ($1, $2, $3) returning id";

describeTable("replies", () => {
  it("a guardian reads their own replies only, not their co-guardian's", async () => {
    const rosa = await db.as
      .guardian("rosa_torres")
      .query<{ guardian_id: string }>("select guardian_id from public.replies");
    expect(rosa.length).toBeGreaterThan(0);
    expect(new Set(rosa.map((r) => r.guardian_id))).toEqual(new Set([SEED.guardians.rosa_torres]));
    expect(
      await db.as
        .guardian("milagros_huaman")
        .query("select id from public.replies where window_id = $1", [W("valentina", 12)]),
    ).toEqual([]);
  });
  it("the tutor reads replies of their section; other tutors, leadership and students do not", async () => {
    expect(
      (
        await db.as
          .staff("lucia")
          .query("select id from public.replies where window_id = $1", [W("valentina", 12)])
      ).length,
    ).toBe(1);
    expect(
      await db.as
        .staff("diego")
        .query("select id from public.replies where window_id = $1", [W("valentina", 12)]),
    ).toEqual([]);
    expect(await db.as.staff("teresa").query("select id from public.replies")).toEqual([]);
    expect(
      await db.as
        .staff("rosa")
        .query("select id from public.replies where window_id = $1", [W("valentina", 12)]),
    ).toEqual([]);
    expect(await db.as.student("mateo").query("select id from public.replies")).toEqual([]);
  });
  it("a guardian replies to their child's delivered window and it becomes respondido", async () => {
    const [row] = await db.as
      .guardian("carmen_paredes")
      .query<{ id: string }>(reply, [
        W("bruno", 12),
        SEED.guardians.carmen_paredes,
        "Gracias por contarnos.",
      ]);
    expect(row?.id).toBeTruthy();
    const { status } = await db.system((tx) =>
      tx.one<{ status: string }>("select status from public.windows where id = $1", [
        W("bruno", 12),
      ]),
    );
    expect(status).toBe("respondido");
  });
  it("a guardian cannot reply to another family's window, to a draft, or as someone else", async () => {
    await expectRefused(
      db.as
        .guardian("milagros_huaman")
        .query(reply, [W("valentina", 12), SEED.guardians.milagros_huaman, "Hola."]),
      DENIED,
    );
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(reply, [W("valentina", NOW), SEED.guardians.rosa_torres, "Hola."]),
      /reply_window_not_delivered/,
    );
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(reply, [W("valentina", 11), SEED.guardians.jorge_quispe, "Hola."]),
      DENIED,
    );
    await expectRefused(
      db.as
        .guardian("pedro_ramos")
        .query(reply, [W("camila", 12), SEED.guardians.pedro_ramos, "Hola."]),
      DENIED,
    );
  });
  it("staff and students cannot write replies", async () => {
    await expectRefused(
      db.as.staff("lucia").query(reply, [W("valentina", 11), SEED.guardians.rosa_torres, "Hola."]),
      DENIED,
    );
    await expectRefused(
      db.as.student("mateo").query(reply, [W("mateo", 12), SEED.guardians.rosa_torres, "Hola."]),
      DENIED,
    );
  });
  it("a reply's words never change; only the tutor's acknowledgement does", async () => {
    const lucia = db.as.staff("lucia");
    await expectRefused(
      lucia.query("update public.replies set text = 'Otro texto.' where window_id = $1", [
        W("valentina", 12),
      ]),
      /reply_immutable/,
    );
    await expectRefused(
      lucia.query(
        "update public.replies set acknowledged_by = $2, acknowledged_at = now() where window_id = $1",
        [W("valentina", 12), SEED.staff.diego],
      ),
      DENIED,
    );
    expect(
      await lucia.query(
        "update public.replies set acknowledged_by = $2, acknowledged_at = now() where window_id = $1 returning id",
        [W("valentina", 12), SEED.staff.lucia],
      ),
    ).toHaveLength(1);
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("update public.replies set text = 'X' returning id"),
    ).toEqual([]);
  });
  it("replies are never deleted", async () => {
    await expectRefused(db.as.guardian("rosa_torres").query("delete from public.replies"), DENIED);
    await expectRefused(
      db.system((tx) => tx.query("delete from public.replies")),
      /append_only/,
    );
  });
});

describeTable("psychology_referrals", () => {
  it("psychology and coordination read referrals; the section tutor reads their own; nobody else does", async () => {
    const all = await db.system((tx) =>
      tx.query<{ id: string; section_id: string }>(
        `select r.id, st.section_id from public.psychology_referrals r
           join public.students st on st.id = r.student_id`,
      ),
    );
    const sorted = (rows: { id: string }[]) => rows.map((r) => r.id).sort();
    const inSection = (key: string) =>
      sorted(all.filter((r) => r.section_id === SEED.sections[key]));
    // Bruno's week in progress and Valentina's week 9 are in 4.º B; the generated hard
    // weeks (seed revision 2) are spread over the other sections.
    expect(inSection("4b").length).toBeGreaterThanOrEqual(2);
    expect(inSection("3a").length).toBeGreaterThan(0);
    const read = async (who: string) =>
      sorted(
        await db.as.staff(who).query<{ id: string }>("select id from public.psychology_referrals"),
      );
    expect(await read("mariela")).toEqual(sorted(all));
    expect(await read("rosa")).toEqual(sorted(all));
    expect(await read("lucia")).toEqual(inSection("4b"));
    expect(await read("diego")).toEqual(inSection("3a"));
    expect(await db.as.staff("teresa").query("select id from public.psychology_referrals")).toEqual(
      [],
    );
    expect(
      await db.as.guardian("carmen_paredes").query("select id from public.psychology_referrals"),
    ).toEqual([]);
    expect(
      await db.as.student("mateo").query("select id from public.psychology_referrals"),
    ).toEqual([]);
  });
  it("only a hard-week window can be referred, by its approver", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.psychology_referrals (window_id, student_id, referred_by, reason) values ($1, $2, $3, 'Prueba de derivación.')",
          [W("valentina", NOW), SEED.students.valentina, SEED.staff.lucia],
        ),
      /referral_requires_hard_week_window/,
    );
    await expectRefused(
      db.as
        .staff("diego")
        .query(
          "insert into public.psychology_referrals (window_id, student_id, referred_by, reason) values ($1, $2, $3, 'Prueba de derivación.')",
          [W("bruno", NOW), SEED.students.bruno, SEED.staff.diego],
        ),
      DENIED,
    );
  });
  it("only psychology acknowledges, in their own name, and nothing else changes", async () => {
    const q =
      "update public.psychology_referrals set acknowledged_by = $2, acknowledged_at = now() where window_id = $1 returning id";
    expect(await db.as.staff("lucia").query(q, [W("bruno", NOW), SEED.staff.lucia])).toEqual([]);
    await expectRefused(
      db.as.staff("mariela").query(q, [W("bruno", NOW), SEED.staff.rosa]),
      DENIED,
    );
    expect(
      await db.as.staff("mariela").query(q, [W("bruno", NOW), SEED.staff.mariela]),
    ).toHaveLength(1);
    await expectRefused(
      db.as
        .staff("mariela")
        .query(
          "update public.psychology_referrals set reason = 'Otro motivo.' where window_id = $1",
          [W("bruno", NOW)],
        ),
      /referral_immutable/,
    );
  });
});

describeTable("student_submissions", () => {
  it("a student reads their own submission; classmates and families do not", async () => {
    expect(
      (await db.as.student("mateo").query("select id from public.student_submissions")).length,
    ).toBe(1);
    expect(
      await db.as.student("daniela").query("select id from public.student_submissions"),
    ).toEqual([]);
    expect(
      await db.as.guardian("rosa_torres").query("select id from public.student_submissions"),
    ).toEqual([]);
    expect(await db.as.staff("teresa").query("select id from public.student_submissions")).toEqual(
      [],
    );
  });
  it("the tutor of 3.º A reads it; the 4.º B tutor does not", async () => {
    expect(
      (await db.as.staff("diego").query("select id from public.student_submissions")).length,
    ).toBe(1);
    expect(await db.as.staff("lucia").query("select id from public.student_submissions")).toEqual(
      [],
    );
  });
  it("a student writes only in their own name, and cannot mark a submission as used", async () => {
    await expectRefused(
      db.as
        .student("daniela")
        .query(
          "insert into public.student_submissions (student_id, week_id, moment) values ($1, $2, 'Un momento de prueba.')",
          [SEED.students.mateo, SEED.week(14)],
        ),
      DENIED,
    );
    await db.as
      .student("daniela")
      .query(
        "insert into public.student_submissions (student_id, week_id, moment) values ($1, $2, 'Un momento de prueba.')",
        [SEED.students.daniela, SEED.week(14)],
      );
    await expectRefused(
      db.as
        .student("mateo")
        .query("update public.student_submissions set status = 'usado' where student_id = $1", [
          SEED.students.mateo,
        ]),
      DENIED,
    );
    expect(
      await db.as
        .student("mateo")
        .query(
          "update public.student_submissions set status = 'retirado' where student_id = $1 returning id",
          [SEED.students.mateo],
        ),
    ).toHaveLength(1);
  });
  it("guardians cannot write submissions", async () => {
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(
          "insert into public.student_submissions (student_id, week_id, moment) values ($1, $2, 'Un momento de prueba.')",
          [SEED.students.mateo, SEED.week(15)],
        ),
      DENIED,
    );
  });
});
