import { z } from "zod";

import { limaInstant } from "@/lib/format";

/**
 * Timetables (migration 1002, SIEWEB_REGISTER SW-07) as plain data: a stage's bell hours and
 * a section's blocks. Pure: one model for the family, the teacher and the coordinator, so
 * no timetable has a format of its own.
 */
export const WEEKDAYS = [1, 2, 3, 4, 5] as const;
export const WEEKDAY_NAMES: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
};

export interface Period {
  position: number;
  kind: "clase" | "recreo" | "almuerzo";
  label: string;
  /** «07:45». */
  start: string;
  end: string;
}

export interface Block {
  weekday: number;
  position: number;
  subjectId: string | null;
  title: string;
  teacherId: string | null;
  teacher: string | null;
  /** Null: the section's own classroom. */
  room: string | null;
  /** The teacher's week: the section the block belongs to. */
  section?: string;
}

export interface Timetable {
  id: string;
  sectionId: string;
  startsOn: string;
  draft: boolean;
  example: boolean;
  periods: Period[];
  blocks: Block[];
}

export type Clash = {
  weekday: number;
  position: number;
  kind: "docente" | "aula";
  who: string;
  section: string;
};

/** «7:45 a. m.» from a bell hour, through the app's one time format. */
export function bellInstant(day: string, hour: string): Date {
  const [h, m] = hour.split(":").map(Number) as [number, number];
  return limaInstant(day, h, m);
}

/** A weekday's list in the order of the bell: breaks, blocks and free hours. */
export function dayPlan(
  t: Pick<Timetable, "periods" | "blocks">,
  weekday: number,
): { period: Period; block: Block | null }[] {
  return t.periods.map((period) => ({
    period,
    block: t.blocks.find((b) => b.weekday === weekday && b.position === period.position) ?? null,
  }));
}

/** The bell period at an hour «10:05», if the bell is running. */
export function periodAt(periods: readonly Period[], hour: string): Period | null {
  return periods.find((p) => p.start <= hour && hour < p.end) ?? null;
}

/** Weekly blocks per course against the curriculum's hours, where the curriculum says them. */
export function hoursPerCourse(
  courses: readonly { id: string; name: string; hours: number | null }[],
  blocks: readonly Block[],
): { id: string; name: string; placed: number; hours: number | null; off: boolean }[] {
  return courses.map((c) => {
    const placed = blocks.filter((b) => b.subjectId === c.id).length;
    return { ...c, placed, off: c.hours !== null && placed !== c.hours };
  });
}

/** «Falta 1 de 7» / «Sobran 2 de 7», in words the coordinator can act on. */
export function hoursWords(c: { placed: number; hours: number | null }): string {
  if (c.hours === null) return `${c.placed} ${c.placed === 1 ? "hora" : "horas"}`;
  if (c.placed === c.hours) return `${c.placed} de ${c.hours} horas`;
  return c.placed < c.hours
    ? `Faltan ${c.hours - c.placed} de ${c.hours} horas`
    : `Sobran ${c.placed - c.hours}: son ${c.hours} horas`;
}

export const blockInput = z.object({
  sectionId: z.uuid(),
  timetableId: z.uuid(),
  weekday: z.coerce.number().int().min(1).max(5),
  position: z.coerce.number().int().min(1).max(14),
  /** A course id, or «» for an activity with its own name. */
  subjectId: z.string().max(40),
  activity: z.string().trim().max(40, "La actividad: hasta 40 letras."),
  teacherId: z.union([z.uuid(), z.literal("")]),
  room: z.string().trim().max(40, "El ambiente: hasta 40 letras."),
});
export type BlockInput = z.infer<typeof blockInput>;

/**
 * What a child's timetable says at this minute, for one line on Inicio: the class that is
 * running and the one after it; once the day is over, how the next school day starts. Null
 * without blocks. `off` says a day has no classes (a holiday).
 */
export function dayLine(
  t: Pick<Timetable, "periods" | "blocks">,
  today: string,
  hour: string,
  off: (day: string) => boolean = () => false,
):
  | { when: "ahora"; running: string | null; next: { title: string; start: string } | null }
  | { when: "luego"; day: string; first: { title: string; start: string } }
  | null {
  const on = (day: string) => {
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    if (weekday < 1 || weekday > 5 || off(day)) return [];
    if (!t.blocks.some((b) => b.weekday === weekday)) return [];
    return dayPlan(t, weekday).flatMap(({ period: p, block }) =>
      block
        ? [{ title: block.title, start: p.start, end: p.end }]
        : p.kind === "clase"
          ? []
          : [{ title: p.label, start: p.start, end: p.end }],
    );
  };
  const hours = on(today);
  const last = hours.at(-1);
  if (last && hour < last.end) {
    const next = hours.find((h) => h.start > hour);
    return {
      when: "ahora",
      running: hours.find((h) => h.start <= hour && hour < h.end)?.title ?? null,
      next: next ? { title: next.title, start: next.start } : null,
    };
  }
  for (let i = 1; i <= 10; i++) {
    const day = new Date(Date.parse(`${today}T12:00:00Z`) + i * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const first = on(day)[0];
    if (first) return { when: "luego", day, first: { title: first.title, start: first.start } };
  }
  return null;
}
