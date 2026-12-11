import { addDays, limaInstant } from "@/lib/format";

import { YEAR_STARTS_ON } from "./data";

/** The seed's school calendar: Monday of week n, its Friday, and the Friday 4:00 p. m. send. */
export const weekStart = (n: number) => addDays(YEAR_STARTS_ON, 7 * (n - 1));
export const weekFriday = (n: number) => addDays(weekStart(n), 4);
export const sendAt = (n: number) => limaInstant(weekFriday(n), 16, 0);
export const at = (day: string, hour: number, minute = 0) => limaInstant(day, hour, minute);
export const plusMinutes = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);
/** Day of the week of a YYYY-MM-DD date: Monday = 1 … Sunday = 7. */
export const isoDow = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
};
