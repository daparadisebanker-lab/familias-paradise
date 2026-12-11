import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const W12 = SEED.week(12);

describeTable("coordinator_stages", () => {
  it("coordination, leadership and the office read the assignments; teachers and families do not", async () => {
    for (const key of ["rosa", "teresa", "karen"]) {
      expect(
        (await db.as.staff(key).query("select stage from public.coordinator_stages")).length,
      ).toBe(2);
    }
    for (const key of ["lucia", "diego", "andres", "mariela"]) {
      expect(await db.as.staff(key).query("select stage from public.coordinator_stages")).toEqual(
        [],
      );
    }
    expect(
      await db.as.guardian("rosa_torres").query("select stage from public.coordinator_stages"),
    ).toEqual([]);
    expect(
      await db.as.student("mateo").query("select stage from public.coordinator_stages"),
    ).toEqual([]);
  });
  it("only the office assigns a stage, only to a coordinator, in its own name", async () => {
    await expectRefused(
      db.as
        .staff("rosa")
        .query(
          "insert into public.coordinator_stages (staff_id, stage, granted_by) values ($1, 'early_years', $1)",
          [SEED.staff.rosa],
        ),
      DENIED,
    );
    await expectRefused(
      db.as
        .staff("karen")
        .query(
          "insert into public.coordinator_stages (staff_id, stage, granted_by) values ($1, 'early_years', $2)",
          [SEED.staff.teresa, SEED.staff.karen],
        ),
      DENIED,
    );
    await db.as
      .staff("karen")
      .query(
        "insert into public.coordinator_stages (staff_id, stage, granted_by) values ($1, 'early_years', $2)",
        [SEED.staff.rosa, SEED.staff.karen],
      );
    expect(
      await db.as
        .staff("karen")
        .query(
          "update public.coordinator_stages set ended_at = now() where stage = 'early_years' returning stage",
        ),
    ).toHaveLength(1);
    await expectRefused(
      db.as.staff("karen").query("delete from public.coordinator_stages"),
      DENIED,
    );
  });
});

describe("insights functions · who may call them", () => {
  const calls = [
    ["insights_rows", "select * from app.insights_rows(array[$1]::uuid[])"],
    ["insights_trend", "select * from app.insights_trend($1)"],
    ["insights_equity", "select * from app.insights_equity($1)"],
    ["insights_equity_names", "select * from app.insights_equity_names($1)"],
  ] as const;

  it("teachers, tutors, psychology, the office, families and students are refused", async () => {
    const people = [
      db.as.staff("lucia"),
      db.as.staff("diego"),
      db.as.staff("andres"),
      db.as.staff("mariela"),
      db.as.staff("karen"),
      db.as.guardian("rosa_torres"),
      db.as.student("mateo"),
    ];
    for (const p of people) {
      for (const [, sql] of calls) await expectRefused(p.query(sql, [W12]), /forbidden/);
      await expectRefused(
        p.query("select * from app.insights_cost(now() - interval '1 year', now())"),
        /forbidden/,
      );
    }
  });
  it("anon cannot reach any of them", async () => {
    for (const [, sql] of calls) await expectRefused(db.as.anon().query(sql, [W12]), DENIED);
  });
  it("the internal gap function is closed to every signed-in person", async () => {
    for (const p of [db.as.staff("teresa"), db.as.staff("rosa"), db.as.staff("lucia")]) {
      await expectRefused(p.query("select * from app.insights_gaps($1, 2)", [W12]), DENIED);
    }
  });
  it("leadership sees every stage; a coordinator only the stages assigned to them", async () => {
    const all = await db.as
      .staff("teresa")
      .query<{ section_name: string }>(
        "select section_name from app.insights_rows(array[$1]::uuid[])",
        [W12],
      );
    expect(all.map((r) => r.section_name).sort()).toEqual([
      "1.º A",
      "2.º A",
      "3.º A",
      "4.º A",
      "4.º B",
      "5.º B",
      "6.º A",
      "Sala de 3 años",
      "Sala de 4 años",
      "Sala de 5 años",
    ]);
    const rosa = await db.as
      .staff("rosa")
      .query<{ stage: string }>(
        "select stage::text as stage from app.insights_rows(array[$1]::uuid[])",
        [W12],
      );
    expect([...new Set(rosa.map((r) => r.stage))].sort()).toEqual([
      "global_primary",
      "global_secondary",
    ]);
    expect(rosa).toHaveLength(7);
    const eq = await db.as
      .staff("rosa")
      .query<{ stage: string }>("select stage::text as stage from app.insights_equity($1)", [W12]);
    expect(eq.every((r) => r.stage !== "early_years")).toBe(true);
  });
  it("no insights function returns a content field", async () => {
    const forbidden =
      /^(moment|child_words|question|tutor_line|context_line|text|display_name|student_id|first_name|last_name)$|transcript|guardian|phone|email|audio|photo/;
    const cols = await db.system((tx) =>
      tx.query<{ fn: string; col: string }>(
        `select p.proname as fn, unnest(p.proargnames) as col
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'app' and p.proname in ('insights_rows', 'insights_trend', 'insights_equity', 'insights_cost')`,
      ),
    );
    expect(cols.length).toBeGreaterThan(20);
    expect(cols.filter((c) => forbidden.test(c.col))).toEqual([]);
  });
});

describe("equity names", () => {
  it("a coordinator sees the names of their stages, first name and initial only", async () => {
    const rows = await db.as
      .staff("rosa")
      .query<{ display_name: string; section_name: string; weeks_without: number }>(
        "select display_name, section_name, weeks_without from app.insights_equity_names($1)",
        [W12],
      );
    expect(rows).toEqual([{ display_name: "Samuel T.", section_name: "4.º B", weeks_without: 11 }]);
  });
  it("a coordinator without that stage sees no names for it", async () => {
    await db.system((tx) =>
      tx.query(
        "update public.coordinator_stages set ended_at = now() where stage = 'global_primary'",
      ),
    );
    expect(
      await db.as.staff("rosa").query("select * from app.insights_equity_names($1)", [W12]),
    ).toEqual([]);
    await db.system((tx) =>
      tx.query(
        "update public.coordinator_stages set ended_at = null where stage = 'global_primary'",
      ),
    );
  });
  it("leadership gets counts, never names", async () => {
    await expectRefused(
      db.as.staff("teresa").query("select * from app.insights_equity_names($1)", [W12]),
      /forbidden/,
    );
    const counts = await db.as
      .staff("teresa")
      .query<{ section_name: string; students: number }>(
        "select section_name, students from app.insights_equity($1) where students > 0",
        [W12],
      );
    expect(counts).toEqual([{ section_name: "4.º B", students: 1 }]);
    const legacy = await db.as
      .staff("teresa")
      .query<{ student_id: string | null; display_name: string | null }>(
        "select student_id, display_name from app.equity_gaps($1)",
        [W12],
      );
    expect(legacy).toEqual([{ student_id: null, display_name: null }]);
  });
  it("a tutor keeps the names of their own section in app.equity_gaps", async () => {
    const rows = await db.as
      .staff("lucia")
      .query<{ display_name: string }>("select display_name from app.equity_gaps($1)", [W12]);
    expect(rows.map((r) => r.display_name)).toEqual(["Samuel T."]);
    expect(await db.as.staff("diego").query("select * from app.equity_gaps($1)", [W12])).toEqual(
      [],
    );
  });
});
