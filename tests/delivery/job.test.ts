import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { exchangeAccessLink } from "@/lib/auth/links";
import { MessengerError } from "@/lib/delivery/errors";
import { deliveryJobKey } from "@/lib/delivery/job";
import { runJob } from "@/lib/jobs/run";
import { createFixtureMessenger } from "@/lib/ports/messenger";

import { expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";
import {
  approveAs,
  FRIDAY_4PM,
  makeReady,
  messages,
  outbox,
  readyAndApprove,
  run,
  scriptedMessenger,
  tokenFrom,
  windowId,
  windowStatus,
} from "./helpers";

let db: TestDb;
beforeEach(async () => {
  db = await freshDb();
});
afterEach(() => db.close());

const G = SEED.guardians;

describe("entregar-ventanas · the Friday send", () => {
  it("delivers an approved window at 4:00 p. m. to each verified guardian, with their own link", async () => {
    const id = await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    const summary = await run(db);
    // Valentina (two guardians) and Joaquín, approved by the seed on Thursday (one guardian).
    expect(summary).toMatchObject({ promoted: 2, planned: 3, sent: 3, failed: 0 });

    const sent = (await outbox(db)).filter((m) => m.payload.firstNames === "Valentina");
    expect(sent.map((m) => m.to_address).sort()).toEqual(["+51900000101", "+51900000102"]);
    for (const m of sent) {
      expect(m.channel).toBe("whatsapp");
      expect(m.payload).toMatchObject({ firstNames: "Valentina", count: "1" });
      // Nothing about the child beyond the first name.
      expect(Object.keys(m.payload).sort()).toEqual(
        ["count", "expiresOn", "firstNames", "guardianName", "url"].sort(),
      );
    }
    expect(new Set(sent.map((m) => m.payload.url)).size).toBe(2);
    expect(await windowStatus(db, id)).toBe("entregado");

    const deliveries = await db.system((tx) =>
      tx.query<{ status: string; message_id: string | null }>(
        "select status, message_id from public.deliveries where window_id = $1",
        [id],
      ),
    );
    expect(deliveries).toHaveLength(2);
    expect(deliveries.every((d) => d.status === "enviado" && d.message_id)).toBe(true);

    // Each link signs in its own guardian and lands on the window.
    const rosa = sent.find((m) => m.to_address === "+51900000101")!;
    const landed = await exchangeAccessLink(tokenFrom(rosa.payload.url!), { clock: db.clock });
    expect(landed).toEqual({ guardianId: G.rosa_torres, windowId: id });
  });

  it("sends siblings as separate windows in one message per guardian", async () => {
    await readyAndApprove(db, "valentina", "lucia");
    await readyAndApprove(db, "mateo", "rosa"); // coordinator delegated for 3.º A this week
    await readyAndApprove(db, "thiago", "carla");
    db.clock.set(FRIDAY_4PM);
    await run(db);
    const sent = await outbox(db);
    const family = sent.filter((m) => ["+51900000101", "+51900000102"].includes(m.to_address));
    expect(family).toHaveLength(2);
    for (const m of family) {
      expect(m.payload).toMatchObject({ firstNames: "Mateo, Thiago y Valentina", count: "3" });
    }
    // One link per guardian for the three windows: it lands on the family home.
    const landed = await exchangeAccessLink(tokenFrom(family[0]!.payload.url!), {
      clock: db.clock,
    });
    expect(landed.windowId).toBeNull();
    const rows = await db.system((tx) =>
      tx.query<{ n: number }>(
        "select count(distinct message_id)::int as n from public.deliveries where guardian_id = $1 and attempt = 1 and window_id = any($2::uuid[])",
        [G.rosa_torres, [windowId("valentina"), windowId("mateo"), windowId("thiago")]],
      ),
    );
    expect(rows[0]!.n).toBe(1);
  });

  it("sends nothing before the week's send time", async () => {
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set("2027-05-28T15:59:00-05:00");
    const summary = await run(db);
    expect(summary.sent).toBe(0);
    expect(await outbox(db)).toHaveLength(0);
    expect(await windowStatus(db, windowId("valentina"))).toBe("aprobado");
  });

  it("leaves unapproved windows, and windows approved after 4:00 p. m., for Monday", async () => {
    await makeReady(db, "valentina"); // listo, never approved
    db.clock.set("2027-05-28T16:30:00-05:00");
    const late = await makeReady(db, "gael");
    await approveAs(db, "lucia", late); // approved after the send time
    const summary = await run(db);
    expect(summary.sent).toBe(1); // Joaquín only
    expect(await windowStatus(db, windowId("valentina"))).toBe("listo");
    expect(await windowStatus(db, late)).toBe("aprobado");
    // Joaquín was approved on Thursday by the seed: he goes out.
    expect(await windowStatus(db, windowId("joaquin"))).toBe("entregado");
  });

  it("never delivers a window edited after its approval", async () => {
    const id = await readyAndApprove(db, "valentina", "lucia");
    await db.as
      .staff("lucia")
      .query("update public.windows set question = '¿Qué planta midió primero?' where id = $1", [
        id,
      ]);
    expect(await windowStatus(db, id)).toBe("borrador");
    db.clock.set(FRIDAY_4PM);
    await run(db);
    expect((await outbox(db)).some((m) => m.payload.firstNames === "Valentina")).toBe(false);
  });

  it("is idempotent: a second run, or a retried cron call, sends nothing again", async () => {
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    const fixture = createFixtureMessenger();
    const key = deliveryJobKey(db.clock);
    const first = await runJob("entregar-ventanas", key, async () => ({
      ...(await run(db, fixture)),
    }));
    const retried = await runJob("entregar-ventanas", key, async () => ({
      ...(await run(db, fixture)),
    }));
    expect(first.status).toBe("succeeded");
    expect(retried).toEqual({ status: "skipped", reason: "already_ran" });
    db.clock.advance(5 * 60_000);
    const later = await run(db, fixture);
    expect(later.sent).toBe(0);
    // Valentina's two guardians and Joaquín's one: one message each.
    expect(await outbox(db)).toHaveLength(3);
  });

  it("never sends twice under concurrent runs", async () => {
    await readyAndApprove(db, "valentina", "lucia");
    await readyAndApprove(db, "mateo", "rosa");
    await readyAndApprove(db, "thiago", "carla");
    db.clock.set(FRIDAY_4PM);
    const { messenger, calls } = scriptedMessenger(() => null, { delayMs: 3 });
    const results = await Promise.all([run(db, messenger), run(db, messenger), run(db, messenger)]);
    const sent = await outbox(db);
    const keys = calls.map((c) => c.idempotencyKey);
    expect(new Set(keys).size).toBe(keys.length); // the provider was never asked twice
    expect(sent.length).toBe(keys.length);
    expect(results.reduce((n, r) => n + r.sent, 0)).toBe(sent.length);
    const guardians = new Set((await messages(db)).map((m) => m.guardian_id));
    expect(sent.length).toBe(guardians.size);
  });

  it("retries WhatsApp with backoff, then falls back to e-mail after two failed attempts", async () => {
    const id = await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    const { messenger } = scriptedMessenger((input) =>
      input.channel === "whatsapp" && input.to === "+51900000101"
        ? new MessengerError("whatsapp_131000", true)
        : null,
    );
    const r1 = await run(db, messenger);
    expect(r1).toMatchObject({ failed: 1, retries: 1 });
    db.clock.set("2027-05-28T16:02:00-05:00");
    expect((await run(db, messenger)).sent + (await run(db, messenger)).failed).toBe(0);
    db.clock.set("2027-05-28T16:05:00-05:00");
    expect(await run(db, messenger)).toMatchObject({ failed: 1, fallbacks: 1 });
    db.clock.set("2027-05-28T16:06:00-05:00");
    expect((await run(db, messenger)).sent).toBe(1);

    const rosa = (await messages(db)).filter((m) => m.guardian_id === G.rosa_torres);
    expect(rosa.map((m) => `${m.channel}:${m.attempt}:${m.state}`)).toEqual([
      "whatsapp:1:fallido",
      "whatsapp:2:fallido",
      "email:1:aceptado",
    ]);
    const email = (await outbox(db)).find((m) => m.channel === "email")!;
    expect(email.to_address).toBe("rosa.torres@familias.example.com");
    expect(await windowStatus(db, id)).toBe("entregado");
  });

  it("a WhatsApp error that will not improve goes straight to e-mail", async () => {
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    const { messenger } = scriptedMessenger((input) =>
      input.channel === "whatsapp" && input.to === "+51900000101"
        ? new MessengerError("whatsapp_131026", false)
        : null,
    );
    expect(await run(db, messenger)).toMatchObject({ failed: 1, fallbacks: 1 });
    expect((await run(db, messenger)).sent).toBe(1);
    expect((await outbox(db)).filter((m) => m.channel === "email")).toHaveLength(1);
  });

  it("guardians without WhatsApp opt-in go straight to e-mail", async () => {
    const id = windowId("bruno"); // hard week: written by the tutor
    await makeReady(db, "bruno");
    await approveAs(db, "lucia", id);
    db.clock.set(FRIDAY_4PM);
    await run(db);
    const sent = (await outbox(db)).filter((m) => m.payload.firstNames === "Bruno");
    expect(sent.map((m) => `${m.channel}:${m.to_address}`).sort()).toEqual([
      "email:luis.mendoza@familias.example.com",
      "whatsapp:+51900000301",
    ]);
  });

  it("respects the guardian's preferred channel", async () => {
    await db.as
      .guardian("rosa_torres")
      .query(
        "insert into public.notification_preferences (guardian_id, preferred_channel) values ($1, 'email')",
        [G.rosa_torres],
      );
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    await run(db);
    const rosa = (await outbox(db)).filter((m) => m.payload.guardianName === "Rosa");
    expect(rosa.map((m) => m.channel)).toEqual(["email"]);
  });

  it("guardians with no channel are not sent anything and the window is reported", async () => {
    await db.system((tx) =>
      tx.query(
        "update public.guardian_contacts set whatsapp_opt_in_at = null, email = null where guardian_id = $1",
        [G.milagros_huaman],
      ),
    );
    const id = await readyAndApprove(db, "camila", "lucia");
    db.clock.set(FRIDAY_4PM);
    const summary = await run(db);
    expect(summary.sinCanal).toBeGreaterThanOrEqual(1);
    expect((await outbox(db)).some((m) => m.payload.firstNames === "Camila")).toBe(false);
    // Her only verified guardian cannot be reached.
    expect(await windowStatus(db, id)).toBe("fallido");
  });

  it("holds messages during quiet hours", async () => {
    await db.as
      .guardian("rosa_torres")
      .query(
        "insert into public.notification_preferences (guardian_id, quiet_start, quiet_end) values ($1, '15:00', '18:00')",
        [G.rosa_torres],
      );
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    await run(db);
    const first = (await outbox(db)).map((m) => m.to_address);
    expect(first).toContain("+51900000102");
    expect(first).not.toContain("+51900000101");
    db.clock.set("2027-05-28T18:00:00-05:00");
    await run(db);
    expect((await outbox(db)).map((m) => m.to_address)).toContain("+51900000101");
  });

  it("a window edited between planning and sending is cancelled, not sent", async () => {
    const id = await makeReady(db, "gael");
    const { guardian_id: guardian } = await db.system((tx) =>
      tx.one<{ guardian_id: string }>(
        "select guardian_id from public.guardian_students where student_id = $1",
        [SEED.students.gael],
      ),
    );
    await db.system((tx) =>
      tx.query(
        "insert into public.notification_preferences (guardian_id, quiet_start, quiet_end) values ($1, '15:00', '18:00')",
        [guardian],
      ),
    );
    await approveAs(db, "lucia", id);
    db.clock.set(FRIDAY_4PM);
    await run(db); // planned for 6:00 p. m. (quiet hours), not sent
    expect(await windowStatus(db, id)).toBe("programado");
    await db.as
      .staff("lucia")
      .query(
        "update public.windows set moment = 'Terminó la maqueta y explicó dónde se condensa el agua.' where id = $1",
        [id],
      );
    expect(await windowStatus(db, id)).toBe("borrador");
    db.clock.set("2027-05-28T18:00:00-05:00");
    const summary = await run(db);
    expect(summary.cancelled).toBe(1);
    expect((await outbox(db)).some((m) => m.payload.firstNames === "Gael")).toBe(false);
  });

  it("a guardian whose link the office revoked while the message waited is not told the child's name", async () => {
    await db.as
      .guardian("rosa_torres")
      .query(
        "insert into public.notification_preferences (guardian_id, quiet_start, quiet_end) values ($1, '15:00', '18:00')",
        [G.rosa_torres],
      );
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    await run(db); // Rosa's message waits for 6:00 p. m. (quiet hours)
    await db.system((tx) =>
      tx.query(
        "update public.guardian_students set revoked_at = now() where guardian_id = $1 and student_id = $2",
        [G.rosa_torres, SEED.students.valentina],
      ),
    );
    db.clock.set("2027-05-28T18:00:00-05:00");
    const summary = await run(db);
    expect(summary.cancelled).toBe(1);
    expect((await outbox(db)).map((m) => m.to_address)).not.toContain("+51900000101");
  });

  it("never re-sends a message whose outcome is uncertain", async () => {
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    const { messenger, calls } = scriptedMessenger((input) =>
      input.to === "+51900000101" ? new MessengerError("whatsapp_network", false, true) : null,
    );
    expect((await run(db, messenger)).uncertain).toBe(1);
    db.clock.set("2027-05-28T20:00:00-05:00");
    await run(db, messenger);
    expect(calls.filter((c) => c.to === "+51900000101")).toHaveLength(1);
    const rosa = (await messages(db)).filter((m) => m.guardian_id === G.rosa_torres);
    expect(rosa.map((m) => m.state)).toEqual(["incierto"]);
  });

  it("a message stuck in sending (crash) becomes uncertain and is never re-sent", async () => {
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set("2027-05-28T21:30:00-05:00"); // quiet hours: plan only
    await run(db);
    const [m] = await messages(db);
    // Simulate a process that claimed the message and died before sending.
    await db.system((tx) =>
      tx.query(
        "update public.delivery_messages set state = 'enviando', claimed_at = $2 where id = $1",
        [m!.id, db.clock.now()],
      ),
    );
    db.clock.set("2027-05-29T08:00:00-05:00");
    const summary = await run(db);
    expect(summary.uncertain).toBe(1);
    const after = (await messages(db)).find((x) => x.id === m!.id)!;
    expect(after.state).toBe("incierto");
    expect(
      (await outbox(db)).filter((o) => o.idempotency_key.includes(m!.guardian_id)),
    ).toHaveLength(0);
  });

  it("never runs in a holiday week", async () => {
    db.clock.set("2027-03-26T16:00:00-05:00"); // Friday of week 4, a holiday week
    const summary = await run(db);
    expect(summary.holidayWeek).toBe(true);
    expect(summary.planned).toBe(0);
  });
});

describe("the database refuses to deliver what was not approved", () => {
  it("an unapproved window cannot be scheduled, delivered or given a delivery row", async () => {
    const id = await makeReady(db, "valentina");
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.windows set status = 'aprobado' where id = $1", [id]),
      ),
      /approval_required/,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.windows set status = 'entregado' where id = $1", [id]),
      ),
      /invalid_transition/,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "insert into public.deliveries (window_id, guardian_id, channel, status) values ($1, $2, 'email', 'enviado')",
          [id, G.rosa_torres],
        ),
      ),
      /delivery_not_scheduled/,
    );
  });

  it("an edit after approval cannot be delivered, even in the same statement", async () => {
    const id = await readyAndApprove(db, "valentina", "lucia");
    await db.system((tx) =>
      tx.query(
        "update public.windows set status = 'programado', scheduled_for = now() where id = $1",
        [id],
      ),
    );
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "update public.windows set status = 'entregado', question = '¿Otra pregunta?' where id = $1",
          [id],
        ),
      ),
      /approval_required/,
    );
  });

  it("a message enters 'enviando' only once and is never deleted", async () => {
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    await run(db);
    const [m] = await messages(db);
    expect(m!.state).toBe("aceptado");
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.delivery_messages set state = 'enviando' where id = $1", [m!.id]),
      ),
      /delivery_message_invalid_transition/,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.delivery_messages set state = 'pendiente' where id = $1", [m!.id]),
      ),
      /delivery_message_invalid_transition/,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query("update public.delivery_messages set attempt = 9 where id = $1", [m!.id]),
      ),
      /delivery_message_identity_immutable/,
    );
    await expectRefused(
      db.system((tx) => tx.query("delete from public.delivery_messages where id = $1", [m!.id])),
      /append_only/,
    );
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "insert into public.delivery_messages (guardian_id, week_id, channel, not_before, idempotency_key, state) values ($1, $2, 'email', now(), 'x-test-key-1', 'aceptado')",
          [G.rosa_torres, SEED.week(13)],
        ),
      ),
      /delivery_message_initial_state/,
    );
  });
});
