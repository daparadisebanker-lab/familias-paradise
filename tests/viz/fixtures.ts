// Fictional calendars for the figure helpers: the seed's year (40 weeks from Monday 1 March
// 2027, week 4 a holiday) and small hand-made axes.
import { addDays } from "@/lib/format";
import { weekAxis, type WeekRowLike } from "@/lib/viz";

export function yearRows(count = 40, holiday = 4): WeekRowLike[] {
  return Array.from({ length: count }, (_, i) => {
    const starts_on = addDays("2027-03-01", i * 7);
    return {
      number: i + 1,
      starts_on,
      ends_on: addDays(starts_on, 4),
      is_holiday: i + 1 === holiday,
      holiday_label: i + 1 === holiday ? "Feriado largo" : null,
    };
  });
}

/** An axis of `count` weeks with today at `today` and holidays at the given numbers. */
export function axis(count: number, today: number | null, holidays: number[] = []) {
  return weekAxis(
    yearRows(count, -1).map((w) => ({
      ...w,
      is_holiday: holidays.includes(w.number),
      holiday_label: holidays.includes(w.number) ? "Feriado" : null,
    })),
    today,
  );
}
