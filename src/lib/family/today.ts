import "server-only";

import { upcoming } from "@/lib/calendar/events";
import { lastDay } from "@/lib/calendar/month";
import { EVENT_KIND_LABEL } from "@/lib/calendar/types";
import { loadFamilyConversations } from "@/lib/conversations/store";
import type { Actor } from "@/lib/db";
import { formatShortDate, formatTime, limaDateKey, limaParts } from "@/lib/format";
import { PART_TITLE } from "@/lib/profile/model";
import { loadFamilyPending } from "@/lib/profile/store";
import { bellInstant, dayLine } from "@/lib/timetable/model";
import { loadTimetables } from "@/lib/timetable/store";

import { loadFamilyCalendar } from "./calendar";

/**
 * Inicio's «Hoy» (SIEWEB_REGISTER SW-04): what waits for this guardian, where each child is
 * in their timetable now, and the next date. A line exists only when a record says it: no
 * zeros and no filler. Each line opens the place it was read from.
 */
export interface TodayLine {
  id: string;
  kind: "mensaje" | "ficha" | "horario" | "fecha";
  label: string;
  text: string;
  href: string;
  /** Something the family is asked to do. */
  waits?: boolean;
}

export async function loadToday(
  actor: Extract<Actor, { kind: "guardian" }>,
  now: Date,
): Promise<TodayLine[]> {
  const today = limaDateKey(now);
  const p = limaParts(now);
  const hour = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
  const [talks, calendar, files] = await Promise.all([
    loadFamilyConversations(actor),
    loadFamilyCalendar(actor, now),
    loadFamilyPending(actor),
  ]);
  const children = calendar?.children ?? [];
  const events = calendar?.events ?? [];
  const off = (day: string) =>
    events.some((e) => e.kind === "feriado" && e.date <= day && lastDay(e) >= day);
  const tables = await loadTimetables(
    actor,
    children.map((c) => c.sectionId),
    now,
  );
  const at = (day: string, h: string) => formatTime(bellInstant(day, h));

  const lines: TodayLine[] = talks
    .filter((t) => t.open && t.waitingOn === "familia")
    .slice(0, 2)
    .map((t) => ({
      id: t.id,
      kind: "mensaje",
      label: `Mensaje sobre ${t.firstName}`,
      text: `El colegio le escribió: ${t.subject}`,
      href: `/comunicacion/${t.id}`,
      waits: true,
    }));
  // One line for the whole family, opening the first child whose file asks for something:
  // someone to call comes before anything else.
  const asks = files.filter((f) => f.parts.length > 0);
  const first = asks.find((f) => f.missing) ?? asks[0];
  if (first)
    lines.push({
      id: first.studentId,
      kind: "ficha",
      label: `La ficha de ${first.firstName}`,
      text: first.missing
        ? `Falta: ${PART_TITLE[first.missing].toLowerCase()}`
        : "Diga si sus datos siguen igual este año",
      href: `/ficha/${first.studentId}`,
      waits: true,
    });
  children.forEach((c) => {
    const t = tables.get(c.sectionId);
    const d = t ? dayLine(t, today, hour, off) : null;
    if (!d) return;
    const text =
      d.when === "luego"
        ? `${formatShortDate(bellInstant(d.day, d.first.start))}, ${at(d.day, d.first.start)}: ${d.first.title}`
        : [
            d.running ? `Ahora ${d.running}` : null,
            d.next ? `a las ${at(today, d.next.start)}, ${d.next.title}` : null,
          ]
            .filter(Boolean)
            .join("; ")
            .replace(/^./, (x) => x.toUpperCase());
    lines.push({
      id: c.id,
      kind: "horario",
      label: `Horario de ${c.firstName}`,
      text,
      href: `/horario?hijo=${c.id}`,
    });
  });
  const next = upcoming(events, now, 20).find((e) => e.kind !== "momento");
  if (next)
    lines.push({
      id: next.id,
      kind: "fecha",
      label: EVENT_KIND_LABEL[next.kind],
      text: `${formatShortDate(new Date(`${next.date}T12:00:00-05:00`))}: ${next.title}`,
      href: "/calendario",
    });
  return lines;
}
