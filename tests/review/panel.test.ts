import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Actor } from "@/lib/db";
import { loadPanel, markOf } from "@/lib/review/panel";

import { freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

type Staff = Actor & { kind: "staff" };
const staff = (key: string) => db.actors.staff(key) as Staff;
// Thursday of week 13, 10:00 a. m. (the demo's now): capture still open.
const THURSDAY = new Date("2027-05-27T10:00:00-05:00");

describe("coverage marks", () => {
  it("maps window states to the panel's words", () => {
    expect(markOf(null, false)).toBe("falta");
    expect(markOf("sin_momento", true)).toBe("ausente");
    expect(markOf("sin_momento", false)).toBe("falta");
    expect(markOf("borrador", false)).toBe("borrador");
    expect(markOf("marcado", false)).toBe("lista");
    expect(markOf("programado", false)).toBe("lista");
    expect(markOf("descartado", false)).toBe("falta");
    expect(markOf("dificil", false)).toBe("dificil");
  });
});

describe("tutor panel (E12-01)", () => {
  it("shows the tutor's own section: coverage, missing students, open capture", async () => {
    const p = await loadPanel(staff("lucia"), { now: THURSDAY });
    expect(p?.section?.name).toBe("4.º B");
    expect(p?.week.captureOpen).toBe(true);
    const mark = (name: string) => p!.students.find((s) => s.shortName.startsWith(name))?.mark;
    expect(mark("Valentina")).toBe("lista");
    expect(mark("Renata")).toBe("falta");
    expect(mark("Nicolás")).toBe("borrador");
    expect(mark("Antonella")).toBe("ausente");
    expect(mark("Bruno")).toBe("dificil");
    expect(p!.coverage!.enrolled).toBe(p!.students.length);
    expect(p!.canDelegate).toBe(true);
    expect(p!.coordinators.map((c) => c.id)).toContain(SEED.staff.rosa);
  });

  it("never shows another tutor's section, even when asked for it by id", async () => {
    const lucia = await loadPanel(staff("lucia"), { now: THURSDAY });
    const diego = await loadPanel(staff("diego"), { sectionId: lucia!.section!.id, now: THURSDAY });
    expect(diego?.section?.name).toBe("3.º A");
    expect(diego!.students.some((s) => s.shortName.startsWith("Valentina"))).toBe(false);
  });

  it("a subject teacher who tutors no section gets no panel section", async () => {
    const p = await loadPanel(staff("andres"), { now: THURSDAY });
    expect(p?.section).toBeNull();
  });

  it("lists the week's delegation for the tutor who granted it", async () => {
    const p = await loadPanel(staff("diego"), { now: THURSDAY });
    expect(p!.delegations.map((d) => d.delegateName).length).toBeGreaterThan(0);
  });

  it("shows a failed delivery to its section only, without contact details", async () => {
    const windowId = SEED.window("joaquin", 13);
    await db.system(async (tx) => {
      await tx.query(
        "update public.windows set status = 'programado', scheduled_for = $2 where id = $1",
        [windowId, THURSDAY],
      );
      const g = await tx.one<{ guardian_id: string; approval_id: string }>(
        `select gs.guardian_id, a.id as approval_id
           from public.windows w
           join public.guardian_students gs on gs.student_id = w.student_id
           join public.approvals a on a.window_id = w.id
          where w.id = $1 limit 1`,
        [windowId],
      );
      await tx.query(
        `insert into public.deliveries (window_id, guardian_id, approval_id, channel, status, error)
         values ($1, $2, $3, 'whatsapp', 'fallido', 'fixture: number not on WhatsApp')`,
        [windowId, g.guardian_id, g.approval_id],
      );
    });
    const lucia = await loadPanel(staff("lucia"), { now: THURSDAY });
    expect(lucia!.failures).toHaveLength(1);
    expect(lucia!.failures[0]).toMatchObject({ studentName: "Joaquín P.", channel: "whatsapp" });
    expect(JSON.stringify(lucia!.failures)).not.toMatch(/number|fixture|\+51/);
    const diego = await loadPanel(staff("diego"), { now: THURSDAY });
    expect(diego!.failures).toHaveLength(0);
  });
});
