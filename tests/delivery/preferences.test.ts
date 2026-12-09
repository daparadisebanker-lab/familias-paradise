import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  DEFAULT_PREFERENCES,
  getNotificationPreferences,
  setNotificationPreferences,
} from "@/lib/delivery/preferences";

import { freshDb, type TestDb } from "../helpers/db";

let db: TestDb;
beforeEach(async () => {
  db = await freshDb();
});
afterEach(() => db.close());

describe("notification preferences (E5-07)", () => {
  it("defaults to WhatsApp-when-possible and 21:00–07:00 quiet hours", async () => {
    expect(await getNotificationPreferences(db.actors.guardian("rosa_torres"))).toEqual(
      DEFAULT_PREFERENCES,
    );
  });

  it("a guardian saves and reads back their own preferences", async () => {
    const rosa = db.actors.guardian("rosa_torres");
    await setNotificationPreferences(rosa, {
      preferredChannel: "email",
      quietStart: "22:00",
      quietEnd: "06:30",
    });
    expect(await getNotificationPreferences(rosa)).toEqual({
      preferredChannel: "email",
      quietStart: "22:00",
      quietEnd: "06:30",
      quietIsDefault: false,
    });
    // Updating again (upsert) and clearing the quiet hours returns to the default.
    await setNotificationPreferences(rosa, {
      preferredChannel: null,
      quietStart: null,
      quietEnd: null,
    });
    expect(await getNotificationPreferences(rosa)).toEqual(DEFAULT_PREFERENCES);
  });

  it("one guardian's preferences never touch another's", async () => {
    await setNotificationPreferences(db.actors.guardian("rosa_torres"), {
      preferredChannel: "email",
      quietStart: null,
      quietEnd: null,
    });
    expect(await getNotificationPreferences(db.actors.guardian("jorge_quispe"))).toEqual(
      DEFAULT_PREFERENCES,
    );
    const rows = await db.as
      .guardian("jorge_quispe")
      .query("select guardian_id from public.notification_preferences");
    expect(rows).toEqual([]);
  });

  it("refuses staff, students and anonymous callers", async () => {
    for (const actor of [db.actors.staff("lucia"), db.actors.student("mateo"), db.actors.anon]) {
      await expect(getNotificationPreferences(actor)).rejects.toThrow(/forbidden/);
      await expect(
        setNotificationPreferences(actor, {
          preferredChannel: null,
          quietStart: null,
          quietEnd: null,
        }),
      ).rejects.toThrow(/forbidden/);
    }
  });

  it("rejects invalid input at the boundary", async () => {
    const rosa = db.actors.guardian("rosa_torres");
    for (const bad of [
      { preferredChannel: "sms", quietStart: null, quietEnd: null },
      { preferredChannel: null, quietStart: "22:00", quietEnd: null },
      { preferredChannel: null, quietStart: "22:00", quietEnd: "22:00" },
      { preferredChannel: null, quietStart: "25:00", quietEnd: "06:00" },
    ]) {
      await expect(setNotificationPreferences(rosa, bad)).rejects.toThrow();
    }
  });
});
