import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Actor } from "@/lib/db";
import { MessengerError } from "@/lib/delivery/errors";
import { loadThread } from "@/lib/family/queries";
import { loadPanel, markOf } from "@/lib/review/panel";
import { loadPatterns, reviewPattern } from "@/lib/review/patterns";

import { approveAs, FRIDAY_4PM, makeReady, run, scriptedMessenger } from "../delivery/helpers";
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
    // The real path: approve, then the 4:00 p. m. job, with every provider call refused.
    const windowId = SEED.window("joaquin", 13);
    const { status } = await db.system((tx) =>
      tx.one<{ status: string }>("select status from public.windows where id = $1", [windowId]),
    );
    if (status !== "aprobado") {
      await makeReady(db, "joaquin");
      db.clock.set("2027-05-28T14:40:00-05:00");
      await approveAs(db, "lucia", windowId);
    }
    db.clock.set(FRIDAY_4PM);
    const { messenger } = scriptedMessenger(() => new MessengerError("whatsapp_131026", false));
    await run(db, messenger);
    const lucia = await loadPanel(staff("lucia"), { now: THURSDAY });
    const failed = lucia!.deliveryIssues.filter((i) => i.windowId === windowId);
    expect(failed).toHaveLength(1);
    expect(failed[0]!.studentName).toBe("Joaquín");
    expect(["fallido", "reintentando"]).toContain(failed[0]!.issue);
    expect(JSON.stringify(lucia!.deliveryIssues)).not.toMatch(/number|fixture|\+51/);
    const diego = await loadPanel(staff("diego"), { now: THURSDAY });
    expect(diego!.deliveryIssues.some((i) => i.windowId === windowId)).toBe(false);
  });
});

describe("Lo que se repite in the tutor panel (E8-02)", () => {
  it("the section's tutor approves a proposal for the family's thread, then withdraws it", async () => {
    const year = 2027;
    const mine = await loadPatterns(staff("diego"), SEED.sections["3a"]!, year);
    const proposal = mine.find((p) => p.status === "propuesto");
    expect(proposal?.studentName).toMatch(/^Mateo/);
    // Another section's tutor neither sees nor reviews it.
    const other = await loadPatterns(staff("lucia"), SEED.sections["3a"]!, year);
    expect(other).toEqual([]);
    await expect(
      reviewPattern(staff("lucia"), { patternId: proposal!.id, decision: "aprobado" }),
    ).rejects.toThrow(/not_found/);

    const family = db.actors.guardian("rosa_torres");
    const before = await loadThread(family, SEED.students.mateo!, null, THURSDAY);
    expect(before?.pattern).toBeNull();

    expect(
      await reviewPattern(staff("diego"), { patternId: proposal!.id, decision: "aprobado" }),
    ).toEqual({ changed: true });
    const shown = await loadThread(family, SEED.students.mateo!, null, THURSDAY);
    expect(shown?.pattern?.statement).toBe(proposal!.statement);

    expect(
      await reviewPattern(staff("diego"), { patternId: proposal!.id, decision: "descartado" }),
    ).toEqual({ changed: true });
    expect((await loadThread(family, SEED.students.mateo!, null, THURSDAY))?.pattern).toBeNull();
    // A withdrawn pattern never comes back.
    expect(
      await reviewPattern(staff("diego"), { patternId: proposal!.id, decision: "aprobado" }),
    ).toEqual({ changed: false });
  });
});
