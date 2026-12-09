/**
 * Text helpers for the drafting pipeline (E3). Spanish (Peru) as a teacher speaks it and as
 * a speech-to-text provider writes it: accents may be missing, capitals may be missing,
 * fillers ("eh", "este", "o sea") are common. Everything here is pure and deterministic.
 */

/** Lower case, no diacritics (ñ is kept as n: "Íker" → "iker", "niño" → "nino"). */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Characters as the database counts them (code points). */
export function length(s: string): number {
  return [...s].length;
}

/** Clip to `max` code points on a word boundary, ending in "…" when clipped. */
export function clip(s: string, max: number): string {
  if (length(s) <= max) return s;
  const cut = [...s].slice(0, max - 1).join("");
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/, "") + "…";
}

export function collapseSpaces(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Sentences, split on . ! ? … and on line breaks. Keeps the punctuation. */
export function sentences(s: string): string[] {
  return collapseSpaces(s.replace(/\n+/g, ". "))
    .split(/(?<=[.!?…])\s+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 0 && /[\p{L}\p{N}]/u.test(x));
}

export interface Token {
  /** As written. */
  raw: string;
  /** Folded (lower case, no accents). */
  norm: string;
  /** Code-unit offset in the source string. */
  start: number;
  end: number;
  /** First token of a sentence (capital letters there say nothing about names). */
  sentenceStart: boolean;
}

/** Word tokens with offsets. Hyphenated and apostrophe forms stay one token. */
export function tokens(s: string): Token[] {
  const out: Token[] = [];
  const re = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;
  let m: RegExpExecArray | null;
  let lastEnd = 0;
  let first = true;
  while ((m = re.exec(s))) {
    const between = s.slice(lastEnd, m.index);
    const sentenceStart = first || /[.!?…¿¡:«"“]\s*$/.test(between) || /\n/.test(between);
    out.push({
      raw: m[0],
      norm: fold(m[0]),
      start: m.index,
      end: m.index + m[0].length,
      sentenceStart,
    });
    lastEnd = m.index + m[0].length;
    first = false;
  }
  return out;
}

export function isCapitalized(raw: string): boolean {
  const c = raw[0];
  return c !== undefined && c !== c.toLowerCase() && c === c.toUpperCase();
}

/** Spanish stop words (folded). Used to find content words and stems. */
export const STOP_WORDS = new Set(
  (
    "a al algo alguien ante antes aqui asi aun bien cada como con contra cual cuando de del desde donde dos " +
    "el ella ellas ellos en entre era eran es esa ese eso esta este esto estos estas estaba fue fueron " +
    "ha hace hacia han hasta hay la las le les lo los mas me mi mis mucho muy nada ni no nos o otra otro " +
    "para pero poco por porque que quien se sea segun ser si sin sobre su sus tambien tan te ti tu tus " +
    "un una uno unos unas y ya yo luego entonces pues este eh bueno ok osea vez veces hoy ayer semana " +
    "dia dias tiene tenia tuvo hizo hacer ir va iba usted ustedes nosotros"
  ).split(/\s+/),
);

/** A rough stem: first five folded letters of a content word ("midió" / "medir" differ, but
 * "gráfico" / "gráficos" / "graficó" share "grafi"). Good enough for overlap tests. */
export function stem(norm: string): string {
  return norm.slice(0, 5);
}

export function contentStems(s: string): Set<string> {
  const set = new Set<string>();
  for (const t of tokens(s)) {
    if (t.norm.length < 4 || STOP_WORDS.has(t.norm) || /^\d+$/.test(t.norm)) continue;
    set.add(stem(t.norm));
  }
  return set;
}

export function overlap(a: Set<string>, b: Set<string>): string[] {
  return [...a].filter((x) => b.has(x));
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Upper-case the first letter. */
export function capitalize(s: string): string {
  const t = s.trimStart();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Ensure the sentence ends with a period (or keeps its own end punctuation). */
export function endWithPeriod(s: string): string {
  const t = s.trim().replace(/[,;:\s]+$/, "");
  if (/»$/.test(t)) return /[.!?…]»$/.test(t) ? t : `${t}.`;
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

/** Straight and curly quotes → «comillas latinas» (DESIGN_GUIDE §6). */
export function latinQuotes(s: string): string {
  let open = true;
  return s.replace(/[“”]/g, '"').replace(/"/g, () => {
    const q = open ? "«" : "»";
    open = !open;
    return q;
  });
}

/** Lima weekday name in Spanish for an ISO date (yyyy-mm-dd). */
export function weekdayEs(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00-05:00`);
  return ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][d.getUTCDay()]!;
}
