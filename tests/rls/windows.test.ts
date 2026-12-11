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
const week = SEED.week(CURRENT_WEEK);
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describeTable("windows", () => {
  it("a family sees its child's delivered windows and never a draft, even by id", async () => {
    const rosa = db.as.guardian("rosa_torres");
    expect(
      ids(
        await rosa.query<{ id: string }>("select id from public.windows where student_id = $1", [
          SEED.students.valentina,
        ]),
      ),
    ).toContain(W("valentina", 12));
    // Changing the id in the URL to this week's (not yet delivered) window returns nothing.
    expect(
      await rosa.query("select id from public.windows where id = $1", [
        W("valentina", CURRENT_WEEK),
      ]),
    ).toEqual([]);
    const statuses = await rosa.query<{ status: string }>(
      "select distinct status from public.windows",
    );
    expect(statuses.every((s) => ["entregado", "abierto", "respondido"].includes(s.status))).toBe(
      true,
    );
  });
  it("a family cannot open another family's window by changing the id", async () => {
    expect(
      await db.as
        .guardian("milagros_huaman")
        .query("select id from public.windows where id = $1", [W("valentina", 12)]),
    ).toEqual([]);
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("select id from public.windows where student_id = $1", [SEED.students.camila]),
    ).toEqual([]);
  });
  it("an unverified guardian sees nothing", async () => {
    expect(await db.as.guardian("pedro_ramos").query("select id from public.windows")).toEqual([]);
  });
  it("a student sees their own delivered windows only", async () => {
    const mateo = db.as.student("mateo");
    expect(ids(await mateo.query<{ id: string }>("select id from public.windows"))).toContain(
      W("mateo", 12),
    );
    expect(
      await mateo.query("select id from public.windows where id = $1", [W("mateo", CURRENT_WEEK)]),
    ).toEqual([]);
    expect(
      await mateo.query("select id from public.windows where student_id = $1", [
        SEED.students.daniela,
      ]),
    ).toEqual([]);
  });
  it("a tutor sees all windows of their section and none of another", async () => {
    const lucia = db.as.staff("lucia");
    expect(
      (await lucia.query("select id from public.windows where week_id = $1", [week])).length,
    ).toBe(18);
    expect(
      await lucia.query("select id from public.windows where student_id = $1", [
        SEED.students.mateo,
      ]),
    ).toEqual([]);
  });
  it("psychology sees only windows routed by the hard-week protocol", async () => {
    const rows = await db.as
      .staff("mariela")
      .query<{ id: string }>("select id from public.windows");
    // Exactly the windows a referral points at: Bruno's week in progress, Valentina's
    // week 9 and the generated hard weeks (seed revision 2), every one a hard week.
    const referred = await db.system((tx) =>
      tx.query<{ id: string; stage_variant: string }>(
        `select distinct w.id, w.stage_variant::text from public.psychology_referrals r
           join public.windows w on w.id = r.window_id`,
      ),
    );
    expect(new Set(ids(rows))).toEqual(new Set(ids(referred)));
    expect(ids(rows)).toEqual(
      expect.arrayContaining([W("bruno", CURRENT_WEEK), W("valentina", 9)]),
    );
    expect(referred.every((w) => w.stage_variant === "dificil")).toBe(true);
  });
  it("leadership and coordination read no window content directly", async () => {
    expect(await db.as.staff("teresa").query("select id from public.windows")).toEqual([]);
    expect(await db.as.staff("karen").query("select id from public.windows")).toEqual([]);
  });
  it("leadership reads one window for review, and the read is audited", async () => {
    const before = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.audit_log where action = 'window.read_outside_section'",
      ),
    );
    const rows = await db.as
      .staff("teresa")
      .query<{ id: string }>("select id from app.read_window_for_review($1, $2)", [
        W("valentina", 12),
        "Revisión de calidad mensual",
      ]);
    expect(ids(rows)).toEqual([W("valentina", 12)]);
    const after = await db.system((tx) =>
      tx.one<{ n: number; actor_id: string }>(
        "select count(*)::int as n, max(actor_id::text) as actor_id from public.audit_log where action = 'window.read_outside_section'",
      ),
    );
    expect(after.n).toBe(before.n + 1);
    expect(after.actor_id).toBe(SEED.staff.teresa);
  });
  it("a review read needs a reason and the right role", async () => {
    await expectRefused(
      db.as
        .staff("teresa")
        .query("select id from app.read_window_for_review($1, $2)", [W("valentina", 12), ""]),
      /reason_required/,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query("select id from app.read_window_for_review($1, $2)", [
          W("mateo", 12),
          "Revisión de calidad",
        ]),
      /forbidden/,
    );
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query("select id from app.read_window_for_review($1, $2)", [
          W("camila", 12),
          "Revisión de calidad",
        ]),
      /forbidden/,
    );
  });
  it("families and students cannot write windows", async () => {
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("update public.windows set moment = 'X' where id = $1 returning id", [
          W("valentina", 12),
        ]),
    ).toEqual([]);
    expect(
      await db.as
        .student("mateo")
        .query("update public.windows set moment = 'X' where id = $1 returning id", [
          W("mateo", CURRENT_WEEK),
        ]),
    ).toEqual([]);
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(
          "insert into public.windows (student_id, week_id, stage_variant, status) values ($1, $2, 'global_primary', 'sin_momento')",
          [SEED.students.valentina, SEED.week(20)],
        ),
      DENIED,
    );
  });
  it("a tutor cannot edit or create windows in another section", async () => {
    expect(
      await db.as
        .staff("diego")
        .query("update public.windows set moment = 'X' where id = $1 returning id", [
          W("valentina", CURRENT_WEEK),
        ]),
    ).toEqual([]);
    await expectRefused(
      db.as
        .staff("diego")
        .query(
          "insert into public.windows (student_id, week_id, stage_variant, status) values ($1, $2, 'global_primary', 'sin_momento')",
          [SEED.students.valentina, SEED.week(20)],
        ),
      DENIED,
    );
  });
  it("nobody deletes a window, not even the system", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query("delete from public.windows where id = $1", [W("valentina", CURRENT_WEEK)]),
      DENIED,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query("delete from public.windows where id = $1", [W("valentina", CURRENT_WEEK)]),
      ),
      /append_only/,
    );
  });
  it("a family records the first open of its own window only", async () => {
    await db.as
      .guardian("carmen_paredes")
      .query("select app.mark_window_opened($1)", [W("bruno", 12)]);
    await expectRefused(
      db.as
        .guardian("milagros_huaman")
        .query("select app.mark_window_opened($1)", [W("valentina", 12)]),
      /forbidden/,
    );
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query("select app.mark_window_opened($1)", [W("valentina", CURRENT_WEEK)]),
      /forbidden/,
    );
  });
});

describeTable("window_behind", () => {
  it("families see the rows behind delivered windows only", async () => {
    const rosa = db.as.guardian("rosa_torres");
    expect(
      (
        await rosa.query("select id from public.window_behind where window_id = $1", [
          W("valentina", 12),
        ])
      ).length,
    ).toBe(3);
    expect(
      await rosa.query("select id from public.window_behind where window_id = $1", [
        W("valentina", CURRENT_WEEK),
      ]),
    ).toEqual([]);
    expect(
      await db.as
        .guardian("milagros_huaman")
        .query("select id from public.window_behind where window_id = $1", [W("valentina", 12)]),
    ).toEqual([]);
  });
  it("families cannot write them", async () => {
    expect(
      await db.as
        .guardian("rosa_torres")
        .query("delete from public.window_behind where window_id = $1 returning id", [
          W("valentina", 12),
        ]),
    ).toEqual([]);
  });
  it("delivered rows are locked even for the tutor", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query("delete from public.window_behind where window_id = $1", [W("valentina", 12)]),
      /window_content_locked/,
    );
  });
  it("another section's tutor cannot touch them", async () => {
    expect(
      await db.as
        .staff("diego")
        .query("update public.window_behind set text = 'X' where window_id = $1 returning id", [
          W("valentina", CURRENT_WEEK),
        ]),
    ).toEqual([]);
  });
});

describeTable("window_flags", () => {
  it("only staff of the section see the checks", async () => {
    expect(
      (
        await db.as
          .staff("lucia")
          .query("select id from public.window_flags where window_id = $1", [
            W("samuel", CURRENT_WEEK),
          ])
      ).length,
    ).toBe(1);
    expect(await db.as.staff("diego").query("select id from public.window_flags")).toEqual([]);
    expect(await db.as.guardian("rosa_torres").query("select id from public.window_flags")).toEqual(
      [],
    );
    expect(await db.as.student("mateo").query("select id from public.window_flags")).toEqual([]);
    expect(await db.as.staff("teresa").query("select id from public.window_flags")).toEqual([]);
  });
  it("a tutor cannot resolve a flag in someone else's name", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "update public.window_flags set resolved_at = now(), resolved_by = $2 where window_id = $1",
          [W("samuel", CURRENT_WEEK), SEED.staff.karen],
        ),
      DENIED,
    );
  });
  it("a flag cannot be moved onto a window of another section", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query("update public.window_flags set window_id = $2 where window_id = $1", [
          W("samuel", CURRENT_WEEK),
          W("mateo", CURRENT_WEEK),
        ]),
      DENIED,
    );
  });
});

describeTable("draft_runs", () => {
  it("only staff of the section read drafting runs", async () => {
    expect(
      (await db.as.staff("lucia").query("select id from public.draft_runs")).length,
    ).toBeGreaterThan(0);
    expect(
      await db.as
        .staff("diego")
        .query("select id from public.draft_runs where window_id = $1", [
          W("valentina", CURRENT_WEEK),
        ]),
    ).toEqual([]);
    expect(await db.as.guardian("rosa_torres").query("select id from public.draft_runs")).toEqual(
      [],
    );
  });
  it("only the system writes them", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.draft_runs (window_id, prompt_version, model, outcome) values ($1, 'x', 'x', 'listo')",
          [W("valentina", CURRENT_WEEK)],
        ),
      DENIED,
    );
  });
  it("a hard week is never drafted automatically", async () => {
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "insert into public.draft_runs (window_id, prompt_version, model, outcome) values ($1, 'x', 'x', 'listo')",
          [W("bruno", CURRENT_WEEK)],
        ),
      ),
      /dificil_no_automatic_draft/,
    );
  });
});

describeTable("captures", () => {
  it("captures never reach families, students or school-wide roles", async () => {
    expect(await db.as.guardian("rosa_torres").query("select id from public.captures")).toEqual([]);
    expect(await db.as.student("mateo").query("select id from public.captures")).toEqual([]);
    expect(await db.as.staff("teresa").query("select id from public.captures")).toEqual([]);
    expect(await db.as.staff("mariela").query("select id from public.captures")).toEqual([]);
  });
  it("the tutor sees captures of their section only", async () => {
    expect(
      (
        await db.as
          .staff("lucia")
          .query("select id from public.captures where student_id = $1", [SEED.students.valentina])
      ).length,
    ).toBe(1);
    expect(
      await db.as
        .staff("lucia")
        .query("select id from public.captures where student_id = $1", [SEED.students.thiago]),
    ).toEqual([]);
  });
  it("a teacher cannot capture for another section or in another's name", async () => {
    const insert =
      "insert into public.captures (student_id, staff_id, week_id, client_capture_id, observed_on) values ($1, $2, $3, $4, '2027-05-26')";
    await expectRefused(
      db.as
        .staff("carla")
        .query(insert, [SEED.students.valentina, SEED.staff.carla, week, "test-capture-01"]),
      DENIED,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query(insert, [SEED.students.valentina, SEED.staff.andres, week, "test-capture-02"]),
      DENIED,
    );
  });
  it("a photo needs image consent from every verified guardian", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.captures (student_id, staff_id, week_id, client_capture_id, observed_on, photo_path, photo_only_this_student) values ($1, $2, $3, 'test-capture-03', '2027-05-26', 'capturas/x.webp', true)",
          [SEED.students.camila, SEED.staff.lucia, week],
        ),
      /consent_required: imagen/,
    );
  });
});
