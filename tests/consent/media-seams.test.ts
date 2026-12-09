import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { StaffActor } from "@/lib/auth/guards";
import { loadCaptureScreen } from "@/lib/capture/screen";
import { recordConsentAnswers, revokeConsent, type GuardianActor } from "@/lib/consent/service";
import { loadWindow, loadWindowMediaPath } from "@/lib/family/queries";

import { freshDb, SEED, type TestDb } from "../helpers/db";

/**
 * Consent → media, through the paths the app uses (the family window page, the media
 * route's read, the capture screen), not just the SQL function: a revocation takes effect
 * on the next request, everywhere.
 */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const guardian = (key: string) => db.actors.guardian(key) as GuardianActor;
const now = () => db.clock.now();

describe("consent revocation reaches every media path", () => {
  it("image: the photo leaves the family page and its URL stops serving; capture offers no photo", async () => {
    const win = await db.system((tx) =>
      tx.one<{ id: string }>(
        `select w.id from public.windows w where w.student_id = $1 and w.photo_path is not null
            and w.status in ('entregado', 'abierto', 'respondido') limit 1`,
        [SEED.students.valentina],
      ),
    );
    const rosa = guardian("rosa_torres");
    expect((await loadWindow(rosa, win.id, now()))?.photo).not.toBeNull();
    expect(await loadWindowMediaPath(rosa, win.id, "foto")).not.toBeNull();
    const before = await loadCaptureScreen(db.actors.staff("lucia") as StaffActor, now());
    expect(before.students.find((s) => s.id === SEED.students.valentina)?.imagen).toBe(true);

    // One guardian withdraws image consent: it no longer holds for the child (D-04).
    await revokeConsent(guardian("jorge_quispe"), SEED.students.valentina!, "imagen", now());

    const view = await loadWindow(rosa, win.id, now());
    expect(view).not.toBeNull(); // the window itself stays
    expect(view!.photo).toBeNull();
    expect(await loadWindowMediaPath(rosa, win.id, "foto")).toBeNull();
    const after = await loadCaptureScreen(db.actors.staff("lucia") as StaffActor, now());
    expect(after.students.find((s) => s.id === SEED.students.valentina)?.imagen).toBe(false);

    db.clock.advance(60_000);
    await recordConsentAnswers(
      guardian("jorge_quispe"),
      [{ studentId: SEED.students.valentina!, kind: "imagen", grant: true }],
      now(),
    );
    expect((await loadWindow(rosa, win.id, now()))?.photo).not.toBeNull();
  });

  it("voice: a guardian who withdraws it replies in writing only", async () => {
    const win = await db.system((tx) =>
      tx.one<{ id: string }>(
        `select w.id from public.windows w where w.student_id = $1
            and w.status in ('entregado', 'abierto', 'respondido') limit 1`,
        [SEED.students.valentina],
      ),
    );
    const rosa = guardian("rosa_torres");
    expect((await loadWindow(rosa, win.id, now()))?.canReplyByVoice).toBe(true);
    db.clock.advance(60_000);
    await revokeConsent(rosa, SEED.students.valentina!, "voz", now());
    expect((await loadWindow(rosa, win.id, now()))?.canReplyByVoice).toBe(false);
  });
});
