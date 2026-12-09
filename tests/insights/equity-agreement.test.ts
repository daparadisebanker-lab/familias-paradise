import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { StaffActor } from "@/lib/auth/guards";
import { loadCaptureScreen } from "@/lib/capture/screen";
import { loadDashboard } from "@/lib/insights/dashboard";
import { loadPanel } from "@/lib/review/panel";
import { CURRENT_WEEK } from "@/seed";

import { freshDb, SEED, type TestDb } from "../helpers/db";

/**
 * The equity gap (spec §13: two school weeks without a window) has one definition,
 * app.insights_gaps (0800). The capture screen, the tutor panel, the leadership dashboard and
 * the Monday report must agree on who and how many weeks, and names appear only where
 * SECURITY_MODEL allows.
 */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
  // Renata (4.º B) loses her last two delivered windows.
  await db.system((tx) =>
    tx.query(
      `update public.windows set status = 'descartado', withdrawn_reason = 'Prueba de equidad.'
        where student_id = $1 and week_id in ($2, $3)`,
      [SEED.students.renata, SEED.week(CURRENT_WEEK - 1), SEED.week(CURRENT_WEEK - 2)],
    ),
  );
});
afterAll(() => db.close());

const NOW = new Date("2027-05-27T10:00:00-05:00"); // Thursday of the current week
const staff = (key: string) => db.actors.staff(key) as StaffActor;

async function everywhere() {
  const capTutor = await loadCaptureScreen(staff("lucia"), NOW);
  const capTeacher = await loadCaptureScreen(staff("andres"), NOW, SEED.sections["4b"]);
  const panel = await loadPanel(staff("lucia"), { sectionId: SEED.sections["4b"], now: NOW });
  const coord = await loadDashboard(staff("rosa") as never, NOW, CURRENT_WEEK - 1);
  const leader = await loadDashboard(staff("teresa") as never, NOW, CURRENT_WEEK - 1);
  const renata = (list: { firstName: string; weeksWithout: number | null }[]) =>
    list.find((x) => x.firstName === "Renata")?.weeksWithout ?? null;
  return {
    captureTutor: renata(capTutor.students),
    captureTeacher: renata(capTeacher.students),
    panel: panel?.gaps.find((g) => g.studentId === SEED.students.renata)?.weeksWithout ?? null,
    coordinator:
      coord?.equityNames?.find((g) => g.student_id === SEED.students.renata)?.weeks_without ?? null,
    coordCount4b: coord?.equity.find((e) => e.section_id === SEED.sections["4b"])?.students,
    leaderCount4b: leader?.equity.find((e) => e.section_id === SEED.sections["4b"])?.students,
    leaderNames: leader?.equityNames,
    valentinaInCapture:
      capTutor.students.find((x) => x.firstName === "Valentina")?.weeksWithout ?? null,
  };
}

describe("one equity gap everywhere", () => {
  it("capture (tutor and teacher), tutor panel and dashboard agree; the open week is not a gap", async () => {
    const e = await everywhere();
    expect(e.captureTutor).toBeGreaterThanOrEqual(2);
    expect(e.captureTeacher).toBe(e.captureTutor);
    expect(e.panel).toBe(e.captureTutor);
    expect(e.coordinator).toBe(e.captureTutor);
    expect(e.coordCount4b).toBeGreaterThanOrEqual(1);
    expect(e.leaderCount4b).toBe(e.coordCount4b);
    expect(e.valentinaInCapture).toBeNull();
  });

  it("leadership gets counts only, never names", async () => {
    const e = await everywhere();
    expect(e.leaderNames).toBeNull();
    const rows = await db.as
      .staff("teresa")
      .query<{ student_id: string | null; display_name: string | null }>(
        "select student_id, display_name from app.equity_gaps($1, 2, $2)",
        [SEED.week(CURRENT_WEEK - 1), NOW],
      );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.student_id === null && r.display_name === null)).toBe(true);
  });

  it("a week the student was absent is not a gap, on every surface at once", async () => {
    const before = await everywhere();
    await db.system((tx) =>
      tx.query(
        `insert into public.week_markers (week_id, kind, student_id, created_by)
         values ($1, 'ausente', $2, $3)`,
        [SEED.week(CURRENT_WEEK - 1), SEED.students.renata, SEED.staff.lucia],
      ),
    );
    const after = await everywhere();
    const n = (before.captureTutor ?? 0) - 1;
    const expected = n >= 2 ? n : null;
    expect(after.captureTutor).toBe(expected);
    expect(after.captureTeacher).toBe(expected);
    expect(after.panel).toBe(expected);
    expect(after.coordinator).toBe(expected);
  });

  it("people outside the rule are refused", async () => {
    for (const k of ["mariela", "karen"]) {
      await expect(
        db.as.staff(k).query("select * from app.equity_gaps($1)", [SEED.week(CURRENT_WEEK)]),
      ).rejects.toThrow(/forbidden/);
    }
  });
});
