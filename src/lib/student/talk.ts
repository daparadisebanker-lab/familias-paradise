import { z } from "zod";

import { withActor } from "@/lib/db";

import type { TutorRef } from "./class-codes";

/**
 * The tutor's side of "Hablar con mi tutoría": open requests from students of the sections
 * they tutor, and marking one as attended. A request carries no text. RLS (migration 0700)
 * limits both to the section tutor; seen_by is always the acting tutor.
 */
export interface TalkRequest {
  id: string;
  student_id: string;
  name: string;
  section: string;
  created_at: Date;
}

export async function openTalkRequests(tutor: TutorRef): Promise<TalkRequest[]> {
  return withActor(tutor, (tx) =>
    tx.query<TalkRequest & Record<string, unknown>>(
      `select r.id, r.student_id, st.first_name || ' ' || left(st.last_name, 1) || '.' as name,
              s.name as section, r.created_at
         from public.student_talk_requests r
         join public.students st on st.id = r.student_id
         join public.sections s on s.id = st.section_id
        where r.seen_at is null
        order by r.created_at`,
    ),
  );
}

export const seenInput = z.object({ requestId: z.uuid() });

/** Mark a request attended. Returns false when it is not one this tutor can see. */
export async function markTalkSeen(
  tutor: TutorRef,
  raw: z.input<typeof seenInput>,
  now: Date,
): Promise<boolean> {
  const { requestId } = seenInput.parse(raw);
  const rows = await withActor(tutor, (tx) =>
    tx.query(
      `update public.student_talk_requests set seen_at = $2, seen_by = $3
        where id = $1 and seen_at is null returning id`,
      [requestId, now, tutor.id],
    ),
  );
  return rows.length === 1;
}
