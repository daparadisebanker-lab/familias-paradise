import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { seed } from "@/seed";

import { freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

describe("seed", () => {
  it("is idempotent", async () => {
    expect(await seed({ driver: db.driver, media: db.media, renderMedia: false })).toEqual({
      seeded: false,
    });
  });

  it("gives the Quispe Torres children eleven delivered windows each", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ first_name: string; n: number }>(
        `select s.first_name, count(*)::int as n from public.windows w join public.students s on s.id = w.student_id
          where s.id = any($1::uuid[]) and w.status in ('entregado','abierto','respondido')
          group by s.first_name order by 1`,
        [[SEED.students.valentina, SEED.students.mateo, SEED.students.thiago]],
      ),
    );
    expect(rows).toEqual([
      { first_name: "Mateo", n: 11 },
      { first_name: "Thiago", n: 11 },
      { first_name: "Valentina", n: 11 },
    ]);
  });

  it("has sections of 15 to 20 students and one holiday week", async () => {
    const sizes = await db.system((tx) =>
      tx.query<{ n: number }>("select count(*)::int as n from public.students group by section_id"),
    );
    for (const { n } of sizes) expect(n).toBeGreaterThanOrEqual(15);
    for (const { n } of sizes) expect(n).toBeLessThanOrEqual(20);
    const holidays = await db.system((tx) =>
      tx.query("select number from public.weeks where is_holiday"),
    );
    expect(holidays).toEqual([{ number: 4 }]);
  });

  it("covers every state the screens need this week", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ status: string }>(
        "select distinct status::text from public.windows where week_id = $1",
        [SEED.week(13)],
      ),
    );
    const statuses = rows.map((r) => r.status).sort();
    for (const s of [
      "aprobado",
      "borrador",
      "capturado",
      "dificil",
      "listo",
      "marcado",
      "sin_momento",
      "transcrito",
    ]) {
      expect(statuses).toContain(s);
    }
  });

  it("never names a classmate in a delivered window", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ moment: string; student_id: string; section_id: string }>(
        `select w.moment, w.student_id, s.section_id from public.windows w join public.students s on s.id = w.student_id
          where w.status in ('entregado','abierto','respondido')`,
      ),
    );
    const roster = await db.system((tx) =>
      tx.query<{ id: string; first_name: string; section_id: string }>(
        "select id, first_name, section_id from public.students",
      ),
    );
    for (const w of rows) {
      const others = roster.filter((r) => r.section_id === w.section_id && r.id !== w.student_id);
      for (const o of others) expect(w.moment).not.toMatch(new RegExp(`\\b${o.first_name}\\b`));
    }
  });
});

describe("seed revision 2 · a full term", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());

  it("has three sections per stage, and 4.º A in Global Secondary (revision 3)", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ stage: string; n: number }>(
        "select stage::text, count(*)::int as n from public.sections group by 1 order by 1",
      ),
    );
    expect(rows).toEqual([
      { stage: "early_years", n: 3 },
      { stage: "global_primary", n: 3 },
      { stage: "global_secondary", n: 4 },
    ]);
  });

  it("gives every student but Samuel a delivered window in week 11 or 12", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ first_name: string }>(
        `select s.first_name from public.students s
          where not exists (select 1 from public.windows w join public.weeks k on k.id = w.week_id
                             where w.student_id = s.id and k.number in (11, 12)
                               and w.status in ('entregado', 'abierto', 'respondido', 'descartado'))
            and not exists (select 1 from public.week_markers m join public.weeks k on k.id = m.week_id
                             where m.student_id = s.id and k.number in (11, 12))`,
      ),
    );
    expect(rows.map((r) => r.first_name)).toEqual(["Samuel"]);
  });

  it("never repeats a moment for one student", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ n: number }>(
        `select count(*)::int as n from (
           select student_id, moment from public.windows where moment is not null
            group by 1, 2 having count(*) > 1) d`,
      ),
    );
    expect(rows[0]!.n).toBe(0);
  });

  it("keeps to the content rules in everything a family receives", async () => {
    const texts = await db.system((tx) =>
      tx.query<{ t: string }>(
        `select concat_ws(' · ', w.moment, w.question, w.question_guidance, w.context_line,
                          w.child_words, w.tutor_line) as t
           from public.windows w where w.status in ('entregado', 'abierto', 'respondido')
         union all
         select concat_ws(' · ', b.label, b.text) from public.window_behind b
         union all
         select coalesce(r.text, '') from public.replies r`,
      ),
    );
    expect(texts.length).toBeGreaterThan(1000);
    const banned =
      /cambridge|\bdios\b|iglesia|\bmisa\b|\brez[aoó]|biblia|bíblic|\bsant[oa]\b|excelente|genial|muy bien|perfect[oa]\b|\bnotas?\b|calificaci|\b\d{1,2}\/20\b|\b(A1|A2|B1|B2|C1|Starters|Movers|Flyers)\b/i;
    for (const { t } of texts) expect(t).not.toMatch(banned);
  });

  it("links what sits behind a window to that student's goal or that section's unit", async () => {
    const bad = await db.system((tx) =>
      tx.query<{ kind: string; ref: string }>(
        `select b.kind::text, b.source_ref as ref
           from public.window_behind b
           join public.windows w on w.id = b.window_id
           join public.students s on s.id = w.student_id
          where (b.source_ref like 'mapa:%' and not exists (
                   select 1 from public.mapa_goals g
                    where 'mapa:' || g.id = b.source_ref and g.student_id = s.id))
             or (b.source_ref like 'syllabus:%' and not exists (
                   select 1 from public.syllabus_units u
                    where 'syllabus:' || u.id = b.source_ref and u.section_id = s.section_id))`,
      ),
    );
    expect(bad).toEqual([]);
  });

  it("links each of Mateo's «Su círculo» rows to the goal its text is about", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ week: number; goal: string | null }>(
        `select k.number as week, g.text as goal
           from public.window_behind b
           join public.windows w on w.id = b.window_id
           join public.weeks k on k.id = w.week_id
           left join public.mapa_goals g on 'mapa:' || g.id = b.source_ref
          where w.student_id = $1 and b.kind = 'mapa' order by 1`,
        [SEED.students.mateo],
      ),
    );
    const study = "Decidir mi tiempo de estudio sin supervisión";
    expect(rows).toEqual([
      { week: 1, goal: study },
      { week: 3, goal: study },
      // «Quiere hablar en público sin leer» is not one of his recorded goals.
      { week: 8, goal: null },
      { week: 9, goal: study },
      { week: 12, goal: study },
    ]);
  });

  it("routes every hard week to Psicología", async () => {
    const rows = await db.system((tx) =>
      tx.query<{ n: number }>(
        `select count(*)::int as n from public.windows w
          where w.stage_variant = 'dificil'
            and not exists (select 1 from public.psychology_referrals r where r.window_id = w.id)`,
      ),
    );
    expect(rows[0]!.n).toBe(0);
  });
});
