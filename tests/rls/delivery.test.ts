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
// notification_preferences: one table (0100), tested in tests/rls/account.test.ts.
