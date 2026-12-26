import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { asSystem } from "@/lib/db";
import { loadFamilyCalendar } from "@/lib/family/calendar";
import { loadTimetable, loadTimetables } from "@/lib/timetable/store";

import { freshDb, type TestDb } from "../helpers/db";

/** Inicio reads once for all the children; that must not change what a family may see. */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

describe("one reading for a family with several children", () => {
  it("gives the same timetables as one by one, and none of another family's sections", async () => {
    const now = db.clock.now();
    const every = (
      await asSystem("test.sections", (tx) =>
        tx.query<{ id: string }>("select distinct section_id as id from public.timetables"),
      )
    ).map((r) => r.id);
    for (const who of ["rosa_torres", "milagros_huaman"] as const) {
      const actor = db.actors.guardian(who);
      const own = (await loadFamilyCalendar(actor, now))!.children.map((c) => c.sectionId);
      const together = await loadTimetables(actor, every, now);
      expect(together.size).toBe(every.filter((id) => own.includes(id)).length);
      // The seed's timetables are for the three sections of Rosa's children.
      if (who === "rosa_torres") expect(together.size).toBe(3);
      else expect(together.size).toBeLessThan(every.length);
      for (const id of together.keys()) expect(own).toContain(id);
      for (const id of every)
        expect(together.get(id) ?? null).toEqual(await loadTimetable(actor, id, now));
    }
    expect((await loadTimetables(db.actors.guardian("rosa_torres"), [], now)).size).toBe(0);
  });

  it("keeps each date with the child it is for", async () => {
    const calendar = (await loadFamilyCalendar(db.actors.guardian("rosa_torres"), db.clock.now()))!;
    const sections = calendar.children.map((c) => c.sectionId);
    for (const e of calendar.events) {
      if (e.audience.scope !== "section") continue;
      const child = calendar.children.find((c) =>
        (e.audience as { sections: string[] }).sections.includes(c.sectionId),
      );
      expect(sections).toContain(child?.sectionId);
      expect(e.title).toContain(child!.firstName);
    }
    expect(calendar.events.some((e) => e.audience.scope === "section")).toBe(true);
  });
});
