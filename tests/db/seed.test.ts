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
