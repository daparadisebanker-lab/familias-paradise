import { afterAll, beforeAll, expect, it } from "vitest";

import { seedId } from "@/seed";

import { DENIED, expectRefused, freshDb, SEED, type Session, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

/** Bienestar's records (migration 1006): Psychology's alone. Every block tries to cross. */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const S = SEED.students;
const CASE = seedId("wellbeing:camila");
const LECTURA = seedId("conversation:lectura");
/** Everyone who is not Psychology: the tutor who asked, coordination, leadership, the office… */
const others = (): [string, Session][] => [
  ...["lucia", "andres", "rosa", "teresa", "karen"].map(
    (k) => [k, db.as.staff(k)] as [string, Session],
  ),
  ["her guardian", db.as.guardian("milagros_huaman")],
  ["another family", db.as.guardian("rosa_torres")],
  ["a student", db.as.student("mateo")],
];
const referral = () =>
  db.system((tx) =>
    tx.one<{ id: string; student_id: string }>(
      `select id, student_id from public.psychology_referrals
        where student_id <> $1 order by created_at desc limit 1`,
      [S.camila],
    ),
  );

describeTable("wellbeing_cases", () => {
  it("nobody outside Psychology learns that a case exists", async () => {
    for (const [name, who] of others()) {
      expect(await who.query("select id from public.wellbeing_cases"), name).toEqual([]);
      expect(await who.query("select * from app.wellbeing_heads()"), name).toEqual([]);
    }
    const psi = db.as.staff("mariela");
    expect(await psi.query("select id from public.wellbeing_cases")).toHaveLength(1);
    expect(await psi.query("select first_name from app.wellbeing_heads()")).toEqual([
      { first_name: "Camila" },
    ]);
    expect(
      await db.system((tx) =>
        tx.query("select id from public.changes where entity_id = $1", [CASE]),
      ),
    ).toEqual([]);
  });

  it("opens only from something Psychology already reads, about that same child", async () => {
    const psi = db.as.staff("mariela");
    const open = (who: Session, student: string, from: "referral" | "conversation", id: string) =>
      who.one<{ id: string }>(
        `insert into public.wellbeing_cases (student_id, ${from}_id, opened_by)
         values ($1, $2, auth.uid()) returning id`,
        [student, id],
      );
    const r = await referral();
    // Not invited to Valentina's conversation; and a referral is about one child.
    await expectRefused(open(psi, S.valentina!, "conversation", LECTURA), /origin_mismatch/);
    await expectRefused(open(psi, S.camila!, "referral", r.id), /origin_mismatch/);
    await expectRefused(
      psi.query(
        "insert into public.wellbeing_cases (student_id, opened_by) values ($1, auth.uid())",
        [S.valentina],
      ),
      /check constraint/,
    );
    for (const who of ["lucia", "rosa", "teresa", "karen"])
      await expectRefused(open(db.as.staff(who), r.student_id, "referral", r.id), DENIED);
    await open(psi, r.student_id, "referral", r.id);
    await expectRefused(open(psi, r.student_id, "referral", r.id), /wellbeing_cases_open_idx/);
  });

  it("does not close with a follow-up pending, and a closed one stays closed", async () => {
    const psi = db.as.staff("mariela");
    const close = () =>
      psi.query(
        "update public.wellbeing_cases set closed_by = auth.uid(), closed_at = now() where id = $1 returning id",
        [CASE],
      );
    await expectRefused(close(), /wellbeing_followup_pending/);
    await psi.query(
      "update public.wellbeing_followups set done_by = auth.uid(), done_at = now() where case_id = $1",
      [CASE],
    );
    expect(await close()).toHaveLength(1);
    await expectRefused(close(), /wellbeing_case_closed/);
    await expectRefused(
      psi.query(
        "insert into public.wellbeing_notes (case_id, author_id, body) values ($1, auth.uid(), 'Después de cerrar')",
        [CASE],
      ),
      /wellbeing_case_closed/,
    );
  });
});

describeTable("wellbeing_notes", () => {
  it("only Psychology reads or writes them; they never change", async () => {
    for (const [name, who] of others()) {
      expect(await who.query("select id from public.wellbeing_notes"), name).toEqual([]);
      await expectRefused(
        who.query(
          "insert into public.wellbeing_notes (case_id, author_id, body) values ($1, auth.uid(), 'Una nota')",
          [CASE],
        ),
        /./,
      );
    }
    const psi = db.as.staff("mariela");
    expect(
      (await psi.query("select id from public.wellbeing_notes where case_id = $1", [CASE])).length,
    ).toBeGreaterThan(0);
    await expectRefused(psi.query("update public.wellbeing_notes set body = 'Otra'"), DENIED);
    await expectRefused(
      db.system((tx) => tx.query("update public.wellbeing_notes set body = 'Otra'")),
      /append_only/,
    );
    await expectRefused(
      psi.query(
        "insert into public.wellbeing_notes (case_id, author_id, body) values ($1, $2, 'En nombre de otra')",
        [CASE, SEED.staff.lucia],
      ),
      /./,
    );
  });
});

describeTable("wellbeing_followups", () => {
  it("only Psychology reads them; one is done once and its words stay", async () => {
    for (const [name, who] of others())
      expect(await who.query("select id from public.wellbeing_followups"), name).toEqual([]);
    const psi = db.as.staff("mariela");
    await expectRefused(
      psi.query("update public.wellbeing_followups set what = 'Otra cosa'"),
      DENIED,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "update public.wellbeing_followups set done_by = $2, done_at = now() where case_id = $1 and done_at is not null",
          [CASE, SEED.staff.mariela],
        ),
      ),
      /./,
    );
  });
});
