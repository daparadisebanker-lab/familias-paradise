import { longDayLabel } from "@/lib/calendar/month";
import { limaParts } from "@/lib/format";

import { cn } from "../ui/cn";

/**
 * The date block: a leaf of a desk calendar. A band with the month, then the day in
 * the large serif, then (optionally) the weekday and one short label ("4:00 p. m.").
 * Three sizes and three surfaces (paper, night, the stage tint); soft corners and a control shadow, no
 * border: the band and the leaf are told apart by surface alone. The visible parts are
 * hidden from screen readers, which hear the whole date once («viernes 28 de mayo de 2027»).
 * Server component; a date is a plain Lima day, "YYYY-MM-DD".
 */

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"];
const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

export type DateBlockSize = "sm" | "md" | "lg";
export type DateBlockSurface = "paper" | "night" | "stage";

const SIZE: Record<DateBlockSize, { leaf: string; band: string; day: string; body: string }> = {
  sm: {
    leaf: "min-w-12",
    band: "px-2 text-11 leading-[1.5]",
    day: "text-24 leading-none",
    body: "gap-1 px-2 pt-1 pb-2",
  },
  md: {
    leaf: "min-w-16",
    band: "px-2 py-1 text-11 leading-[1.5]",
    day: "text-38 leading-none",
    body: "gap-1 px-3 pt-2 pb-3",
  },
  lg: {
    leaf: "min-w-24",
    band: "px-3 py-1 text-12 leading-[1.5]",
    day: "text-60 leading-[0.95] tracking-[-0.02em]",
    body: "gap-2 px-4 pt-3 pb-4",
  },
};

const EVEN: Record<DateBlockSize, string> = { sm: "min-w-16", md: "min-w-24", lg: "min-w-[128px]" };

const SURFACE: Record<DateBlockSurface, { leaf: string; band: string; small: string }> = {
  paper: {
    leaf: "bg-paper text-night shadow-(--shadow-control)",
    band: "bg-night text-on-night",
    small: "text-muted",
  },
  night: {
    leaf: "bg-night text-on-night",
    band: "bg-night-soft text-on-night-muted",
    small: "text-on-night-muted",
  },
  stage: { leaf: "bg-stage-tint text-night", band: "bg-night text-on-night", small: "text-night" },
};

/** «del lunes 26 al viernes 30 de abril de 2027» for a range; the long day otherwise. */
function spokenDate(date: string, end?: string): string {
  if (!end || end <= date) return longDayLabel(date);
  return `del ${longDayLabel(date).replace(/ de \d{4}$/, "")} al ${longDayLabel(end)}`;
}

export interface DateBlockProps {
  /** Lima day, "YYYY-MM-DD". */
  date: string;
  /** Last day of a range, inclusive: the leaf shows "26–30". */
  end?: string;
  size?: DateBlockSize;
  surface?: DateBlockSurface;
  /** Show the weekday under the day ("vie"; for a range, the first and last: "lun–vie"). */
  weekday?: boolean;
  /** One short line under the day ("4:00 p. m.", "Hoy"). Read aloud after the date. */
  label?: string;
  /** Show the year in the band ("may 2027"), for dates outside the current school year. */
  year?: boolean;
  /**
   * One width for every block of a list, wide enough for a range or a time, so the words
   * beside the blocks line up (sm 64 px, md 96 px, lg 128 px at least).
   */
  even?: boolean;
  className?: string;
}

export function DateBlock({
  date,
  end,
  size = "md",
  surface = "paper",
  weekday = false,
  label,
  year = false,
  even = false,
  className,
}: DateBlockProps) {
  const a = limaParts(date);
  const range = end && end > date ? limaParts(end) : null;
  const s = SIZE[size];
  const t = SURFACE[surface];
  const month =
    range && range.month !== a.month
      ? `${MONTHS[a.month - 1]}–${MONTHS[range.month - 1]}`
      : MONTHS[a.month - 1];
  const day = range ? `${a.day}–${range.day}` : String(a.day);
  const dow = range ? `${WEEKDAYS[a.weekday]}–${WEEKDAYS[range.weekday]}` : WEEKDAYS[a.weekday];
  return (
    <time
      dateTime={range ? `${date}/${end}` : date}
      data-size={size}
      data-surface={surface}
      className={cn(
        "inline-flex shrink-0 flex-col self-start overflow-hidden rounded-block text-center align-top",
        even ? EVEN[size] : s.leaf,
        t.leaf,
        className,
      )}
    >
      <span className="sr-only">{spokenDate(date, range ? end : undefined)}</span>
      <span
        aria-hidden="true"
        className={cn(
          "block type-record font-medium whitespace-nowrap first-letter:uppercase",
          s.band,
          t.band,
        )}
      >
        {month}
        {year ? ` ${range ? range.year : a.year}` : null}
      </span>
      <span className={cn("flex flex-col items-center", s.body)}>
        <span
          aria-hidden="true"
          className={cn(
            "block font-voice font-semibold whitespace-nowrap [font-variant-numeric:lining-nums]",
            s.day,
          )}
        >
          {day}
        </span>
        {weekday ? (
          <span
            aria-hidden="true"
            className={cn(
              "block type-record text-12 leading-[1.5] whitespace-nowrap first-letter:uppercase",
              t.small,
            )}
          >
            {dow}
          </span>
        ) : null}
        {label ? (
          <span
            className={cn(
              "block type-record text-12 leading-[1.5] whitespace-nowrap first-letter:uppercase",
              t.small,
            )}
          >
            <span className="sr-only">, </span>
            {label}
          </span>
        ) : null}
      </span>
    </time>
  );
}
