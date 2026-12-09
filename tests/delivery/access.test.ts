import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AuthError } from "@/lib/auth/errors";
import { exchangeAccessLink, issueAccessLink } from "@/lib/auth/links";
import { inspectAccessLink, markWindowOpened, reissueAccessLink } from "@/lib/delivery/access";
import { deliveryIssues } from "@/lib/delivery/issues";
import { applyProviderStatus } from "@/lib/delivery/status";
import { createFixtureMessenger } from "@/lib/ports/messenger";

import { freshDb, SEED, type TestDb } from "../helpers/db";
import {
  APP_URL,
  FRIDAY_4PM,
  messages,
  outbox,
  readyAndApprove,
  run,
  scriptedMessenger,
  tokenFrom,
  windowStatus,
} from "./helpers";
import { MessengerError } from "@/lib/delivery/errors";

let db: TestDb;
beforeEach(async () => {
  db = await freshDb();
});
afterEach(() => db.close());

const G = SEED.guardians;
const deps = () => ({ clock: db.clock, messenger: createFixtureMessenger(), appUrl: APP_URL });

async function fridayLinks() {
  const id = await readyAndApprove(db, "valentina", "lucia");
  db.clock.set(FRIDAY_4PM);
  await run(db);
  const sent = (await outbox(db)).filter((m) => m.payload.firstNames === "Valentina");
  const byPhone = Object.fromEntries(sent.map((m) => [m.to_address, tokenFrom(m.payload.url!)]));
  return { id, rosa: byPhone["+51900000101"]!, jorge: byPhone["+51900000102"]! };
}

describe("personal links (E5-04)", () => {
  it("looking at a link never spends it (link-preview bots)", async () => {
    const { rosa } = await fridayLinks();
    for (let i = 0; i < 3; i += 1) {
      expect((await inspectAccessLink(rosa, db.clock.now())).kind).toBe("valid");
    }
    await exchangeAccessLink(rosa, { clock: db.clock });
    expect((await inspectAccessLink(rosa, db.clock.now())).kind).toBe("used");
  });

  it("a link only ever signs in its own guardian", async () => {
    const { rosa, jorge } = await fridayLinks();
    expect((await exchangeAccessLink(rosa, { clock: db.clock })).guardianId).toBe(G.rosa_torres);
    expect((await exchangeAccessLink(jorge, { clock: db.clock })).guardianId).toBe(G.jorge_quispe);
  });

  it("expires, and the state says so without revealing anything", async () => {
    const { rosa } = await fridayLinks();
    db.clock.advance(8 * 86_400_000);
    const state = await inspectAccessLink(rosa, db.clock.now());
    expect(state.kind).toBe("expired");
    expect((await inspectAccessLink("x".repeat(43), db.clock.now())).kind).toBe("invalid");
    expect((await inspectAccessLink("../etc", db.clock.now())).kind).toBe("invalid");
  });

  it("re-sends a new link to the channel on file, never elsewhere, with a daily limit", async () => {
    const { rosa, id } = await fridayLinks();
    db.clock.advance(8 * 86_400_000);
    const first = await reissueAccessLink(rosa, deps());
    expect(first).toMatchObject({ status: "sent", channel: "whatsapp" });
    const resent = await outbox(db, "enlace_acceso");
    expect(resent).toHaveLength(1);
    expect(resent[0]!.to_address).toBe("+51900000101");
    // The new link lands on the same window.
    const landed = await exchangeAccessLink(tokenFrom(resent[0]!.payload.url!), {
      clock: db.clock,
    });
    expect(landed).toEqual({ guardianId: G.rosa_torres, windowId: id });

    expect((await reissueAccessLink(rosa, deps())).status).toBe("sent");
    expect((await reissueAccessLink(rosa, deps())).status).toBe("sent");
    expect((await reissueAccessLink(rosa, deps())).status).toBe("rate_limited");
    expect(await outbox(db, "enlace_acceso")).toHaveLength(3);
  });

  it("does not re-send a link that still works, or one that never existed", async () => {
    const { rosa } = await fridayLinks();
    expect((await reissueAccessLink(rosa, deps())).status).toBe("still_valid");
    expect((await reissueAccessLink("A".repeat(43), deps())).status).toBe("invalid");
  });

  it("a guardian not yet verified by the office gets no session from a link", async () => {
    const link = await issueAccessLink({ guardianId: G.pedro_ramos! }, { clock: db.clock });
    expect((await inspectAccessLink(link.token, db.clock.now())).kind).toBe("not_verified");
    await expect(exchangeAccessLink(link.token, { clock: db.clock })).rejects.toBeInstanceOf(
      AuthError,
    );
  });

  it("records the first open only, and only for the guardian's own children (E5-06)", async () => {
    const { id } = await fridayLinks();
    const rosa = db.actors.guardian("rosa_torres");
    expect(await markWindowOpened(rosa, id)).toBe(true);
    const first = await db.system((tx) =>
      tx.one<{ opened_at: Date }>("select opened_at from public.windows where id = $1", [id]),
    );
    db.clock.advance(3_600_000);
    expect(await markWindowOpened(db.actors.guardian("jorge_quispe"), id)).toBe(true);
    const again = await db.system((tx) =>
      tx.one<{ opened_at: Date }>("select opened_at from public.windows where id = $1", [id]),
    );
    expect(again.opened_at.getTime()).toBe(first.opened_at.getTime());
    expect(await markWindowOpened(db.actors.guardian("carmen_paredes"), id)).toBe(false);
    expect(await windowStatus(db, id)).toBe("abierto");
  });
});

describe("delivery issues for the tutor and the office (E5-08)", () => {
  async function arrangeProblems() {
    await db.system((tx) =>
      tx.query(
        "update public.guardian_contacts set whatsapp_opt_in_at = null, email = null where guardian_id = $1",
        [G.milagros_huaman],
      ),
    );
    await readyAndApprove(db, "camila", "lucia");
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    const { messenger } = scriptedMessenger((input) =>
      input.to === "+51900000102" ? new MessengerError("whatsapp_131000", true) : null,
    );
    await run(db, messenger);
  }

  it("lists 'sin canal' and retries to the tutor of the section and to the office", async () => {
    await arrangeProblems();
    const week = SEED.week(13);
    for (const who of ["lucia", "karen", "rosa"] as const) {
      const issues = await deliveryIssues(db.actors.staff(who), week);
      const kinds = issues.map((i) => `${i.studentFirstName}:${i.issue}`).sort();
      expect(kinds).toEqual(["Camila:sin_canal", "Valentina:reintentando"]);
    }
  });

  it("other tutors see nothing of another section; families and leadership are refused", async () => {
    await arrangeProblems();
    const week = SEED.week(13);
    expect(await deliveryIssues(db.actors.staff("diego"), week)).toEqual([]);
    for (const actor of [
      db.actors.guardian("rosa_torres"),
      db.actors.staff("teresa"),
      db.actors.staff("mariela"),
      db.actors.student("mateo"),
      db.actors.anon,
    ]) {
      await expect(deliveryIssues(actor, week)).rejects.toThrow();
    }
  });

  it("an exhausted guardian is reported as 'fallido'", async () => {
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    await db.system((tx) =>
      tx.query("update public.guardian_contacts set email = null where guardian_id = $1", [
        G.jorge_quispe,
      ]),
    );
    const { messenger } = scriptedMessenger((input) =>
      input.to === "+51900000102" ? new MessengerError("whatsapp_131026", false) : null,
    );
    await run(db, messenger);
    const issues = await deliveryIssues(db.actors.staff("lucia"), SEED.week(13));
    expect(issues).toEqual([
      expect.objectContaining({
        guardianId: G.jorge_quispe,
        issue: "fallido",
        errorCode: "whatsapp_131026",
      }),
    ]);
  });
});

describe("provider receipts", () => {
  it("delivered moves a message forward; late or repeated receipts never move it back", async () => {
    await fridayLinks();
    const [m] = await messages(db);
    const providerId = await db.system((tx) =>
      tx.one<{ provider_id: string }>(
        "select provider_id from public.delivery_messages where id = $1",
        [m!.id],
      ),
    );
    const at = db.clock.now();
    expect(
      await applyProviderStatus({ providerId: providerId.provider_id, status: "delivered", at }),
    ).toBe("applied");
    expect(
      await applyProviderStatus({ providerId: providerId.provider_id, status: "sent", at }),
    ).toBe("ignored");
    expect(
      await applyProviderStatus({ providerId: providerId.provider_id, status: "failed", at }),
    ).toBe("ignored");
    expect(
      await applyProviderStatus({ providerId: "wamid.unknown", status: "delivered", at }),
    ).toBe("unknown_message");
    const after = (await messages(db)).find((x) => x.id === m!.id)!;
    expect(after.state).toBe("entregado");
    const d = await db.system((tx) =>
      tx.query<{ status: string }>("select status from public.deliveries where message_id = $1", [
        m!.id,
      ]),
    );
    expect(d.every((r) => r.status === "entregado")).toBe(true);
  });

  it("a failure receipt after acceptance plans the fallback", async () => {
    await fridayLinks();
    const rosa = (await messages(db)).find((m) => m.guardian_id === G.rosa_torres)!;
    const { provider_id } = await db.system((tx) =>
      tx.one<{ provider_id: string }>(
        "select provider_id from public.delivery_messages where id = $1",
        [rosa.id],
      ),
    );
    await applyProviderStatus({
      providerId: provider_id,
      status: "failed",
      at: db.clock.now(),
      errorCode: "whatsapp_131026",
      retryable: false,
    });
    const after = (await messages(db)).filter((m) => m.guardian_id === G.rosa_torres);
    expect(after.map((m) => `${m.channel}:${m.state}`)).toEqual([
      "whatsapp:fallido",
      "email:pendiente",
    ]);
  });

  it("an uncertain message is resolved by a receipt that carries our key", async () => {
    const id = await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    const { messenger } = scriptedMessenger(
      () => new MessengerError("whatsapp_network", false, true),
    );
    await run(db, messenger);
    expect(await windowStatus(db, id)).toBe("programado");
    const m = (await messages(db)).find((x) => x.guardian_id === G.rosa_torres)!;
    const { idempotency_key } = await db.system((tx) =>
      tx.one<{ idempotency_key: string }>(
        "select idempotency_key from public.delivery_messages where id = $1",
        [m.id],
      ),
    );
    expect(
      await applyProviderStatus({
        providerId: "wamid.HBgL",
        status: "delivered",
        at: db.clock.now(),
        reference: idempotency_key,
      }),
    ).toBe("applied");
    expect(await windowStatus(db, id)).toBe("entregado");
  });
});
