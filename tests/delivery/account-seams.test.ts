import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { savePreferences } from "@/lib/consent/account";
import { revokeConsent, type GuardianActor } from "@/lib/consent/service";
import { deliveryIssues, recentDeliveryIssues } from "@/lib/delivery/issues";

import { freshDb, SEED, type TestDb } from "../helpers/db";
import { FRIDAY_4PM, outbox, readyAndApprove, run, windowStatus } from "./helpers";

/**
 * The account area (/cuenta) and the delivery job share one notification_preferences row
 * and one `datos` consent rule. What the guardian sets in their account is what the job does.
 */
let db: TestDb;
beforeEach(async () => {
  db = await freshDb();
});
afterEach(() => db.close());

const guardian = (k: string) => db.actors.guardian(k) as GuardianActor;
const NOW = new Date("2027-05-27T10:00:00-05:00");

describe("/cuenta drives the delivery job", () => {
  it("channel and quiet hours saved in the account are obeyed on Friday", async () => {
    // Rosa: e-mail, and no messages 15:00–18:00. Jorge keeps the defaults.
    await savePreferences(guardian("rosa_torres"), {
      channel: "email",
      quietStart: "15:00",
      quietEnd: "18:00",
    });
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    await run(db);
    let sent = (await outbox(db)).filter((m) => m.payload.firstNames === "Valentina");
    expect(sent.map((m) => m.payload.guardianName)).toEqual(["Jorge"]);
    expect(sent[0]?.channel).toBe("whatsapp");

    db.clock.set("2027-05-28T18:00:00-05:00");
    await run(db);
    sent = (await outbox(db)).filter((m) => m.payload.firstNames === "Valentina");
    const rosa = sent.filter((m) => m.payload.guardianName === "Rosa");
    expect(rosa).toHaveLength(1);
    expect(rosa[0]?.channel).toBe("email");
  });

  it("choosing WhatsApp in the account records the opt-in the job needs", async () => {
    await db.system((tx) =>
      tx.query(
        "update public.guardian_contacts set whatsapp_opt_in_at = null where guardian_id = $1",
        [SEED.guardians.rosa_torres],
      ),
    );
    await savePreferences(guardian("rosa_torres"), {
      channel: "whatsapp",
      quietStart: "21:00",
      quietEnd: "07:00",
    });
    await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    await run(db);
    const rosa = (await outbox(db)).filter(
      (m) => m.payload.firstNames === "Valentina" && m.payload.guardianName === "Rosa",
    );
    expect(rosa.map((m) => m.channel)).toEqual(["whatsapp"]);
  });

  it("a guardian without the datos consent gets nothing, the others still do, the tutor sees why", async () => {
    await revokeConsent(guardian("rosa_torres"), SEED.students.valentina!, "datos", NOW);
    const id = await readyAndApprove(db, "valentina", "lucia");
    db.clock.set(FRIDAY_4PM);
    const summary = await run(db);
    expect(summary.sinAutorizacion).toBe(1);
    const sent = (await outbox(db)).filter((m) => m.payload.firstNames === "Valentina");
    expect(sent.map((m) => m.payload.guardianName)).toEqual(["Jorge"]);
    expect(await windowStatus(db, id)).toBe("entregado");
    const issues = await deliveryIssues(db.actors.staff("lucia"), SEED.week(13)!);
    expect(issues.filter((i) => i.windowId === id).map((i) => [i.guardianName, i.issue])).toEqual([
      ["Rosa Torres Mamani", "sin_autorizacion"],
    ]);
    // The office's Envíos page and Pendientes read the same list.
    const office = await recentDeliveryIssues(db.actors.staff("karen"), db.clock.now());
    expect(
      office.filter((i) => i.windowId === id).map((i) => [i.guardianName, i.issue, i.weekNumber]),
    ).toEqual([["Rosa Torres Mamani", "sin_autorizacion", 13]]);
  });
});
