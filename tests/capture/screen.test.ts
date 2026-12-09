import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { markAbsent } from "@/lib/capture/absence";
import { loadCaptureScreen } from "@/lib/capture/screen";
import { runThursdayReminder } from "@/lib/capture/reminder";
import { runJob } from "@/lib/jobs/run";
import { JOBS } from "@/lib/jobs";
import { createFixtureMessenger } from "@/lib/ports/messenger";
import type { StaffActor } from "@/lib/auth/guards";
import { CURRENT_WEEK } from "@/seed";

import { expectRefused, DENIED, freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const staff = (key: string) => db.actors.staff(key) as StaffActor;
const NOW = new Date("2027-05-27T10:00:00-05:00");

describe("capture screen data (E2-03, E2-04)", () => {
  it("shows the tutor her section: who lacks a moment, who is absent, progress", async () => {
    const s = await loadCaptureScreen(staff("lucia"), NOW);
    expect(s.week).toMatchObject({ kind: "open", number: CURRENT_WEEK });
    expect(s.section?.name).toBe("4.º B");
    const missing = s.students.filter((x) => x.state === "falta").map((x) => x.firstName);
    expect(missing.sort()).toEqual(["Fabián", "Renata"]);
    expect(s.students.find((x) => x.firstName === "Antonella")?.state).toBe("ausente");
    expect(s.counts).toEqual({ withMoment: 15, expected: 17, absent: 1, enrolled: 18 });
  });
  it("carries consent per student so the photo can be disabled", async () => {
    const s = await loadCaptureScreen(staff("lucia"), NOW);
    expect(s.students.find((x) => x.firstName === "Camila")?.imagen).toBe(false);
    expect(s.students.find((x) => x.firstName === "Valentina")?.imagen).toBe(true);
  });
  it("lists only the teacher's sections; another section's id is ignored", async () => {
    const lucia = await loadCaptureScreen(staff("lucia"), NOW, SEED.sections.sala4);
    expect(lucia.sections.map((x) => x.name)).toEqual(["4.º B"]);
    expect(lucia.section?.name).toBe("4.º B");
    expect(lucia.students.some((x) => x.firstName === "Thiago")).toBe(false);
    const andres = await loadCaptureScreen(staff("andres"), NOW, SEED.sections["3a"]);
    expect(andres.sections.map((x) => x.name).sort()).toEqual(["3.º A", "4.º B"]);
    expect(andres.section?.name).toBe("3.º A");
  });
  it("?estudiante= opens that student's section, only among the teacher's own", async () => {
    const mateo = await loadCaptureScreen(staff("andres"), NOW, undefined, SEED.students.mateo);
    expect(mateo.section?.name).toBe("3.º A");
    expect(mateo.students.some((s) => s.id === SEED.students.mateo)).toBe(true);
    const vale = await loadCaptureScreen(staff("andres"), NOW, undefined, SEED.students.valentina);
    expect(vale.section?.name).toBe("4.º B");
    // Lucía has no access to Mateo: the id is ignored, not revealed.
    const lucia = await loadCaptureScreen(staff("lucia"), NOW, undefined, SEED.students.mateo);
    expect(lucia.section?.name).toBe("4.º B");
    expect(lucia.students.some((s) => s.id === SEED.students.mateo)).toBe(false);
    const junk = await loadCaptureScreen(staff("andres"), NOW, undefined, "no-es-un-id");
    expect(junk.section).not.toBeNull();
  });
  it("staff without sections see none", async () => {
    const s = await loadCaptureScreen(staff("mariela"), NOW);
    expect(s.sections).toEqual([]);
    expect(s.students).toEqual([]);
  });
  it("flags students two school weeks without a delivered window, for tutors and teachers alike", async () => {
    // Arrange: Renata's last two delivered windows are withdrawn from the record.
    await db.system((tx) =>
      tx.query(
        `update public.windows set status = 'descartado', withdrawn_reason = 'Prueba de equidad.'
          where student_id = $1 and week_id in ($2, $3)`,
        [SEED.students.renata, SEED.week(CURRENT_WEEK - 1), SEED.week(CURRENT_WEEK - 2)],
      ),
    );
    const tutor = await loadCaptureScreen(staff("lucia"), NOW);
    const teacher = await loadCaptureScreen(staff("andres"), NOW, SEED.sections["4b"]);
    expect(
      tutor.students.find((x) => x.firstName === "Renata")?.weeksWithout,
    ).toBeGreaterThanOrEqual(2);
    expect(teacher.students.find((x) => x.firstName === "Renata")?.weeksWithout).toBe(
      tutor.students.find((x) => x.firstName === "Renata")?.weeksWithout,
    );
    expect(tutor.students.find((x) => x.firstName === "Valentina")?.weeksWithout).toBeNull();
  });
  it("on a Saturday there is no open week and the next one is named", async () => {
    const s = await loadCaptureScreen(staff("lucia"), new Date("2027-05-29T10:00:00-05:00"));
    expect(s.week.kind).toBe("none");
    expect(s.week.nextStartsOn).toBe("2027-05-31");
  });
});

describe("absent all week", () => {
  it("marks a student absent in the teacher's own name, once", async () => {
    expect(await markAbsent(staff("lucia"), { studentId: SEED.students.fabian }, NOW)).toEqual({
      created: true,
    });
    expect(await markAbsent(staff("lucia"), { studentId: SEED.students.fabian }, NOW)).toEqual({
      created: false,
    });
    const s = await loadCaptureScreen(staff("lucia"), NOW);
    expect(s.students.find((x) => x.firstName === "Fabián")?.state).toBe("ausente");
  });
  it("refuses a student outside the teacher's sections", async () => {
    await expect(
      markAbsent(staff("carla"), { studentId: SEED.students.renata }, NOW),
    ).rejects.toThrow(/student_not_in_section/);
    await expectRefused(
      db.as
        .staff("carla")
        .query(
          "insert into public.week_markers (week_id, kind, student_id, created_by) values ($1, 'ausente', $2, $3)",
          [SEED.week(CURRENT_WEEK), SEED.students.renata, SEED.staff.carla],
        ),
      DENIED,
    );
  });
});

describe("recordatorio-jueves (E2-08)", () => {
  it("does nothing on other days", async () => {
    db.clock.set("2027-05-26T18:00:00-05:00");
    expect(await runThursdayReminder(db.clock, createFixtureMessenger())).toEqual({
      reminded: 0,
      skipped: "not_thursday",
    });
  });
  it("on Thursday reminds each tutor with missing moments, once, without naming a child", async () => {
    db.clock.set("2027-05-27T18:00:00-05:00");
    const first = await runThursdayReminder(db.clock, createFixtureMessenger());
    expect(first.reminded).toBeGreaterThan(0);
    const again = await runThursdayReminder(db.clock, createFixtureMessenger());
    expect(again.reminded).toBe(0);
    const out = await db.system((tx) =>
      tx.query<{ to_address: string; payload: Record<string, string>; template: string }>(
        "select to_address, payload, template from public.outbox where template = 'recordatorio_captura' order by to_address",
      ),
    );
    expect(out.length).toBe(first.reminded);
    const lucia = out.find((o) => o.to_address.startsWith("lucia."));
    // Renata only: Fabián was marked absent above, Antonella is absent in the seed.
    expect(lucia?.payload).toMatchObject({ section: "4.º B", count: "1" });
    expect(lucia?.payload.url).toMatch(/\/docente\/captura$/);
    const names = await db.system((tx) =>
      tx.query<{ first_name: string }>("select first_name from public.students"),
    );
    for (const o of out) {
      const text = JSON.stringify(o.payload);
      expect(names.some((n) => text.includes(n.first_name))).toBe(false);
    }
  });
  it("is registered as a job and runs once per Lima day", async () => {
    db.clock.set("2027-05-27T18:30:00-05:00");
    const job = JOBS["recordatorio-jueves"]!;
    const key = job.key(db.clock);
    expect((await runJob("recordatorio-jueves", key, () => job.run(db.clock))).status).toBe(
      "succeeded",
    );
    expect((await runJob("recordatorio-jueves", key, () => job.run(db.clock))).status).toBe(
      "skipped",
    );
  });
});
