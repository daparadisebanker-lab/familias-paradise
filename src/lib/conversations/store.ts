import "server-only";

import { randomUUID } from "node:crypto";

import { withActor, type Actor, type StaffRole, type Tx } from "@/lib/db";
import { formatSection, studentShortName } from "@/lib/format";

import {
  orderForStaff,
  type ConversationHead,
  type Message,
  type NoteInput,
  type OpenInput,
  type Person,
  type Topic,
} from "./model";

type StaffActor = Extract<Actor, { kind: "staff" }>;
type GuardianActor = Extract<Actor, { kind: "guardian" }>;
type Someone = StaffActor | GuardianActor;

type HeadRow = {
  id: string;
  student_id: string;
  first_name: string;
  last_name: string;
  section_name: string;
  guardian_name: string;
  topic: Topic;
  subject: string;
  status: "abierta" | "cerrada";
  waiting_on: "colegio" | "familia" | null;
  waiting_since: Date | string | null;
  created_at: Date | string;
  last_message_at: Date | string | null;
};

const HEAD = `select c.id, c.student_id, h.first_name, h.last_name, h.section_name, h.guardian_name,
    c.topic, c.subject, c.status, c.waiting_on, c.waiting_since, c.created_at, c.last_message_at
  from public.conversations c
  join app.conversation_heads() h on h.conversation_id = c.id`;

const toHead = (r: HeadRow): ConversationHead => ({
  id: r.id,
  studentId: r.student_id,
  student: studentShortName(r.first_name, r.last_name),
  firstName: r.first_name,
  section: formatSection(r.section_name),
  guardian: r.guardian_name,
  topic: r.topic,
  subject: r.subject,
  open: r.status === "abierta",
  waitingOn: r.waiting_on,
  waitingSince: r.waiting_since ? new Date(r.waiting_since) : null,
  lastAt: new Date(r.last_message_at ?? r.created_at),
});

/** A guardian's conversations about one child, the latest first. */
export async function loadFamilyConversations(
  actor: GuardianActor,
  studentId?: string,
): Promise<ConversationHead[]> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<HeadRow>(
        `${HEAD} where $1::uuid is null or c.student_id = $1
          order by (c.status = 'abierta') desc, coalesce(c.last_message_at, c.created_at) desc limit 50`,
        [studentId ?? null],
      )
    ).map(toHead),
  );
}

export type StaffConversation = ConversationHead & { review: boolean };

/** Every conversation the staff member is in; `review`: someone asked them to look at it. */
export async function loadStaffConversations(actor: StaffActor): Promise<StaffConversation[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<HeadRow & { review: boolean }>(
      `select x.*, exists (
          select 1 from public.conversation_messages m
           where m.conversation_id = x.id and m.asks_staff_id = auth.uid()
             and not exists (select 1 from public.conversation_messages a where a.answers_id = m.id)
        ) as review
         from (${HEAD}) x order by coalesce(x.last_message_at, x.created_at) desc limit 200`,
    );
    return orderForStaff(rows.map((r) => ({ ...toHead(r), review: r.review })));
  });
}

export interface ConversationDetail {
  head: ConversationHead;
  messages: Message[];
  people: Person[];
  /** Staff only: from when this person reads it; null: from the start. */
  readsFrom: Date | null;
}

/** One conversation as this person may read it: null when it is not theirs. */
export async function loadConversation(
  actor: Someone,
  id: string,
): Promise<ConversationDetail | null> {
  return withActor(actor, async (tx) => {
    const head = await tx.maybeOne<HeadRow>(`${HEAD} where c.id = $1`, [id]);
    if (!head) return null;
    const people = (
      await tx.query<{
        staff_id: string;
        display_name: string;
        role: StaffRole;
        is_tutor: boolean;
        joined_at: Date | string;
        left_at: Date | string | null;
      }>("select * from app.conversation_people($1)", [id])
    ).map((p) => ({
      id: p.staff_id,
      name: p.display_name,
      role: p.role,
      tutor: p.is_tutor,
      joinedAt: new Date(p.joined_at),
      leftAt: p.left_at ? new Date(p.left_at) : null,
    }));
    const name = (staffId: string | null) =>
      staffId ? (people.find((p) => p.id === staffId)?.name ?? "El colegio") : null;
    const messages = (
      await tx.query<{
        id: string;
        visibility: "familia" | "interna";
        author_guardian_id: string | null;
        author_staff_id: string | null;
        body: string;
        note_to: string[] | null;
        asks_staff_id: string | null;
        answers_id: string | null;
        created_at: Date | string;
      }>(
        `select id, visibility, author_guardian_id, author_staff_id, body, note_to, asks_staff_id,
                answers_id, created_at
           from public.conversation_messages where conversation_id = $1 order by created_at, id`,
        [id],
      )
    ).map((m) => ({
      id: m.id,
      internal: m.visibility === "interna",
      fromFamily: m.author_guardian_id !== null,
      authorId: (m.author_guardian_id ?? m.author_staff_id)!,
      author: m.author_guardian_id ? head.guardian_name : name(m.author_staff_id)!,
      body: m.body,
      at: new Date(m.created_at),
      onlyFor: m.note_to ? m.note_to.map((s) => name(s)!) : null,
      asksId: m.asks_staff_id,
      asks: name(m.asks_staff_id),
      answersId: m.answers_id,
    }));
    let readsFrom: Date | null = null;
    if (actor.kind === "staff") {
      const r = await tx.one<{ at: Date | string | null }>(
        "select nullif(app.conversation_reads_from($1), '-infinity'::timestamptz) as at",
        [id],
      );
      readsFrom = r.at ? new Date(r.at) : null;
    }
    return { head: toHead(head), messages, people, readsFrom };
  });
}

/** Staff who may be invited and are not in the conversation now, by name. */
export async function loadInvitable(
  actor: StaffActor,
  conversationId: string,
): Promise<{ id: string; name: string; role: StaffRole }[]> {
  return withActor(actor, (tx) =>
    tx.query<{ id: string; name: string; role: StaffRole }>(
      `select t.id, t.display_name as name, t.role from public.staff t
        where t.active and t.role in ('teacher', 'tutor', 'coordinator', 'psychology')
          and t.id not in (select p.staff_id from app.conversation_people($1) p where p.left_at is null)
        order by t.role, t.display_name`,
      [conversationId],
    ),
  );
}

/** The families a teacher may write to: verified guardians of their sections' students. */
export async function loadAddressable(
  actor: StaffActor,
): Promise<
  { studentId: string; guardianId: string; student: string; guardian: string; section: string }[]
> {
  return withActor(actor, async (tx) =>
    (
      await tx.query<{
        student_id: string;
        guardian_id: string;
        first_name: string;
        last_name: string;
        guardian: string;
        section_name: string;
      }>(
        `select st.id as student_id, g.id as guardian_id, st.first_name, st.last_name,
                g.full_name as guardian, s.name as section_name
           from public.guardian_students gs
           join public.students st on st.id = gs.student_id
           join public.sections s on s.id = st.section_id
           join public.guardians g on g.id = gs.guardian_id
          where st.id in (select app.my_section_student_ids()) and st.active
            and gs.verified_at is not null and gs.revoked_at is null
          order by s.name, st.last_name, st.first_name, g.full_name`,
      )
    ).map((r) => ({
      studentId: r.student_id,
      guardianId: r.guardian_id,
      student: studentShortName(r.first_name, r.last_name),
      guardian: r.guardian,
      section: formatSection(r.section_name),
    })),
  );
}

/**
 * The instant for the next entry: `now`, or just after the last one. The demo clock can
 * stand still, and the order (and an invited person's «from here on») must hold anyway.
 */
async function nextInstant(tx: Tx, id: string, now: Date): Promise<string> {
  const { last } = await tx.one<{ last: Date | string | null }>(
    "select max(created_at) as last from public.conversation_messages where conversation_id = $1",
    [id],
  );
  const after = last ? new Date(last).getTime() + 1 : 0;
  return new Date(Math.max(now.getTime(), after)).toISOString();
}

async function write(
  tx: Tx,
  actor: Someone,
  id: string,
  body: string,
  at: string,
  note?: { to: string[] | null; asks: string | null; answers: string | null },
): Promise<void> {
  await tx.query(
    `insert into public.conversation_messages
       (id, conversation_id, visibility, author_guardian_id, author_staff_id, body, note_to,
        asks_staff_id, answers_id, created_at)
     values ($1, $2, $3, $4, $5, $6, $7::uuid[], $8, $9, $10::timestamptz)`,
    [
      randomUUID(),
      id,
      note ? "interna" : "familia",
      actor.kind === "guardian" ? actor.id : null,
      actor.kind === "staff" ? actor.id : null,
      body,
      note?.to ? `{${note.to.join(",")}}` : null,
      note?.asks ?? null,
      note?.answers ?? null,
      at,
    ],
  );
}

/** Opens a conversation with its first message; the child's tutor is in it from the start. */
export async function openConversation(
  actor: Someone,
  d: OpenInput & { guardianId: string },
  now: Date,
): Promise<string> {
  // The id is made here: the new row is readable only once its tutor or guardian is in it.
  const id = randomUUID();
  await withActor(actor, async (tx) => {
    await tx.query(
      `insert into public.conversations
         (id, student_id, guardian_id, topic, subject, opened_by, created_at)
       values ($1, $2, $3, $4, $5, $6, $7::timestamptz)`,
      [
        id,
        d.studentId,
        d.guardianId,
        d.topic,
        d.subject,
        actor.kind === "guardian" ? "familia" : "colegio",
        now.toISOString(),
      ],
    );
    await write(tx, actor, id, d.body, now.toISOString());
  });
  return id;
}

/** A message the other side reads. */
export async function sendMessage(
  actor: Someone,
  id: string,
  body: string,
  now: Date,
): Promise<void> {
  await withActor(actor, async (tx) => write(tx, actor, id, body, await nextInstant(tx, id, now)));
}

/** An internal note, a review asked of someone, or the answer to one. */
export async function addNote(actor: StaffActor, d: NoteInput, now: Date): Promise<void> {
  await withActor(actor, async (tx) =>
    write(tx, actor, d.id, d.body, await nextInstant(tx, d.id, now), {
      to: d.to.kind === "solo" ? [d.to.staff] : null,
      asks: d.to.kind === "revision" ? d.to.staff : null,
      answers: d.answers,
    }),
  );
}

/** Invites someone, with the earlier messages or only from here on, and tells them why. */
export async function invite(
  actor: StaffActor,
  d: { id: string; staffId: string; history: "todo" | "desde_ahora"; note: string },
  now: Date,
): Promise<void> {
  await withActor(actor, async (tx) => {
    const at = await nextInstant(tx, d.id, now);
    // «Todo» is all that the person inviting can read: nobody passes on more than that.
    await tx.query(
      `insert into public.conversation_members
         (conversation_id, staff_id, added_by, added_at, sees_from)
       values ($1, $2, auth.uid(), $3::timestamptz,
               case when $4 then nullif(app.conversation_reads_from($1), '-infinity'::timestamptz)
                    else $3::timestamptz end)`,
      [d.id, d.staffId, at, d.history === "todo"],
    );
    if (d.note)
      await write(tx, actor, d.id, d.note, at, { to: null, asks: d.staffId, answers: null });
    await tx.query("select app.audit($1, 'conversations', $2, $3::jsonb)", [
      "conversations.invited",
      d.id,
      JSON.stringify({ staff: d.staffId, history: d.history }),
    ]);
  });
}

/** Someone who was invited steps out, or whoever invited them takes them out. */
export async function leave(
  actor: StaffActor,
  id: string,
  staffId: string,
  now: Date,
): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query(
      `update public.conversation_members set left_at = $3::timestamptz
        where conversation_id = $1 and staff_id = $2 and left_at is null`,
      [id, staffId, now.toISOString()],
    ),
  );
}

export async function closeConversation(actor: StaffActor, id: string, now: Date): Promise<void> {
  await withActor(actor, (tx) =>
    tx.query("select app.close_conversation($1, $2::timestamptz)", [id, now.toISOString()]),
  );
}
