import { asSystem, withActor, type Actor, type Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { env } from "@/lib/env";
import { limaInstant } from "@/lib/format";

import {
  ADMISSION_CONSENT,
  KEEP_DAYS,
  type InviteInput,
  type MomentInput,
  type MomentStatus,
  type MomentWords,
} from "./model";
import { invitationToken, tokenId, tokenMatches } from "./token";

type StaffActor = Extract<Actor, { kind: "staff" }>;

export interface Invitation {
  id: string;
  familyName: string;
  childName: string;
  stage: Stage;
  level: number;
  entryYear: number;
  visitAt: Date;
  host: string;
  visitedAt: Date | null;
  confirmedAt: Date | null;
  openedAt: Date | null;
  familyWords: string | null;
  consentAt: Date | null;
  expiresAt: Date;
  linkVersion: number;
  moment:
    | (MomentWords & {
        status: MomentStatus;
        version: number;
        author: string;
        authorId: string;
        returnNote: string | null;
        updatedAt: Date;
        approvedAt: Date | null;
        approvedBy: string | null;
      })
    | null;
}

type Row = Record<string, unknown> & {
  id: string;
  stage: Stage;
  level: number;
  entry_year: number;
  link_version: number;
};
/** Leadership signs as «Dirección»: no name of the school's direction reaches a family. */
const named = (t: string) =>
  `case when ${t}.role = 'leadership' then 'Dirección' else ${t}.display_name end`;
const SELECT = `select i.*, ${named("h")} as host, m.moment, m.child_words, m.behind, m.question,
    m.status, m.version, m.return_note, m.updated_at as moment_at, m.approved_at, m.author_id,
    ${named("a")} as author, ${named("ap")} as approver
  from public.admission_invitations i
  join public.staff h on h.id = i.host_id
  left join public.admission_moments m on m.invitation_id = i.id
  left join public.staff a on a.id = m.author_id
  left join public.staff ap on ap.id = m.approved_by`;

const date = (v: unknown) => (v ? new Date(v as string | Date) : null);
const text = (v: unknown) => (v as string | null) ?? null;
function toInvitation(r: Row): Invitation {
  return {
    id: r.id,
    familyName: r.family_name as string,
    childName: r.child_name as string,
    stage: r.stage,
    level: r.level,
    entryYear: r.entry_year,
    visitAt: date(r.visit_at)!,
    host: r.host as string,
    visitedAt: date(r.visited_at),
    confirmedAt: date(r.confirmed_at),
    openedAt: date(r.opened_at),
    familyWords: text(r.family_words),
    consentAt: date(r.consent_at),
    expiresAt: date(r.expires_at)!,
    linkVersion: r.link_version,
    moment: r.status
      ? {
          moment: r.moment as string,
          childWords: text(r.child_words),
          behind: r.behind as string,
          question: r.question as string,
          status: r.status as MomentStatus,
          version: r.version as number,
          author: r.author as string,
          authorId: r.author_id as string,
          returnNote: text(r.return_note),
          updatedAt: date(r.moment_at)!,
          approvedAt: date(r.approved_at),
          approvedBy: text(r.approver),
        }
      : null,
  };
}

export const invitationUrl = (i: { id: string; linkVersion: number }) =>
  `${env().APP_URL.replace(/\/$/, "")}/invitacion/${invitationToken(i.id, i.linkVersion)}`;

const expiry = (visitAt: Date) => new Date(visitAt.getTime() + KEEP_DAYS * 86_400_000);

/* ── The team ─────────────────────────────────────────────────────────────────────────── */

export function loadInvitations(actor: StaffActor, now: Date): Promise<Invitation[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<Row>(`${SELECT} where i.expires_at > $1 order by i.visit_at limit 300`, [
        now.toISOString(),
      ])
    ).map(toInvitation),
  );
}

export function loadInvitation(actor: StaffActor, id: string): Promise<Invitation | null> {
  return withActor(actor, async (tx) => {
    const row = await tx.maybeOne<Row>(`${SELECT} where i.id = $1`, [id]);
    return row && toInvitation(row);
  });
}

/** Who may receive a family: the people who work in admission. */
export function loadHosts(actor: StaffActor): Promise<{ id: string; name: string }[]> {
  return withActor(actor, (tx) =>
    tx.query<{ id: string; name: string }>(
      `select s.id, ${named("s")} as name from public.staff s
        where s.active and s.role in ('coordinator', 'leadership', 'admin') order by 2`,
    ),
  );
}

/** The stages this person may invite for: a coordinator's own, all for the rest. */
export function loadMyStages(actor: StaffActor): Promise<Stage[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<{ stage: Stage }>(
        "select s as stage from unnest(enum_range(null::public.stage)) s where app.works_admission(s)",
      )
    ).map((r) => r.stage),
  );
}

export function invite(actor: StaffActor, d: InviteInput, now: Date): Promise<string> {
  const [h, m] = d.time.split(":").map(Number) as [number, number];
  const visitAt = limaInstant(d.day, h, m);
  if (visitAt <= now) throw new Error("admission_visit_past");
  return withActor(actor, async (tx) => {
    const row = await tx.one<{ id: string }>(
      `insert into public.admission_invitations
         (family_name, child_name, stage, level, entry_year, visit_at, host_id, created_by,
          created_at, expires_at)
       values ($1, $2, $3, $4, $5, $6, $7, auth.uid(), $8, $9) returning id`,
      [
        d.familyName,
        d.childName,
        d.grade.stage,
        d.grade.level,
        d.entryYear,
        visitAt.toISOString(),
        d.hostId,
        now.toISOString(),
        expiry(visitAt).toISOString(),
      ],
    );
    return row.id;
  });
}

const changed = (rows: unknown[]) => {
  if (rows.length !== 1) throw new Error("admission_not_changed");
};

export const markVisited = (actor: StaffActor, id: string, now: Date) =>
  withActor(actor, async (tx) =>
    changed(
      await tx.query(
        `update public.admission_invitations set visited_at = $2
          where id = $1 and visited_at is null returning id`,
        [id, now.toISOString()],
      ),
    ),
  );

export const renewLink = (actor: StaffActor, id: string) =>
  withActor(actor, async (tx) =>
    changed(
      await tx.query(
        `update public.admission_invitations set link_version = link_version + 1
          where id = $1 returning id`,
        [id],
      ),
    ),
  );

export const deleteInvitation = (actor: StaffActor, id: string) =>
  withActor(actor, async (tx) =>
    changed(
      await tx.query("delete from public.admission_invitations where id = $1 returning id", [id]),
    ),
  );

export const saveMoment = (actor: StaffActor, d: MomentInput, now: Date) =>
  withActor(actor, async (tx) => {
    const values = [d.id, d.moment, d.childWords, d.behind, d.question, now.toISOString()];
    // Editing words that wait for approval takes them back to a draft first.
    const updated = await tx.query(
      `update public.admission_moments
          set moment = $2, child_words = $3, behind = $4, question = $5, updated_at = $6,
              status = 'borrador'
        where invitation_id = $1 returning invitation_id`,
      values,
    );
    if (updated.length === 0)
      await tx.query(
        `insert into public.admission_moments
           (invitation_id, author_id, moment, child_words, behind, question, updated_at)
         values ($1, auth.uid(), $2, $3, $4, $5, $6)`,
        values,
      );
    if (d.does === "enviar")
      changed(
        await tx.query(
          `update public.admission_moments set status = 'en_revision', return_note = null
            where invitation_id = $1 returning invitation_id`,
          [d.id],
        ),
      );
  });

/** Approves the version that was on the approver's screen, and no other. */
export const approveMoment = (actor: StaffActor, id: string, version: number, now: Date) =>
  withActor(actor, async (tx) =>
    changed(
      await tx.query(
        `update public.admission_moments
            set status = 'aprobado', approved_by = auth.uid(), approved_at = $3
          where invitation_id = $1 and version = $2 and status = 'en_revision'
          returning invitation_id`,
        [id, version, now.toISOString()],
      ),
    ),
  );

export const returnMoment = (actor: StaffActor, id: string, note: string) =>
  withActor(actor, async (tx) =>
    changed(
      await tx.query(
        `update public.admission_moments set status = 'borrador', return_note = $2
          where invitation_id = $1 and status = 'en_revision' returning invitation_id`,
        [id, note],
      ),
    ),
  );

/* ── The family, through its link ─────────────────────────────────────────────────────── */

async function byToken(tx: Tx, token: string, now: Date): Promise<Invitation | null> {
  const id = tokenId(token);
  if (!id) return null;
  const row = await tx.maybeOne<Row>(`${SELECT} where i.id = $1 and i.expires_at > $2`, [
    id,
    now.toISOString(),
  ]);
  if (!row || !tokenMatches(token, row.id, row.link_version)) return null;
  return toInvitation(row);
}

/** What the family may read: its own words and visit; a Momento only once it is approved. */
export async function readInvitation(token: string, now: Date): Promise<Invitation | null> {
  if (!tokenId(token)) return null;
  const i = await asSystem("admission.link.read", (tx) => byToken(tx, token, now));
  return i && { ...i, moment: i.moment?.status === "aprobado" ? i.moment : null };
}

export const markOpened = (token: string, now: Date) =>
  asSystem("admission.link.open", async (tx) => {
    const i = await byToken(tx, token, now);
    if (i && !i.openedAt)
      await tx.query("update public.admission_invitations set opened_at = $2 where id = $1", [
        i.id,
        now.toISOString(),
      ]);
    return i;
  });

/** Confirms the visit, with what the family tells the school and whether it may write. */
export const answerInvitation = (
  token: string,
  d: { words: string | null; consent: boolean },
  now: Date,
) =>
  asSystem("admission.link.answer", async (tx) => {
    const i = await byToken(tx, token, now);
    if (!i) throw new Error("admission_link_invalid");
    await tx.query(
      `update public.admission_invitations
          set confirmed_at = coalesce(confirmed_at, $2),
              family_words = coalesce($3, family_words),
              consent_at = case when $4 then coalesce(consent_at, $2) else consent_at end,
              consent_version = case when $4 then coalesce(consent_version, $5)
                                     else consent_version end
        where id = $1`,
      [i.id, now.toISOString(), d.words, d.consent, ADMISSION_CONSENT.version],
    );
  });

/** The family deletes everything the school kept from the visit. */
export const eraseInvitation = (token: string, now: Date) =>
  asSystem("admission.link.erase", async (tx) => {
    const i = await byToken(tx, token, now);
    if (i) await tx.query("delete from public.admission_invitations where id = $1", [i.id]);
  });

/** The daily job: what the family was told would be deleted by now, is. */
export const purgeInvitations = (now: Date) =>
  asSystem("admission.retention", async (tx) => {
    const rows = await tx.query(
      "delete from public.admission_invitations where expires_at <= $1 returning id",
      [now.toISOString()],
    );
    return { deleted: rows.length };
  });
