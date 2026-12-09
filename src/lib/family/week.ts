import { addDays, formatTime, limaDateKey, limaParts } from "@/lib/format";

/** A school week as the family screens need it (dates as "YYYY-MM-DD"). */
export interface WeekInfo {
  id: string;
  number: number;
  school_year: number;
  starts_on: string;
  ends_on: string;
  send_at: Date;
  is_holiday: boolean;
  holiday_label: string | null;
}

const WEEKDAYS_LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS_LONG = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "setiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** The school week that contains `now` in Lima (Monday to Sunday), if any. */
export function weekAt(weeks: readonly WeekInfo[], now: Date): WeekInfo | null {
  const today = limaDateKey(now);
  return weeks.find((w) => w.starts_on <= today && today <= addDays(w.starts_on, 6)) ?? null;
}

/** The next delivery time after `now` (holiday weeks have no cycle). */
export function nextArrival(weeks: readonly WeekInfo[], now: Date): Date | null {
  const t = now.getTime();
  const next = weeks
    .filter((w) => !w.is_holiday && w.send_at.getTime() > t)
    .sort((a, b) => a.send_at.getTime() - b.send_at.getTime())[0];
  return next?.send_at ?? null;
}

/**
 * "el viernes 28, 4:00 p. m." in the same month as `now`; "el viernes 4 de junio, 4:00 p. m."
 * otherwise; "hoy, 4:00 p. m." on the day itself.
 */
export function formatArrival(at: Date, now: Date): string {
  const a = limaParts(at);
  const n = limaParts(now);
  // Non-breaking spaces: "4:00 p. m." never splits across lines.
  const time = formatTime(at).replace(/ /g, "\u00a0");
  if (limaDateKey(at) === limaDateKey(now)) return `hoy, ${time}`;
  const day =
    a.month === n.month && a.year === n.year
      ? `${WEEKDAYS_LONG[a.weekday]} ${a.day}`
      : `${WEEKDAYS_LONG[a.weekday]} ${a.day} de ${MONTHS_LONG[a.month - 1]}`;
  return `el ${day}, ${time}`;
}
