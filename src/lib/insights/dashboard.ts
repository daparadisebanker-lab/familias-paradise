import { withActor, type Actor, type Tx } from "@/lib/db";
import { DELIVERY_ISSUE_KINDS, type DeliveryIssueKind } from "@/lib/delivery/issues";
import { env } from "@/lib/env";
import { addDays, limaDateKey, limaInstant } from "@/lib/format";
import { lastDeliveredWeek, weekAt, weekByNumber, type WeekInfo } from "@/lib/student/week";

import {
  share,
  toNumber,
  totals,
  weeksWithData,
  WEEKS_BEFORE_TARGETS,
  type SectionRow,
  type Share,
  type Totals,
} from "./measures";

/**
 * E12-02: the leadership view of one school week. Every number comes from the aggregate
 * functions of migration 0800 under the person's own claims (withActor): leadership sees
 * every stage, a coordinator only the stages assigned to them. No window or reply content
 * is read here, and the only names (equity) are for a coordinator of that stage.
 */
export type LeaderRef = Extract<Actor, { kind: "staff" }>;

export interface TrendRow {
  week_id: string;
  number: number;
  starts_on: string;
  ends_on: string;
  send_at: Date;
  enrolled: number;
  with_moment: number;
  delivered: number;
  opened_before_monday: number;
  replied: number;
  drafted: number;
  first_pass: number;
  failed_deliveries: number;
}

export interface EquityName {
  student_id: string;
  display_name: string;
  section_name: string;
  weeks_without: number;
}

export interface Dashboard {
  week: WeekInfo;
  schoolYear: number;
  /** The week with capture open now, if it is not the one shown. */
  inProgress: WeekInfo | null;
  previous: number | null;
  next: number | null;
  deadlinePassed: boolean;
  stages: SectionRow["stage"][];
  rows: SectionRow[];
  totals: Totals;
  coverage: Share;
  openedBeforeMonday: Share;
  replied: Share;
  firstPass: Share;
  equity: {
    section_id: string;
    section_name: string;
    stage: SectionRow["stage"];
    students: number;
  }[];
  equityTotal: number;
  equityNames: EquityName[] | null;
  notApprovedByFour: { section_name: string; pending: number }[];
  /**
   * Before the 4:00 p. m. send: where each section's review stands (app.review_late_sections,
   * the Review area's own definition). Counts only. Empty once the deadline has passed.
   */
  reviewStatus: {
    section_name: string;
    pending: number;
    flagged: number;
    hard: number;
    approved: number;
    delegated: boolean;
  }[];
  /** What did not reach a family, by kind (app.delivery_issue_counts): counts, no names. */
  deliveryIssues: { issue: DeliveryIssueKind; n: number }[];
  trend: TrendRow[];
  weeksWithData: number;
  targetsPending: boolean;
  cost: {
    runs: number;
    windows: number;
    micros: number;
    ceilingMicros: number | null;
    monthLabel: string;
  };
}

const SECTION_ROW_NUMBERS = [
  "enrolled",
  "absent",
  "with_moment",
  "delivered",
  "opened",
  "opened_before_monday",
  "replied",
  "approved_by_deadline",
  "pending_at_deadline",
  "failed_deliveries",
  "without_channel",
  "drafted",
  "first_pass",
  "captures",
  "cost_usd_micros",
] as const;

function mapRow(r: Record<string, unknown>): SectionRow {
  const out = { ...r } as unknown as SectionRow;
  for (const k of SECTION_ROW_NUMBERS)
    (out as unknown as Record<string, number>)[k] = toNumber(r[k]) ?? 0;
  out.capture_seconds_median = toNumber(r.capture_seconds_median);
  out.review_minutes = toNumber(r.review_minutes);
  return out;
}

async function pickWeek(
  tx: Tx,
  now: Date,
  requested: number | null,
): Promise<{ week: WeekInfo; schoolYear: number } | null> {
  const anchor = (await lastDeliveredWeek(tx, now)) ?? (await weekAt(tx, now));
  const year = anchor
    ? (
        await tx.one<{ school_year: number }>(
          "select school_year from public.weeks where id = $1",
          [anchor.id],
        )
      ).school_year
    : (await tx.maybeOne<{ y: number }>("select max(school_year) as y from public.weeks"))?.y;
  if (!year) return null;
  if (requested !== null) {
    const w = await weekByNumber(tx, year, requested);
    if (w) return { week: w, schoolYear: year };
  }
  if (!anchor) return null;
  return { week: anchor, schoolYear: year };
}

const MONTHS_LONG = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** null when there is no school week at all (an empty database). */
export async function loadDashboard(
  actor: LeaderRef,
  now: Date,
  requestedWeek: number | null = null,
): Promise<Dashboard | null> {
  return withActor(actor, async (tx) => {
    const picked = await pickWeek(tx, now, requestedWeek);
    if (!picked) return null;
    const { week, schoolYear } = picked;

    const stages = (
      await tx.query<{ s: SectionRow["stage"] }>("select s::text as s from app.insights_stages() s")
    ).map((r) => r.s);
    const rows = (
      await tx.query("select * from app.insights_rows(array[$1]::uuid[])", [week.id])
    ).map(mapRow);
    const t = totals(rows);

    const trend = (
      await tx.query<Record<string, unknown>>("select * from app.insights_trend($1, 8)", [week.id])
    ).map(
      (r) =>
        ({
          ...r,
          number: Number(r.number),
          starts_on: String(r.starts_on instanceof Date ? limaDateKey(r.starts_on) : r.starts_on),
          ends_on: String(r.ends_on instanceof Date ? limaDateKey(r.ends_on) : r.ends_on),
          send_at: new Date(r.send_at as string),
          enrolled: toNumber(r.enrolled) ?? 0,
          with_moment: toNumber(r.with_moment) ?? 0,
          delivered: toNumber(r.delivered) ?? 0,
          opened_before_monday: toNumber(r.opened_before_monday) ?? 0,
          replied: toNumber(r.replied) ?? 0,
          drafted: toNumber(r.drafted) ?? 0,
          first_pass: toNumber(r.first_pass) ?? 0,
          failed_deliveries: toNumber(r.failed_deliveries) ?? 0,
        }) as TrendRow,
    );

    const equity = (
      await tx.query<Dashboard["equity"][number] & Record<string, unknown>>(
        "select section_id, section_name, stage::text as stage, students from app.insights_equity($1, 2, $2)",
        [week.id, now],
      )
    ).map((r) => ({ ...r, students: Number(r.students) }));
    const equityNames =
      actor.role === "coordinator"
        ? await tx.query<EquityName & Record<string, unknown>>(
            "select student_id, display_name, section_name, weeks_without from app.insights_equity_names($1, 2, $2)",
            [week.id, now],
          )
        : null;

    // Cost for the Lima calendar month of the week's Friday.
    const friday = addDays(week.starts_on, 4);
    const [y, m] = friday.split("-").map(Number) as [number, number];
    const monthStart = `${y}-${String(m).padStart(2, "0")}-01`;
    const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
    const cost = await tx.one<{ runs: number; windows: number; cost_usd_micros: string | number }>(
      "select * from app.insights_cost($1, $2)",
      [limaInstant(monthStart, 0), limaInstant(nextMonth, 0)],
    );
    const ceiling = env().FAMILIAS_MONTHLY_COST_CEILING_USD;

    const neighbours = await tx.one<{ prev: number | null; next: number | null }>(
      `select (select max(number) from public.weeks where school_year = $1 and number < $2 and not is_holiday) as prev,
              (select min(number) from public.weeks where school_year = $1 and number > $2 and not is_holiday
                 and starts_on <= $3::date) as next`,
      [schoolYear, week.number, limaDateKey(now)],
    );
    const current = await weekAt(tx, now);

    const deadlinePassed = now >= week.send_at;
    // Both lists are school-wide in the database; the dashboard shows the person's stages.
    const mine = new Set(rows.map((r) => r.section_name));
    const reviewStatus = deadlinePassed
      ? []
      : (
          await tx.query<Record<string, unknown>>(
            "select * from app.review_late_sections($1) order by section_name",
            [week.id],
          )
        )
          .filter((r) => mine.has(String(r.section_name)))
          .map((r) => ({
            section_name: String(r.section_name),
            pending: Number(r.pending),
            flagged: Number(r.flagged),
            hard: Number(r.hard),
            approved: Number(r.approved),
            delegated: Boolean(r.delegated),
          }));
    const issueCounts = new Map<DeliveryIssueKind, number>();
    for (const r of await tx.query<{ section_name: string; issue: DeliveryIssueKind; n: number }>(
      "select section_name, issue, n from app.delivery_issue_counts($1)",
      [week.id],
    )) {
      if (!mine.has(r.section_name)) continue;
      issueCounts.set(r.issue, (issueCounts.get(r.issue) ?? 0) + Number(r.n));
    }
    const withData = weeksWithData(trend, now);
    return {
      week,
      schoolYear,
      inProgress: current && current.id !== week.id ? current : null,
      previous: neighbours.prev === null ? null : Number(neighbours.prev),
      next: neighbours.next === null ? null : Number(neighbours.next),
      deadlinePassed,
      stages,
      rows,
      totals: t,
      coverage: share(t.delivered, t.enrolled),
      openedBeforeMonday: share(t.opened_before_monday, t.delivered),
      replied: share(t.replied, t.delivered),
      firstPass: share(t.first_pass, t.drafted),
      equity,
      equityTotal: equity.reduce((a, e) => a + e.students, 0),
      equityNames,
      notApprovedByFour: deadlinePassed
        ? rows
            .filter((r) => r.pending_at_deadline > 0)
            .map((r) => ({ section_name: r.section_name, pending: r.pending_at_deadline }))
        : [],
      reviewStatus,
      deliveryIssues: DELIVERY_ISSUE_KINDS.filter((k) => issueCounts.has(k)).map((k) => ({
        issue: k,
        n: issueCounts.get(k)!,
      })),
      trend,
      weeksWithData: withData,
      targetsPending: withData < WEEKS_BEFORE_TARGETS,
      cost: {
        runs: Number(cost.runs),
        windows: Number(cost.windows),
        micros: Number(cost.cost_usd_micros),
        ceilingMicros: ceiling ? Math.round(ceiling * 1_000_000) : null,
        monthLabel: `${MONTHS_LONG[m - 1]} de ${y}`,
      },
    };
  });
}
