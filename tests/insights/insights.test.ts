import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { loadDashboard, type LeaderRef } from "@/lib/insights/dashboard";
import { formatShare, formatUsd, share, totals, weeksWithData } from "@/lib/insights/measures";
import { reportJobKey, REPORT_JOB, sendLeadershipReport } from "@/lib/insights/report";
import { JOBS } from "@/lib/jobs";
import { runJob } from "@/lib/jobs/run";
import { getMessenger } from "@/lib/ports";

import { DEMO_NOW, freshDb, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const leader = (key: string) => db.actors.staff(key) as LeaderRef;
const now = new Date(DEMO_NOW);

describe("measures", () => {
  it("a measure is a count and its whole, never a percentage; no whole is no data", () => {
    expect(share(17, 18)).toEqual({ n: 17, of: 18 });
    expect(formatShare(share(17, 18))).toBe("17 de 18");
    expect(formatShare(share(0, 0))).toBe("—");
    expect(formatShare(share(0, 18))).toBe("0 de 18");
  });
  it("weeks with data count only Fridays that have passed with deliveries", () => {
    const at = new Date("2027-05-27T10:00:00-05:00");
    expect(
      weeksWithData(
        [
          { delivered: 3, send_at: "2027-05-21T21:00:00Z" },
          { delivered: 0, send_at: "2027-05-14T21:00:00Z" },
          { delivered: 5, send_at: "2027-05-28T21:00:00Z" },
        ],
        at,
      ),
    ).toBe(1);
  });
  it("formats recorded costs in dollars", () => {
    expect(formatUsd(1_240_000)).toBe("US$ 1.24");
    expect(formatUsd(null)).toBe("—");
  });
  it("sums section rows", () => {
    const t = totals([
      { delivered: 2, enrolled: 3 } as never,
      { delivered: 1, enrolled: 4 } as never,
    ]);
    expect(t.delivered).toBe(3);
    expect(t.enrolled).toBe(7);
  });
});

describe("E12-02 · the dashboard", () => {
  it("defaults to the last delivered week and counts from aggregates", async () => {
    const d = (await loadDashboard(leader("teresa"), now))!;
    expect(d.week.number).toBe(12);
    expect(d.stages.sort()).toEqual(["early_years", "global_primary", "global_secondary"]);
    expect(d.coverage).toEqual({ n: 150, of: 168 });
    expect(d.openedBeforeMonday.of).toBe(150);
    expect(d.replied.of).toBe(150);
    expect(d.openedBeforeMonday.n).toBe(99);
    expect(d.equityTotal).toBe(1);
    expect(d.equityNames).toBeNull();
    expect(d.notApprovedByFour).toEqual([]);
    expect(d.inProgress?.number).toBe(13);
    expect(d.trend[0]!.number).toBe(12);
  });
  it("is honest about too little data: targets wait for four weeks", async () => {
    const d = (await loadDashboard(leader("teresa"), now))!;
    // Weeks 1–10 carry three windows each, so there are already enough delivered weeks in
    // the seed; on a fresh year with one week the flag is set.
    expect(d.weeksWithData).toBeGreaterThanOrEqual(4);
    const early = (await loadDashboard(leader("teresa"), now, 1))!;
    expect(early.weeksWithData).toBe(1);
    expect(early.targetsPending).toBe(true);
  });
  it("a coordinator sees their stages and the names in them", async () => {
    const d = (await loadDashboard(leader("rosa"), now))!;
    expect(d.rows.map((r) => r.section_name).sort()).toEqual([
      "1.º A",
      "2.º A",
      "3.º A",
      "4.º A",
      "4.º B",
      "5.º B",
      "6.º A",
    ]);
    expect(d.equityNames?.map((n) => n.display_name)).toEqual(["Samuel T."]);
  });
  it("the week in progress shows what is pending, never a judgement before 4:00 p. m.", async () => {
    const d = (await loadDashboard(leader("teresa"), now, 13))!;
    expect(d.deadlinePassed).toBe(false);
    expect(d.notApprovedByFour).toEqual([]);
    const after = (await loadDashboard(
      leader("teresa"),
      new Date("2027-05-28T16:30:00-05:00"),
      13,
    ))!;
    expect(after.notApprovedByFour.map((s) => s.section_name).sort()).toEqual([
      "1.º A",
      "2.º A",
      "3.º A",
      "4.º A",
      "4.º B",
      "5.º B",
      "6.º A",
      "Sala de 3 años",
      "Sala de 4 años",
      "Sala de 5 años",
    ]);
  });
  it("before 4:00 p. m. it shows each section's review, counts only, for the person's stages", async () => {
    const d = (await loadDashboard(leader("teresa"), now, 13))!;
    expect(d.reviewStatus.map((r) => r.section_name).sort()).toEqual([
      "1.º A",
      "2.º A",
      "3.º A",
      "4.º A",
      "4.º B",
      "5.º B",
      "6.º A",
      "Sala de 3 años",
      "Sala de 4 años",
      "Sala de 5 años",
    ]);
    const b = d.reviewStatus.find((r) => r.section_name === "4.º B")!;
    expect(b.pending).toBeGreaterThan(0);
    const coord = (await loadDashboard(leader("rosa"), now, 13))!;
    expect(coord.reviewStatus.map((r) => r.section_name).sort()).toEqual([
      "1.º A",
      "2.º A",
      "3.º A",
      "4.º A",
      "4.º B",
      "5.º B",
      "6.º A",
    ]);
    const after = (await loadDashboard(
      leader("teresa"),
      new Date("2027-05-28T16:30:00-05:00"),
      13,
    ))!;
    expect(after.reviewStatus).toEqual([]);
  });
  it("delivery problems are counts by kind, never a family or a student", async () => {
    const d = (await loadDashboard(leader("teresa"), now))!;
    for (const i of d.deliveryIssues) expect(Object.keys(i).sort()).toEqual(["issue", "n"]);
    const json = JSON.stringify(d);
    const names = await db.system((tx) =>
      tx.query<{ full_name: string }>("select full_name from public.guardians"),
    );
    for (const n of names) expect(json).not.toContain(n.full_name);
    // The count function is for school-wide staff only; the internal one for nobody.
    const week = d.week.id;
    for (const who of ["lucia", "andres", "mariela"]) {
      await expect(
        db.as.staff(who).query("select * from app.delivery_issue_counts($1)", [week]),
      ).rejects.toThrow(/forbidden|permission denied/);
    }
    await expect(
      db.as.staff("teresa").query("select * from app.delivery_issues($1)", [week]),
    ).rejects.toThrow(/forbidden/);
    await expect(
      db.as.staff("karen").query("select * from app.delivery_issues_in($1, true)", [week]),
    ).rejects.toThrow(/permission denied/);
  });
  it("a tutor cannot load it", async () => {
    await expect(loadDashboard(leader("lucia"), now)).rejects.toThrow(/forbidden/);
  });
});

describe("E12-04 · weekly report by e-mail", () => {
  const monday = new Date("2027-05-31T07:00:00-05:00");

  it("runs once per calendar week", () => {
    expect(reportJobKey(monday)).toBe("2027-05-31");
    expect(reportJobKey(new Date("2027-06-05T12:00:00-05:00"))).toBe("2027-05-31");
    expect(JOBS[REPORT_JOB]).toBeDefined();
  });

  it("sends leadership and coordination their own aggregates, nothing else", async () => {
    db.clock.set(monday);
    // On Monday the last delivered week is 13 in a real school; in the seed week 13 is not
    // delivered yet, so the report covers the last week with a Friday that has passed.
    const result = await sendLeadershipReport({ clock: db.clock, messenger: getMessenger() });
    expect(result.sent).toBe(2);
    const rows = await db.system((tx) =>
      tx.query<{ to_address: string; template: string; payload: Record<string, string> }>(
        "select to_address, template, payload from public.outbox where template = 'informe_direccion' order by to_address",
      ),
    );
    expect(rows.map((r) => r.to_address)).toEqual([
      "rosa.cornejo@docentes.example.com",
      "teresa.nunez@docentes.example.com",
    ]);
    const teresa = rows[1]!.payload;
    expect(Object.keys(teresa).sort()).toEqual([
      "coverage",
      "equity",
      "opened",
      "replied",
      "url",
      "week",
    ]);
    expect(teresa.week).toMatch(/^Sem\s13/); // the week label holds a no-break space
    // Whole numbers with their whole, never a percentage.
    // ("—" when no window was delivered, so there is nothing to count out of.)
    expect(teresa.coverage).toMatch(/^\d+ de \d+$/);
    for (const k of ["opened", "replied"]) expect(teresa[k]).toMatch(/^(\d+ de \d+|—)$/);
    expect(JSON.stringify(teresa)).not.toContain("%");
    // Coordinator's numbers cover only their stages.
    expect(rows[0]!.payload.coverage).not.toBe(teresa.coverage);
    // No names anywhere in what is sent.
    const text = JSON.stringify(rows.map((r) => r.payload));
    expect(text).not.toMatch(/Samuel|Valentina|Mateo|Quispe/);
  });

  it("is idempotent: the runner skips a second run and the messages are never duplicated", async () => {
    const job = JOBS[REPORT_JOB]!;
    const first = await runJob(REPORT_JOB, job.key(db.clock), () => job.run(db.clock));
    expect(first).toMatchObject({ status: "succeeded", detail: { sent: 0, duplicates: 2 } });
    const second = await runJob(REPORT_JOB, job.key(db.clock), () => job.run(db.clock));
    expect(second).toEqual({ status: "skipped", reason: "already_ran" });
    const count = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.outbox where template = 'informe_direccion'",
      ),
    );
    expect(count.n).toBe(2);
  });
});

describe("E12-04 · the Monday e-mail reads the same numbers as /direccion", () => {
  // Seed revision 3 (168 students in 10 sections, 4.º A included). On Monday 24 May the last
  // Friday that passed is week 12's, so the e-mail covers week 12 as the dashboard does.
  const monday = new Date("2027-05-24T07:00:00-05:00");

  it("week 12, whole numbers with their whole, per recipient's stages", async () => {
    db.clock.set(monday);
    await sendLeadershipReport({ clock: db.clock, messenger: getMessenger() });
    const rows = await db.system((tx) =>
      tx.query<{ to_address: string; payload: Record<string, string> }>(
        `select to_address, payload from public.outbox
          where template = 'informe_direccion' and payload->>'url' like '%semana=12'
          order by to_address`,
      ),
    );
    const [rosa, teresa] = rows.map((r) => r.payload);
    expect(teresa).toMatchObject({
      coverage: "150 de 168",
      opened: "99 de 150",
      replied: "6 de 150",
      equity: "1",
    });
    expect(rosa).toMatchObject({
      coverage: "109 de 120",
      opened: "73 de 109",
      replied: "3 de 109",
      equity: "1",
    });
    // The same figures the dashboard shows for that week, at the same moment.
    const d = (await loadDashboard(leader("teresa"), monday, 12))!;
    expect([d.coverage, d.openedBeforeMonday, d.replied].map(formatShare)).toEqual([
      teresa!.coverage,
      teresa!.opened,
      teresa!.replied,
    ]);
  });
});
