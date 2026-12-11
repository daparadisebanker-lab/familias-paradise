import "server-only";

import { loadEvents } from "@/lib/academics/events";
import type { CalendarEvent } from "@/lib/calendar/types";
import { withActor, type Actor } from "@/lib/db";
import { formatShortDate, formatThreadLabel, limaDateKey, limaParts } from "@/lib/format";

import { capitalise, tutorRoleLine } from "../addressing";
import { childIn, MONTHS_LONG, type SpaceChild } from "./child";
import { DELIVERED } from "./sql";
import type { SpacePanelData } from "./types";
import { spaceHref, spaceName } from "./types";

/**
 * Comunicación: the family's conversation with the tutor about one child. One thread per
 * child, not a feed: each delivered Momento is the school's turn, under it what this
 * guardian answered (public.replies, their own only: RLS) and the tutor's answer that the
 * product records today, that the reply was read (acknowledged_at, by whom), and the
 * requests for a conversation (public.conversation_requests) with when they were attended.
 * The section's notices come from public.school_events, read as the guardian.
 */

export interface ThreadReply {
  id: string;
  text: string | null;
  transcript: string | null;
  audioSeconds: number | null;
  at: Date;
  readAt: Date | null;
  readBy: string | null;
}

export interface ThreadRequest {
  kind: "conversacion" | "acepta_propuesta";
  at: Date;
  attendedAt: Date | null;
  attendedBy: string | null;
}

export interface ThreadTurn {
  id: string;
  week: number;
  label: string;
  /** The Friday it arrived (the week's last day). */
  day: string;
  moment: string;
  question: string;
  hard: boolean;
  replies: ThreadReply[];
  requests: ThreadRequest[];
}

export interface Conversation {
  child: SpaceChild;
  /** Delivered Momentos of the school year, newest first. */
  turns: ThreadTurn[];
  /** The school's notices that reach the child's section, from the year's start, by date. */
  notices: CalendarEvent[];
  /** The latest school weeks begun (for the panel figure), oldest first. */
  recentWeeks: number[];
}

export async function loadConversation(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<Conversation | null> {
  if (actor.kind !== "guardian") return null;
  const base = await withActor(actor, async (tx) => {
    const child = await childIn(tx, studentId);
    if (!child) return null;
    const windows = await tx.query<{
      id: string;
      number: number;
      ends_on: string;
      moment: string;
      question: string;
      stage_variant: string;
    }>(
      `select w.id, wk.number, wk.ends_on::text as ends_on, w.moment, w.question,
              w.stage_variant::text as stage_variant
         from public.windows w join public.weeks wk on wk.id = w.week_id
        where w.student_id = $1 and wk.school_year = $2 and w.status in ${DELIVERED}
          and w.moment is not null and w.question is not null
        order by wk.number desc`,
      [child.id, child.schoolYear],
    );
    const ids = windows.map((w) => w.id);
    const replies = ids.length
      ? await tx.query<{
          id: string;
          window_id: string;
          text: string | null;
          transcript: string | null;
          audio_seconds: number | null;
          created_at: Date | string;
          acknowledged_at: Date | string | null;
          read_by: string | null;
        }>(
          `select r.id, r.window_id, r.text, r.transcript, r.audio_seconds::float8 as audio_seconds,
                  r.created_at, r.acknowledged_at, sf.display_name as read_by
             from public.replies r left join public.staff sf on sf.id = r.acknowledged_by
            where r.window_id = any($1::uuid[]) and r.guardian_id = $2
            order by r.created_at`,
          [ids, actor.id],
        )
      : [];
    const requests = ids.length
      ? await tx.query<{
          window_id: string;
          kind: "conversacion" | "acepta_propuesta";
          created_at: Date | string;
          acknowledged_at: Date | string | null;
          attended_by: string | null;
        }>(
          `select c.window_id, c.kind, c.created_at, c.acknowledged_at,
                  sf.display_name as attended_by
             from public.conversation_requests c
             left join public.staff sf on sf.id = c.acknowledged_by
            where c.window_id = any($1::uuid[]) and c.guardian_id = $2
            order by c.created_at`,
          [ids, actor.id],
        )
      : [];
    const begun = await tx.query<{ number: number; starts_on: string }>(
      `select number, starts_on::text as starts_on from public.weeks
        where school_year = $1 and starts_on <= $2::date and not is_holiday
        order by number desc limit 8`,
      [child.schoolYear, limaDateKey(now)],
    );
    const turns: ThreadTurn[] = windows.map((w) => ({
      id: w.id,
      week: Number(w.number),
      label: formatThreadLabel({ number: Number(w.number), ends_on: w.ends_on }),
      day: w.ends_on,
      moment: w.moment,
      question: w.question,
      hard: w.stage_variant === "dificil",
      replies: replies
        .filter((r) => r.window_id === w.id)
        .map((r) => ({
          id: r.id,
          text: r.text,
          transcript: r.transcript,
          audioSeconds: r.audio_seconds === null ? null : Number(r.audio_seconds),
          at: new Date(r.created_at),
          readAt: r.acknowledged_at ? new Date(r.acknowledged_at) : null,
          readBy: r.read_by,
        })),
      requests: requests
        .filter((c) => c.window_id === w.id)
        .map((c) => ({
          kind: c.kind,
          at: new Date(c.created_at),
          attendedAt: c.acknowledged_at ? new Date(c.acknowledged_at) : null,
          attendedBy: c.attended_by,
        })),
    }));
    const firstDay = await tx.maybeOne<{ starts_on: string }>(
      "select min(starts_on)::text as starts_on from public.weeks where school_year = $1",
      [child.schoolYear],
    );
    return {
      child,
      turns,
      recentWeeks: begun.map((b) => Number(b.number)).reverse(),
      from: firstDay?.starts_on ?? limaDateKey(now),
    };
  });
  if (!base) return null;
  const events = await loadEvents(actor, {
    from: base.from,
    sectionId: base.child.sectionId,
    limit: 100,
  });
  return {
    child: base.child,
    turns: base.turns,
    recentWeeks: base.recentWeeks,
    notices: events.filter((e) => e.kind !== "momento"),
  };
}

/** «21 de mayo». */
export function dayMonth(input: Date | string): string {
  const p = limaParts(input);
  return `${p.day} de ${MONTHS_LONG[p.month - 1]}`;
}

/** The Comunicación panel from the thread. Pure (unit tested). */
export function comunicacionPanel(c: Conversation): SpacePanelData {
  const { child } = c;
  const tutor = tutorRoleLine(child.tutorTitle);
  const latest = c.turns[0];
  const delivered = new Set(c.turns.map((t) => t.week));
  const figure: SpacePanelData["figure"] = {
    kind: "conversacion",
    weeks: c.recentWeeks.map((week) => {
      const turn = c.turns.find((t) => t.week === week);
      return {
        week,
        momento: delivered.has(week),
        replied: (turn?.replies.length ?? 0) > 0,
        read: (turn?.replies ?? []).some((r) => r.readAt),
      };
    }),
  };
  const base = {
    key: "comunicacion" as const,
    name: spaceName("comunicacion", child.stage),
    href: spaceHref("comunicacion", child.id, child.stage),
    figure,
  };
  if (!latest) {
    return {
      ...base,
      state: { kind: "sin_registros", label: "Todavía sin Momentos" },
      sentence: `Cuando llegue el primer Momento de ${child.firstName}, aquí estará su conversación con ${tutor}.`,
      source: "Momento de la semana · cada viernes",
    };
  }
  const reply = latest.replies.at(-1);
  if (!reply) {
    return {
      ...base,
      state: { kind: "pendiente", label: "Pendiente de su respuesta" },
      sentence: `El Momento del ${dayMonth(latest.day)} espera su respuesta.`,
      source: `Momento de la semana · ${formatShortDate(latest.day)}`,
    };
  }
  if (reply.readAt) {
    return {
      ...base,
      state: { kind: "al_dia", label: "Al día" },
      sentence: `${capitalise(tutor)} leyó su respuesta el ${dayMonth(reply.readAt)}.`,
      source: `Su respuesta · ${formatShortDate(reply.at)}`,
    };
  }
  return {
    ...base,
    state: { kind: "en_curso", label: "Respuesta enviada" },
    sentence: `Usted respondió el Momento del ${dayMonth(latest.day)}; ${tutor} aún no lee su respuesta.`,
    source: `Su respuesta · ${formatShortDate(reply.at)}`,
  };
}

export async function loadComunicacionPanel(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<SpacePanelData | null> {
  const c = await loadConversation(actor, studentId, now);
  return c ? comunicacionPanel(c) : null;
}
