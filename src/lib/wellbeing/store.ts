import "server-only";

import { withActor, type Actor, type Tx } from "@/lib/db";
import { addDays, formatSection, limaDateKey, studentShortName } from "@/lib/format";

import type { Followup, OpenInput } from "./model";

type StaffActor = Extract<Actor, { kind: "staff" }>;

export interface CaseHead {
  id: string;
  studentId: string;
  student: string;
  section: string;
  origin: "derivacion" | "conversacion";
  conversationId: string | null;
  referralId: string | null;
  openedAt: Date;
  closedAt: Date | null;
  notes: number;
  nextDue: string | null;
}
export interface Referral {
  id: string;
  studentId: string;
  student: string;
  section: string;
  by: string;
  reason: string;
  at: Date;
  acknowledged: boolean;
}

type HeadRow = {
  id: string;
  student_id: string;
  first_name: string;
  last_name: string;
  section_name: string;
  referral_id: string | null;
  conversation_id: string | null;
  opened_at: Date | string;
  closed_at: Date | string | null;
  notes: number;
  next_due: string | null;
};
const HEAD = `select c.id, c.student_id, h.first_name, h.last_name, h.section_name, c.referral_id,
    c.conversation_id, c.opened_at, c.closed_at,
    (select count(*)::int from public.wellbeing_notes n where n.case_id = c.id) as notes,
    (select min(f.due_on)::text from public.wellbeing_followups f
      where f.case_id = c.id and f.done_at is null) as next_due
  from public.wellbeing_cases c join app.wellbeing_heads() h on h.case_id = c.id`;
const toHead = (r: HeadRow): CaseHead => ({
  id: r.id,
  studentId: r.student_id,
  student: studentShortName(r.first_name, r.last_name),
  section: formatSection(r.section_name),
  origin: r.referral_id ? "derivacion" : "conversacion",
  conversationId: r.conversation_id,
  referralId: r.referral_id,
  openedAt: new Date(r.opened_at),
  closedAt: r.closed_at ? new Date(r.closed_at) : null,
  notes: r.notes,
  nextDue: r.next_due,
});

async function followups(tx: Tx, caseId: string | null): Promise<Followup[]> {
  const rows = await tx.query<{
    id: string;
    case_id: string;
    first_name: string;
    last_name: string;
    section_name: string;
    what: string;
    due_on: string;
    done_at: Date | string | null;
  }>(
    `select f.id, f.case_id, h.first_name, h.last_name, h.section_name, f.what,
            f.due_on::text as due_on, f.done_at
       from public.wellbeing_followups f join app.wellbeing_heads() h on h.case_id = f.case_id
      where case when $1::uuid is null then f.done_at is null else f.case_id = $1 end
      order by f.due_on, f.created_at`,
    [caseId],
  );
  return rows.map((r) => ({
    id: r.id,
    caseId: r.case_id,
    student: studentShortName(r.first_name, r.last_name),
    section: formatSection(r.section_name),
    what: r.what,
    dueOn: r.due_on,
    doneAt: r.done_at ? new Date(r.done_at) : null,
  }));
}

/** How long a referral without a case stays on the home. It is never deleted. */
export const REFERRAL_DAYS = 30;

export async function loadWellbeingHome(
  actor: StaffActor,
  now: Date,
): Promise<{ cases: CaseHead[]; followups: Followup[]; referrals: Referral[] }> {
  return withActor(actor, async (tx) => {
    const cases = (
      await tx.query<HeadRow>(
        `${HEAD} order by (c.closed_at is null) desc, c.opened_at desc limit 200`,
      )
    ).map(toHead);
    const referrals = await tx.query<{
      id: string;
      student_id: string;
      first_name: string;
      last_name: string;
      section_name: string;
      by: string;
      reason: string;
      created_at: Date | string;
      acknowledged: boolean;
    }>(
      `select r.id, r.student_id, st.first_name, st.last_name, s.name as section_name,
              t.display_name as by, r.reason, r.created_at,
              r.acknowledged_at is not null as acknowledged
         from public.psychology_referrals r
         join public.students st on st.id = r.student_id
         join public.sections s on s.id = st.section_id
         join public.staff t on t.id = r.referred_by
        where (r.acknowledged_at is null or r.created_at >= $1::date)
          and r.created_at <= $2::timestamptz
          and not exists (select 1 from public.wellbeing_cases c
                           where c.referral_id = r.id
                              or (c.student_id = r.student_id and c.closed_at is null))
        order by (r.acknowledged_at is null) desc, r.created_at desc limit 50`,
      [addDays(limaDateKey(now), -REFERRAL_DAYS), now.toISOString()],
    );
    return {
      cases,
      followups: await followups(tx, null),
      referrals: referrals.map((r) => ({
        id: r.id,
        studentId: r.student_id,
        student: studentShortName(r.first_name, r.last_name),
        section: formatSection(r.section_name),
        by: r.by,
        reason: r.reason,
        at: new Date(r.created_at),
        acknowledged: r.acknowledged,
      })),
    };
  });
}

export interface CaseDetail {
  head: CaseHead;
  /** What opened it, in one line. */
  from: { by: string; words: string; at: Date } | null;
  notes: { id: string; author: string; body: string; at: Date }[];
  followups: Followup[];
}

export async function loadCase(actor: StaffActor, id: string): Promise<CaseDetail | null> {
  return withActor(actor, async (tx) => {
    const row = await tx.maybeOne<HeadRow>(`${HEAD} where c.id = $1`, [id]);
    if (!row) return null;
    const head = toHead(row);
    const from = head.referralId
      ? await tx.maybeOne<{ by: string; words: string; at: Date | string }>(
          `select t.display_name as by, r.reason as words, r.created_at as at
             from public.psychology_referrals r join public.staff t on t.id = r.referred_by
            where r.id = $1`,
          [head.referralId],
        )
      : await tx.maybeOne<{ by: string; words: string; at: Date | string }>(
          `select t.display_name as by, c.subject as words, m.added_at as at
             from public.conversations c
             join public.conversation_members m on m.conversation_id = c.id and m.staff_id = auth.uid()
             join public.staff t on t.id = m.added_by
            where c.id = $1`,
          [head.conversationId],
        );
    const notes = await tx.query<{
      id: string;
      author: string;
      body: string;
      created_at: Date | string;
    }>(
      `select n.id, t.display_name as author, n.body, n.created_at
         from public.wellbeing_notes n join public.staff t on t.id = n.author_id
        where n.case_id = $1 order by n.created_at desc, n.id`,
      [id],
    );
    return {
      head,
      from: from ? { by: from.by, words: from.words, at: new Date(from.at) } : null,
      notes: notes.map((n) => ({
        id: n.id,
        author: n.author,
        body: n.body,
        at: new Date(n.created_at),
      })),
      followups: await followups(tx, id),
    };
  });
}

/** The audit keeps that a record was opened or closed, never whose words or about whom. */
const audit = (tx: Tx, action: string, id: string) =>
  tx.query("select app.audit($1, 'wellbeing_cases', $2, '{}'::jsonb)", [action, id]);

const acknowledge = (tx: Tx, referralId: string, now: Date) =>
  tx.query(
    `update public.psychology_referrals set acknowledged_by = auth.uid(), acknowledged_at = $2::timestamptz
      where id = $1 and acknowledged_at is null`,
    [referralId, now.toISOString()],
  );

/** The referrer sees that Psychology read it (0004). Opening a case says so too. */
export async function acknowledgeReferral(actor: StaffActor, id: string, now: Date): Promise<void> {
  await withActor(actor, (tx) => acknowledge(tx, id, now));
}

export async function openCase(actor: StaffActor, d: OpenInput, now: Date): Promise<string> {
  return withActor(actor, async (tx) => {
    const open = await tx.maybeOne<{ id: string }>(
      "select id from public.wellbeing_cases where student_id = $1 and closed_at is null",
      [d.studentId],
    );
    if (open) return open.id;
    const referral = d.origin === "derivacion";
    const { id } = await tx.one<{ id: string }>(
      `insert into public.wellbeing_cases (student_id, ${referral ? "referral_id" : "conversation_id"}, opened_by, opened_at)
       values ($1, $2, auth.uid(), $3::timestamptz) returning id`,
      [d.studentId, d.originId, now.toISOString()],
    );
    if (referral) await acknowledge(tx, d.originId, now);
    await audit(tx, "wellbeing.case_opened", id);
    return id;
  });
}

export async function addNote(
  actor: StaffActor,
  d: { caseId: string; body: string },
  now: Date,
): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query(
      `insert into public.wellbeing_notes (case_id, author_id, body, created_at)
       values ($1, auth.uid(), $2, $3::timestamptz)`,
      [d.caseId, d.body, now.toISOString()],
    ),
  );
}

export async function addFollowup(
  actor: StaffActor,
  d: { caseId: string; what: string; dueOn: string },
  now: Date,
): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query(
      `insert into public.wellbeing_followups (case_id, what, due_on, created_by, created_at)
       values ($1, $2, $3::date, auth.uid(), $4::timestamptz)`,
      [d.caseId, d.what, d.dueOn, now.toISOString()],
    ),
  );
}

export async function finishFollowup(actor: StaffActor, id: string, now: Date): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query(
      `update public.wellbeing_followups set done_by = auth.uid(), done_at = $2::timestamptz
        where id = $1 and done_at is null`,
      [id, now.toISOString()],
    ),
  );
}

export async function closeCase(actor: StaffActor, id: string, now: Date): Promise<void> {
  await withActor(actor, async (tx) => {
    await tx.one(
      `update public.wellbeing_cases set closed_by = auth.uid(), closed_at = $2::timestamptz
        where id = $1 returning id`,
      [id, now.toISOString()],
    );
    await audit(tx, "wellbeing.case_closed", id);
  });
}
