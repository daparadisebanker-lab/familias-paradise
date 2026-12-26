import "server-only";

import { withActor, type Actor } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { limaDateKey } from "@/lib/format";

import {
  ANNOUNCEMENT_LINKS,
  type Announcement,
  type AnnouncementInput,
  type AnnouncementStatus,
  type StaffAnnouncement,
} from "./model";

type StaffActor = Extract<Actor, { kind: "staff" }>;
type GuardianActor = Extract<Actor, { kind: "guardian" }>;

type Row = {
  id: string;
  kind: Announcement["kind"];
  title: string;
  body: string;
  audience: Announcement["audience"];
  audience_stage: Stage | null;
  audience_grade: number | null;
  shows_from: string;
  shows_until: string;
  action_label: string | null;
  action_href: string | null;
};

const COLUMNS = `a.id, a.kind, a.title, a.body, a.audience, a.audience_stage, a.audience_grade,
  a.shows_from::text as shows_from, a.shows_until::text as shows_until, a.action_label, a.action_href`;

const toAnnouncement = (r: Row): Announcement => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  body: r.body,
  audience: r.audience,
  stage: r.audience_stage,
  grade: r.audience_grade,
  from: r.shows_from,
  until: r.shows_until,
  actionLabel: r.action_label,
  actionHref: r.action_href,
});

/** Everything the people who prepare announcements see, newest first. */
export async function loadStaffAnnouncements(actor: StaffActor): Promise<StaffAnnouncement[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<
      Row & {
        status: AnnouncementStatus;
        version: number;
        return_note: string | null;
        approved_at: Date | null;
        is_example: boolean;
        created_by: string;
        approved_by: string | null;
        seen: number | null;
      }
    >(
      `select ${COLUMNS}, a.status, a.version, a.return_note, a.approved_at, a.is_example,
              c.display_name as created_by, p.display_name as approved_by, v.seen
         from public.announcements a
         join public.staff c on c.id = a.created_by
         left join public.staff p on p.id = a.approved_by
         left join app.announcement_seen_counts() v on v.announcement_id = a.id
        order by a.shows_from desc, a.created_at desc
        limit 100`,
    );
    return rows.map((r) => ({
      ...toAnnouncement(r),
      status: r.status,
      version: r.version,
      createdBy: r.created_by,
      approvedBy: r.approved_by,
      approvedAt: r.approved_at ? new Date(r.approved_at) : null,
      returnNote: r.return_note,
      example: r.is_example,
      seen: r.seen ?? 0,
    }));
  });
}

/** What was approved and is shown on `now`'s day: families read theirs; the staff, all. */
export async function loadCurrentAnnouncements(actor: Actor, now: Date): Promise<Announcement[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<Row>(
        `select ${COLUMNS} from public.announcements a
          where a.status = 'aprobado' and $1::date between a.shows_from and a.shows_until
          order by a.shows_from desc, a.approved_at desc`,
        [limaDateKey(now)],
      )
    ).map(toAnnouncement),
  );
}

/** What families received (from its first day on), newest first: a guardian, theirs; staff, all. */
export async function loadReceivedAnnouncements(
  actor: Actor,
  now: Date,
  limit = 6,
): Promise<Announcement[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<Row>(
        `select ${COLUMNS} from public.announcements a
          where a.status = 'aprobado' and a.shows_from <= $1::date
          order by a.shows_from desc, a.approved_at desc limit $2`,
        [limaDateKey(now), limit],
      )
    ).map(toAnnouncement),
  );
}

/** The one pop-up of this visit: the newest current announcement the guardian has not closed. */
export async function loadPopUp(actor: GuardianActor, now: Date): Promise<Announcement | null> {
  return withActor(actor, async (tx) => {
    const r = await tx.maybeOne<Row>(
      `select ${COLUMNS} from public.announcements a
        where a.status = 'aprobado' and $1::date between a.shows_from and a.shows_until
          and not exists (select 1 from public.announcement_views v
                           where v.announcement_id = a.id and v.guardian_id = auth.uid())
        order by a.shows_from desc, a.approved_at desc limit 1`,
      [limaDateKey(now)],
    );
    return r ? toAnnouncement(r) : null;
  });
}

export async function markAnnouncementSeen(
  actor: GuardianActor,
  id: string,
  now: Date,
): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query(
      `insert into public.announcement_views (announcement_id, guardian_id, seen_at)
       values ($1, auth.uid(), $2::timestamptz) on conflict do nothing`,
      [id, now.toISOString()],
    ),
  );
}

/**
 * Saves the text (new, or a new version of `id`) and, if asked, sends it to leadership.
 * Editing an approved one takes it away from families until it is approved again (the
 * database does it, not this function).
 */
export async function saveAnnouncement(
  actor: StaffActor,
  id: string | null,
  d: AnnouncementInput,
  submit: boolean,
  now: Date,
): Promise<string> {
  const link = d.link ? ANNOUNCEMENT_LINKS[d.link] : null;
  const values = [
    d.kind,
    d.title,
    d.body,
    d.to.audience,
    d.to.stage,
    d.to.grade,
    d.from,
    d.until,
    link?.label ?? null,
    link?.href ?? null,
  ];
  return withActor(actor, async (tx) => {
    const row = id
      ? await tx.one<{ id: string; status: AnnouncementStatus }>(
          `update public.announcements
              set kind = $1, title = $2, body = $3, audience = $4, audience_stage = $5,
                  audience_grade = $6, shows_from = $7::date, shows_until = $8::date,
                  action_label = $9, action_href = $10
            where id = $11 returning id, status`,
          [...values, id],
        )
      : await tx.one<{ id: string; status: AnnouncementStatus }>(
          `insert into public.announcements
             (kind, title, body, audience, audience_stage, audience_grade, shows_from, shows_until,
              action_label, action_href, created_by, created_at)
           values ($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, auth.uid(), $11::timestamptz)
           returning id, status`,
          [...values, now.toISOString()],
        );
    if (submit && row.status === "borrador")
      await tx.query(
        "update public.announcements set status = 'por_aprobar', submitted_at = $2::timestamptz where id = $1",
        [row.id, now.toISOString()],
      );
    await audit(tx, submit ? "announcements.submitted" : "announcements.saved", row.id);
    return row.id;
  });
}

export type Decision =
  { kind: "aprobar" } | { kind: "devolver"; note: string } | { kind: "retirar" };

/** Approves, returns or withdraws the exact version the person was looking at. */
export async function decideAnnouncement(
  actor: StaffActor,
  id: string,
  version: number,
  decision: Decision,
  now: Date,
): Promise<"hecho" | "cambio"> {
  const at = now.toISOString();
  return withActor(actor, async (tx) => {
    const rows =
      decision.kind === "aprobar"
        ? await tx.query(
            `update public.announcements
                set status = 'aprobado', approved_by = auth.uid(), approved_at = $3::timestamptz
              where id = $1 and version = $2 and status = 'por_aprobar' returning id`,
            [id, version, at],
          )
        : decision.kind === "devolver"
          ? await tx.query(
              `update public.announcements set status = 'borrador', return_note = $3
                where id = $1 and version = $2 and status = 'por_aprobar' returning id`,
              [id, version, decision.note],
            )
          : await tx.query(
              `update public.announcements set status = 'retirado', withdrawn_at = $3::timestamptz
                where id = $1 and version = $2 and status = 'aprobado' returning id`,
              [id, version, at],
            );
    if (rows.length === 0) return "cambio";
    const EVENT = { aprobar: "approved", devolver: "returned", retirar: "withdrawn" } as const;
    await audit(tx, `announcements.${EVENT[decision.kind]}`, id, { version });
    return "hecho";
  });
}

async function audit(
  tx: { query: (sql: string, params: unknown[]) => Promise<unknown> },
  action: string,
  id: string,
  detail: Record<string, unknown> = {},
) {
  await tx.query("select app.audit($1, 'announcements', $2, $3::jsonb)", [
    action,
    id,
    JSON.stringify(detail),
  ]);
}
