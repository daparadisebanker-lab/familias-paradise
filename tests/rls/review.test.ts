import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
const insertRequest = `insert into public.review_requests (window_id, student_id, week_id, kind, requested_by)
                       values ($1, $2, $3, $4, $5) returning id`;

describeTable("review_requests", () => {
  let id: string;
  it("section staff ask for a re-record in their own name", async () => {
    const [row] = await db.as
      .staff("lucia")
      .query<{ id: string }>(insertRequest, [
        W("samuel", NOW),
        SEED.students.samuel,
        SEED.week(NOW),
        "regrabar",
        SEED.staff.lucia,
      ]);
    id = row!.id;
    // The assigned teacher of the section (Capture) reads it.
    expect(
      await db.as
        .staff("andres")
        .query("select id from public.review_requests where id = $1", [id]),
    ).toHaveLength(1);
  });
  it("outside the section nobody reads or writes them", async () => {
    for (const who of ["diego", "teresa", "mariela", "karen"]) {
      expect(await db.as.staff(who).query("select id from public.review_requests")).toEqual([]);
    }
    expect(
      await db.as.guardian("rosa_torres").query("select id from public.review_requests"),
    ).toEqual([]);
    expect(await db.as.student("mateo").query("select id from public.review_requests")).toEqual([]);
    await expectRefused(
      db.as
        .staff("diego")
        .query(insertRequest, [
          W("valentina", NOW),
          SEED.students.valentina,
          SEED.week(NOW),
          "regrabar",
          SEED.staff.diego,
        ]),
      DENIED,
    );
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query(insertRequest, [
          W("valentina", NOW),
          SEED.students.valentina,
          SEED.week(NOW),
          "regrabar",
          SEED.staff.lucia,
        ]),
      DENIED,
    );
  });
  it("nobody asks in someone else's name, and window, student and week must agree", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(insertRequest, [
          W("gael", NOW),
          SEED.students.gael,
          SEED.week(NOW),
          "revisar",
          SEED.staff.andres,
        ]),
      DENIED,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query(insertRequest, [
          W("gael", NOW),
          SEED.students.emilia,
          SEED.week(NOW),
          "revisar",
          SEED.staff.lucia,
        ]),
      /review_request_mismatch/,
    );
  });
  it("only the resolution changes, once, in the resolver's own name; never deleted", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query("update public.review_requests set note = 'otra' where id = $1", [id]),
      /review_request_immutable/,
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "update public.review_requests set resolved_at = now(), resolved_by = $2 where id = $1",
          [id, SEED.staff.andres],
        ),
      DENIED,
    );
    const outside = await db.as
      .staff("diego")
      .query(
        "update public.review_requests set resolved_at = now(), resolved_by = $2 where id = $1 returning id",
        [id, SEED.staff.diego],
      );
    expect(outside).toEqual([]);
    await db.as
      .staff("andres")
      .query(
        "update public.review_requests set resolved_at = now(), resolved_by = $2 where id = $1",
        [id, SEED.staff.andres],
      );
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "update public.review_requests set resolved_at = now(), resolved_by = $2 where id = $1",
          [id, SEED.staff.lucia],
        ),
      /already resolved/,
    );
    await expectRefused(
      db.system((tx) => tx.query("delete from public.review_requests")),
      /append_only/,
    );
  });
});

describeTable("reply_reminders", () => {
  it("only the job writes them; the section's tutor reads them; nobody else", async () => {
    const reply = await db.system((tx) =>
      tx.one<{ id: string }>("select id from public.replies where window_id = $1", [
        W("valentina", 12),
      ]),
    );
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.reply_reminders (reply_id, staff_id, channel) values ($1, $2, 'email')",
          [reply.id, SEED.staff.lucia],
        ),
      DENIED,
    );
    await db.system((tx) =>
      tx.query(
        "insert into public.reply_reminders (reply_id, staff_id, channel) values ($1, $2, 'email')",
        [reply.id, SEED.staff.lucia],
      ),
    );
    // The seed's history has reminders for replies nobody acknowledged (revision 2); each
    // tutor reads exactly those of their own section.
    const bySection = async (key: string) =>
      (
        await db.system((tx) =>
          tx.query<{ reply_id: string }>(
            `select m.reply_id from public.reply_reminders m
               join public.replies r on r.id = m.reply_id
               join public.windows w on w.id = r.window_id
               join public.students st on st.id = w.student_id
              where st.section_id = $1 order by 1`,
            [SEED.sections[key]],
          ),
        )
      ).map((r) => r.reply_id);
    const mine = await db.as
      .staff("lucia")
      .query<{ reply_id: string }>("select reply_id from public.reply_reminders order by 1");
    expect(mine.map((r) => r.reply_id)).toEqual(await bySection("4b"));
    expect(mine.map((r) => r.reply_id)).toContain(reply.id);
    const diego = await db.as
      .staff("diego")
      .query<{ reply_id: string }>("select reply_id from public.reply_reminders order by 1");
    expect(diego.map((r) => r.reply_id)).toEqual(await bySection("3a"));
    for (const who of ["rosa", "teresa", "mariela"]) {
      expect(await db.as.staff(who).query("select reply_id from public.reply_reminders")).toEqual(
        [],
      );
    }
    expect(
      await db.as.guardian("rosa_torres").query("select reply_id from public.reply_reminders"),
    ).toEqual([]);
    await expectRefused(db.as.staff("lucia").query("delete from public.reply_reminders"), DENIED);
    await expectRefused(
      db.system((tx) => tx.query("update public.reply_reminders set channel = 'whatsapp'")),
      /append_only/,
    );
  });
});

describe("app.review_late_sections (coordinator view, E4-06)", () => {
  const late = (who: string) =>
    db.as
      .staff(who)
      .query<{ section_name: string; pending: number }>(
        "select section_name, pending from app.review_late_sections($1)",
        [SEED.week(NOW)],
      );
  it("coordination sees every section with pending windows; a tutor only her own; counts only", async () => {
    const all = await late("rosa");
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
    expect(
      Object.keys(
        (
          await db.as
            .staff("rosa")
            .query("select * from app.review_late_sections($1)", [SEED.week(NOW)])
        )[0]!,
      ),
    ).not.toContain("moment");
    expect((await late("lucia")).map((r) => r.section_name)).toEqual(["4.º B"]);
  });
  it("families, students, teachers and Psicología are refused", async () => {
    await expectRefused(late("andres"), /forbidden/);
    await expectRefused(late("mariela"), /forbidden/);
    await expectRefused(
      db.as
        .guardian("rosa_torres")
        .query("select * from app.review_late_sections($1)", [SEED.week(NOW)]),
      /forbidden/,
    );
    await expectRefused(
      db.as.student("mateo").query("select * from app.review_late_sections($1)", [SEED.week(NOW)]),
      /forbidden/,
    );
  });
});
