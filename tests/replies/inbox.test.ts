import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Actor } from "@/lib/db";
import { JOBS } from "@/lib/jobs";
import { runJob } from "@/lib/jobs/run";
import { createConversationRequest } from "@/lib/family/replies";
import { acknowledgeConversation, acknowledgeReply, loadInbox } from "@/lib/replies/inbox";
import { REPLY_REMINDER_JOB, replyReminderKey, sendReplyReminders } from "@/lib/replies/reminders";

import { freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

type Staff = Actor & { kind: "staff" };
const staff = (key: string) => db.actors.staff(key) as Staff;
// The week-12 voice reply arrived Fri 21 may, 9:00 p. m. (seed: send + 5 h).
const SATURDAY_NOON = new Date("2027-05-22T12:00:00-05:00");
const SATURDAY_6PM = new Date("2027-05-22T18:00:00-05:00");

describe("tutor inbox (E7-03)", () => {
  it("the tutor sees her section's waiting reply with transcript and a signed audio URL", async () => {
    const inbox = await loadInbox(staff("lucia"), SATURDAY_NOON);
    const voice = inbox.waiting.find((r) => r.audio);
    expect(voice?.studentName).toBe("Valentina Q.");
    expect(voice?.transcript).toBeTruthy();
    expect(voice?.audio?.url).toMatch(/^\/media\/seed\/respuestas\/.+\?exp=\d+&sig=[0-9a-f]{64}$/);
    expect(voice?.promise.kind).toBe("on_time");
    expect(inbox.acknowledged.length).toBeGreaterThan(0);
  });
  it("no other tutor, coordinator or leadership sees it", async () => {
    for (const who of ["diego", "rosa", "teresa", "mariela"]) {
      const inbox = await loadInbox(staff(who), SATURDAY_NOON);
      expect(
        inbox.waiting.concat(inbox.acknowledged).some((r) => r.studentName === "Valentina Q."),
      ).toBe(false);
    }
  });
  it("only section staff acknowledge, once, in their own name", async () => {
    const [reply] = (await loadInbox(staff("lucia"), SATURDAY_NOON)).waiting;
    await expect(
      acknowledgeReply(staff("diego"), { replyId: reply!.id }, SATURDAY_NOON),
    ).rejects.toThrow(/not_found/);
    expect(await acknowledgeReply(staff("lucia"), { replyId: reply!.id }, SATURDAY_NOON)).toEqual({
      acknowledged: true,
    });
    expect(await acknowledgeReply(staff("lucia"), { replyId: reply!.id }, SATURDAY_NOON)).toEqual({
      acknowledged: false,
    });
    const row = await db.system((tx) =>
      tx.one<{ acknowledged_by: string; text: string | null }>(
        "select acknowledged_by, text from public.replies where id = $1",
        [reply!.id],
      ),
    );
    expect(row.acknowledged_by).toBe(SEED.staff.lucia);
  });
});

describe("conversation requests reach the tutor's inbox (E6-04, E6-10)", () => {
  it("a guardian's request shows for the section's tutor only, who takes it up once", async () => {
    const windowId = SEED.window("valentina", 12);
    expect(
      await createConversationRequest(db.actors.guardian("rosa_torres"), windowId, "conversacion"),
    ).toBe(true);
    const inbox = await loadInbox(staff("lucia"), SATURDAY_NOON);
    const talk = inbox.conversations.waiting.find((c) => c.windowId === windowId);
    expect(talk).toMatchObject({
      kind: "conversacion",
      studentName: "Valentina Q.",
      acknowledgedAt: null,
    });
    expect(talk!.guardianName).toBeTruthy();

    for (const who of ["diego", "teresa", "mariela"]) {
      const other = await loadInbox(staff(who), SATURDAY_NOON);
      expect(other.conversations.waiting.some((c) => c.id === talk!.id)).toBe(false);
      await expect(
        acknowledgeConversation(staff(who), { requestId: talk!.id }, SATURDAY_NOON),
      ).rejects.toThrow(/not_found/);
    }
    expect(
      await acknowledgeConversation(staff("lucia"), { requestId: talk!.id }, SATURDAY_NOON),
    ).toEqual({ acknowledged: true });
    expect(
      await acknowledgeConversation(staff("lucia"), { requestId: talk!.id }, SATURDAY_6PM),
    ).toEqual({ acknowledged: false });
    const after = await loadInbox(staff("lucia"), SATURDAY_6PM);
    expect(after.conversations.waiting.some((c) => c.id === talk!.id)).toBe(false);
    expect(after.conversations.acknowledged.find((c) => c.id === talk!.id)?.acknowledgedAt).toBe(
      SATURDAY_NOON.toISOString(),
    );
  });
});

describe("24 h reminder job (E7-04)", () => {
  it("is registered and reminds the tutor once per reply, through the Messenger, without content", async () => {
    expect(Object.hasOwn(JOBS, REPLY_REMINDER_JOB)).toBe(true);
    // A fresh reply from Bruno's mother on his delivered week-12 window.
    await db.system((tx) =>
      tx.query(
        "insert into public.replies (window_id, guardian_id, text, created_at) values ($1, $2, $3, $4)",
        [
          SEED.window("bruno", 12),
          SEED.guardians.carmen_paredes,
          "Gracias por contarnos.",
          "2027-05-22T00:00:00-05:00",
        ],
      ),
    );
    db.clock.set(SATURDAY_6PM);
    const first = await runJob(REPLY_REMINDER_JOB, replyReminderKey(db.clock), () =>
      sendReplyReminders(db.clock),
    );
    expect(first).toMatchObject({ status: "succeeded", detail: { tutors: 1 } });
    const again = await runJob(REPLY_REMINDER_JOB, replyReminderKey(db.clock), () =>
      sendReplyReminders(db.clock),
    );
    expect(again).toEqual({ status: "skipped", reason: "already_ran" });
    // An hour later the same reply is not reminded twice.
    db.clock.advance(3_600_000);
    const later = await sendReplyReminders(db.clock);
    expect(later).toMatchObject({ replies: 0, tutors: 0 });
    const out = await db.system((tx) =>
      tx.query<{ to_address: string; payload: Record<string, string> }>(
        "select to_address, payload from public.outbox where template = 'respuesta_pendiente'",
      ),
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.to_address).toBe("lucia.medina@docentes.example.com");
    expect(Object.keys(out[0]!.payload).sort()).toEqual(["count", "url"]);
    const inbox = await loadInbox(staff("lucia"), db.clock.now());
    expect(inbox.waiting.find((r) => r.studentName === "Bruno M.")?.reminderSentAt).toBeTruthy();
  });
});
