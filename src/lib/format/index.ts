/**
 * es-PE formatting in America/Lima (E0-06). Every date the product shows goes through
 * here, so the voice stays exact: "Vie 21 may", "4:00 p. m.", "Sem 12 · 17–21 may".
 * The spaces inside a date, a time, a week number or a section ("4:00 p. m.", "Mié 19 may",
 * "Sem 12", "4.º B") are no-break spaces (U+00A0), so a line never ends in "p." or "Sem".
 * The long date ("viernes 28 de mayo") keeps plain spaces: it goes into message templates.
 * Peru has no daylight saving time (UTC−5 all year), but we still go through Intl with the
 * IANA zone rather than a fixed offset.
 */
export const TIME_ZONE = "America/Lima";
export const LOCALE = "es-PE";

const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;
const WEEKDAYS_LONG = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
] as const;
const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "set",
  "oct",
  "nov",
  "dic",
] as const;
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
] as const;

export interface LimaParts {
  year: number;
  month: number; // 1–12
  day: number;
  weekday: number; // 0 = Sunday
  hour: number; // 0–23
  minute: number;
}

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  hourCycle: "h23",
  weekday: "short",
});
const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** No-break space: joins the parts of a date, a time or a section on one line. */
export const NBSP = "\u00a0";

/** A plain calendar date ("2027-05-21") is a day, not an instant: read it as-is. */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export type DateInput = Date | string;

/** Calendar parts of an instant in Lima, or of a plain "YYYY-MM-DD" date. */
export function limaParts(input: DateInput): LimaParts {
  if (typeof input === "string") {
    const m = ISO_DATE.exec(input);
    if (m) {
      const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
      const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
      return { year, month, day, weekday, hour: 0, minute: 0 };
    }
    input = new Date(input);
  }
  if (Number.isNaN(input.getTime())) throw new RangeError("Invalid date");
  const parts: Record<string, string> = {};
  for (const p of partsFormatter.formatToParts(input)) parts[p.type] = p.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: WEEKDAY_INDEX[parts.weekday ?? "Sun"] ?? 0,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

/** "YYYY-MM-DD" of the instant's calendar day in Lima. */
export function limaDateKey(input: DateInput): string {
  const p = limaParts(input);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** "Vie 21 may" */
export function formatShortDate(input: DateInput): string {
  const p = limaParts(input);
  return `${WEEKDAYS[p.weekday]}${NBSP}${p.day}${NBSP}${MONTHS[p.month - 1]}`;
}

/** "21 may" */
export function formatDayMonth(input: DateInput): string {
  const p = limaParts(input);
  return `${p.day}${NBSP}${MONTHS[p.month - 1]}`;
}

/** "12 de setiembre de 2017": a birth date, or the day a value was given, needs its year. */
export function formatDate(input: DateInput): string {
  const p = limaParts(input);
  return `${p.day} de ${MONTHS_LONG[p.month - 1]} de ${p.year}`;
}

/** "viernes 28 de mayo" */
export function formatLongDate(input: DateInput): string {
  const p = limaParts(input);
  return `${WEEKDAYS_LONG[p.weekday]} ${p.day} de ${MONTHS_LONG[p.month - 1]}`;
}

/** "4:00 p. m.", "9:05 a. m.", "12:00 p. m." (es-PE style). */
export function formatTime(input: DateInput): string {
  const p = limaParts(input);
  const suffix = p.hour < 12 ? `a.${NBSP}m.` : `p.${NBSP}m.`;
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  return `${h12}:${String(p.minute).padStart(2, "0")}${NBSP}${suffix}`;
}

/** "Vie 21 may · 4:00 p. m." */
export function formatDateTime(input: DateInput): string {
  return `${formatShortDate(input)} · ${formatTime(input)}`;
}

/** Week label for the top bar: "Sem 12 · 17–21 may"; across months "Sem 5 · 29 mar–2 abr". */
export function formatWeekLabel(week: {
  number: number;
  starts_on: string;
  ends_on: string;
}): string {
  return `Sem${NBSP}${week.number} · ${formatDayRange(week.starts_on, week.ends_on)}`;
}

/** "17–21 may" or "26 abr–1 may" (en dash, no spaces). */
export function formatDayRange(start: DateInput, end: DateInput): string {
  const a = limaParts(start);
  const b = limaParts(end);
  if (a.month === b.month && a.year === b.year) {
    return `${a.day}–${b.day}${NBSP}${MONTHS[b.month - 1]}`;
  }
  return `${a.day}${NBSP}${MONTHS[a.month - 1]}–${b.day}${NBSP}${MONTHS[b.month - 1]}`;
}

/** Thread label: "Sem 12 · 21 may" (week number and its Friday). */
export function formatThreadLabel(week: { number: number; ends_on: string }): string {
  return `Sem${NBSP}${week.number} · ${formatDayMonth(week.ends_on)}`;
}

/**
 * Fixed interface copy: a one-letter word ("y", "a", "o", "e", "u") never ends a line; it
 * is tied to the word after it. For the product's own sentences, not for what people wrote.
 */
export function tieShortWords(text: string): string {
  return text.replace(/(^|[\s«(])([aeouyAEOUY]) (?=\S)/g, `$1$2${NBSP}`);
}

/** Section name with its parts held together: "4.º B", "Sala de 4 años". */
export function formatSection(name: string): string {
  return name
    .replace(/(\.º|\.ª) /g, `$1${NBSP}`)
    .replace(/ (\d+) (años?)$/, ` $1${NBSP}$2`)
    .replace(/^(Sala de) /, `$1${NBSP}`);
}

/**
 * Staff display name as families read it: "Prof. Lucía M." from honorific, first name and
 * surname. Never the full surname.
 */
export function staffDisplayName(input: {
  honorific: string;
  firstName: string;
  lastName: string;
}): string {
  const initial = input.lastName.trim().charAt(0).toLocaleUpperCase(LOCALE);
  return `${input.honorific.trim()} ${input.firstName.trim()} ${initial}.`;
}

/** "Prof. Lucía M., su tutora" — the signature line under a moment. */
export function staffSignature(displayName: string, roleLine: string): string {
  return `${displayName}, ${roleLine}`;
}

/** Student in staff lists: "Valentina Q." */
export function studentShortName(firstName: string, lastName: string): string {
  return `${firstName.trim()} ${lastName.trim().charAt(0).toLocaleUpperCase(LOCALE)}.`;
}

/** Age in whole years on a given Lima day ("9 años"). */
export function ageOn(birthDate: string, on: DateInput): number {
  const b = limaParts(birthDate);
  const d = limaParts(on);
  let age = d.year - b.year;
  if (d.month < b.month || (d.month === b.month && d.day < b.day)) age -= 1;
  return age;
}

export function formatAge(years: number): string {
  return years === 1 ? "1 año" : `${years} años`;
}

/** Audio duration "0:08". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Spanish number words for small counts used in headlines ("Once viernes", "Dieciocho Momentos"). */
const NUMBER_WORDS = [
  "cero",
  "una",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
  "diez",
  "once",
  "doce",
  "trece",
  "catorce",
  "quince",
  "dieciséis",
  "diecisiete",
  "dieciocho",
  "diecinueve",
  "veinte",
] as const;

/**
 * Number word for 0–20; digits above that. Feminine by default (semanas, respuestas: «una»);
 * `"m"` for a masculine noun (Momentos, estudiantes: «un»). Only 1 differs.
 */
export function numberWord(n: number, capitalised = false, gender: "f" | "m" = "f"): string {
  const word =
    n === 1 && gender === "m"
      ? "un"
      : Number.isInteger(n) && n >= 0 && n <= 20
        ? NUMBER_WORDS[n]!
        : String(n);
  return capitalised ? word.charAt(0).toLocaleUpperCase(LOCALE) + word.slice(1) : word;
}

/**
 * The instant for a Lima wall-clock time on a calendar day: limaInstant("2027-05-21", 16, 0)
 * is Friday 21 May 2027, 4:00 p. m. in Lima (21:00 UTC).
 */
export function limaInstant(day: string, hour: number, minute = 0): Date {
  const m = ISO_DATE.exec(day);
  if (!m) throw new RangeError(`Expected YYYY-MM-DD, got ${day}`);
  // Lima is UTC−5 with no DST since 1994; verify through Intl to stay honest.
  const guess = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hour + 5, minute));
  const p = limaParts(guess);
  if (p.hour !== hour || p.minute !== minute || limaDateKey(guess) !== day) {
    throw new Error("America/Lima offset changed; update limaInstant()");
  }
  return guess;
}

/** Add whole days to a "YYYY-MM-DD" date. */
export function addDays(day: string, days: number): string {
  const m = ISO_DATE.exec(day);
  if (!m) throw new RangeError(`Expected YYYY-MM-DD, got ${day}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return d.toISOString().slice(0, 10);
}
