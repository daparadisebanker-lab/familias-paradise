import { afterAll, beforeAll, expect, it } from "vitest";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import { describeTable } from "../helpers/rls";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const G = SEED.guardians;

const everyone = () => [
  db.as.guardian("rosa_torres"),
  db.as.student("mateo"),
  db.as.staff("lucia"),
  db.as.staff("rosa"),
  db.as.staff("teresa"),
  db.as.staff("mariela"),
  db.as.staff("karen"),
];

describeTable("delivery_messages", () => {
  it("no signed-in role can read, create or change delivery messages", async () => {
    await db.system((tx) =>
      tx.query(
        "insert into public.delivery_messages (guardian_id, week_id, channel, not_before, idempotency_key) values ($1, $2, 'email', now(), 'rls-test-key-0001')",
        [G.rosa_torres, SEED.week(13)],
      ),
    );
    for (const s of everyone()) {
      await expectRefused(s.query("select id from public.delivery_messages"), DENIED);
      await expectRefused(
        s.query(
          "insert into public.delivery_messages (guardian_id, week_id, channel, not_before, idempotency_key) values ($1, $2, 'email', now(), 'rls-test-key-0002')",
          [G.rosa_torres, SEED.week(13)],
        ),
        DENIED,
      );
      await expectRefused(
        s.query("update public.delivery_messages set state = 'cancelado'"),
        DENIED,
      );
    }
    await expectRefused(db.as.anon().query("select id from public.delivery_messages"), DENIED);
  });

  it("the channel helper is for the system only (it would reveal who has a phone on file)", async () => {
    for (const s of [...everyone(), db.as.anon()]) {
      await expectRefused(
        s.query("select * from app.delivery_channels($1, $2)", [
          G.jorge_quispe,
          SEED.students.valentina,
        ]),
        /permission denied/,
      );
    }
  });
});

describeTable("notification_preferences", () => {
  it("a guardian reads and writes only their own preferences", async () => {
    const rosa = db.as.guardian("rosa_torres");
    await rosa.query(
      "insert into public.notification_preferences (guardian_id, preferred_channel) values ($1, 'email')",
      [G.rosa_torres],
    );
    await db.system((tx) =>
      tx.query(
        "insert into public.notification_preferences (guardian_id, quiet_start, quiet_end) values ($1, '20:00', '08:00')",
        [G.jorge_quispe],
      ),
    );
    expect(
      (
        await rosa.query<{ guardian_id: string }>(
          "select guardian_id from public.notification_preferences",
        )
      ).map((r) => r.guardian_id),
    ).toEqual([G.rosa_torres]);
    // Not for someone else, not even in the same family.
    await expectRefused(
      rosa.query(
        "insert into public.notification_preferences (guardian_id, preferred_channel) values ($1, 'email')",
        [G.carmen_paredes],
      ),
      DENIED,
    );
    const changed = await rosa.query(
      "update public.notification_preferences set preferred_channel = 'whatsapp' where guardian_id = $1 returning guardian_id",
      [G.jorge_quispe],
    );
    expect(changed).toEqual([]);
    await expectRefused(rosa.query("delete from public.notification_preferences"), DENIED);
  });

  it("staff and students cannot read or write them; the office (admin) can read", async () => {
    for (const s of [
      db.as.staff("lucia"),
      db.as.staff("rosa"),
      db.as.staff("teresa"),
      db.as.student("mateo"),
    ]) {
      expect(await s.query("select guardian_id from public.notification_preferences")).toEqual([]);
      await expectRefused(
        s.query(
          "insert into public.notification_preferences (guardian_id, preferred_channel) values ($1, 'email')",
          [G.carmen_paredes],
        ),
        DENIED,
      );
    }
    expect(
      (await db.as.staff("karen").query("select guardian_id from public.notification_preferences"))
        .length,
    ).toBeGreaterThan(0);
    // The office reads them (support) but cannot change a family's choice: no row matches.
    expect(
      await db.as
        .staff("karen")
        .query("update public.notification_preferences set preferred_channel = null returning 1"),
    ).toEqual([]);
    await expectRefused(
      db.as.anon().query("select guardian_id from public.notification_preferences"),
      DENIED,
    );
  });
});
