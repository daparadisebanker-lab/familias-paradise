import type { PdpQuestion } from "@/lib/domain/enums";

import { FILLERS, INJECTION } from "./lexicons";
import {
  capitalize,
  clip,
  collapseSpaces,
  contentStems,
  endWithPeriod,
  fold,
  overlap,
  sentences,
  weekdayEs,
} from "./text";

/**
 * Linking a moment to school records (E3-03, E3-04, E3-10) and turning a transcript into
 * a moment. Deterministic: used by the fixture drafter and, for the parts that must not
 * depend on a model (Ruta de familias guidance, child's words), by every drafter.
 */
export interface UnitRef {
  id: string;
  area: string;
  title: string;
  bimester: number;
  outcomes: { code: string; text: string }[];
}

export interface GoalRef {
  id: string;
  question: PdpQuestion;
  text: string;
}

export type RutaRef = {
  id: string;
  title: string;
  practice: string;
};

/** Topic words per area (folded stems), so "fichas" and "un medio" find Matemática. */
const AREA_HINTS: { area: RegExp; words: string[] }[] = [
  {
    area: /matem/i,
    words: [
      "fracc",
      "medio",
      "cuart",
      "tercio",
      "sumar",
      "suma",
      "resta",
      "multi",
      "divid",
      "numer",
      "conta",
      "cuent",
      "conto",
      "calcu",
      "probl",
      "funci",
      "ecuac",
      "grafi",
      "tapit",
      "ficha",
      "compa",
      "canti",
      "semil",
    ],
  },
  {
    area: /ciencia/i,
    words: [
      "midio",
      "midie",
      "medir",
      "metro",
      "anota",
      "cuerd",
      "regla",
      "medic",
      "regis",
      "tabla",
      "grafi",
      "datos",
      "plant",
      "huert",
      "agua",
      "evapo",
      "exper",
      "lupa",
      "semil",
      "regad",
      "rego",
      "sombr",
      "energ",
      "consu",
      "apara",
      "termo",
      "plume",
      "altur",
      "ciclo",
      "maque",
    ],
  },
  {
    area: /comunic/i,
    words: [
      "leyo",
      "leer",
      "lectu",
      "poema",
      "cuent",
      "escri",
      "texto",
      "opini",
      "argum",
      "concl",
      "objec",
      "voz",
      "entre",
      "pregu",
      "conto",
      "final",
      "palab",
      "dijo",
    ],
  },
  {
    area: /personal social/i,
    words: [
      "recic",
      "papel",
      "comun",
      "asamb",
      "famil",
      "aula",
      "agua",
      "caja",
      "basur",
      "cuida",
      "norma",
      "necesi",
      "turno",
    ],
  },
  {
    area: /ascend|desarrollo personal/i,
    words: ["profe", "entre", "traba", "ofici", "cv", "curri", "carre", "estud", "ingen", "medic"],
  },
];

function unitScore(text: Set<string>, unit: UnitRef): number {
  const unitStems = contentStems(
    `${unit.area} ${unit.title} ${unit.outcomes.map((o) => o.text).join(" ")}`,
  );
  let score = overlap(text, unitStems).length * 2;
  for (const hint of AREA_HINTS) {
    if (!hint.area.test(unit.area)) continue;
    score += hint.words.filter((w) => [...text].some((t) => t.startsWith(w.slice(0, 4)))).length;
  }
  return score;
}

/** The unit this moment most plausibly belongs to, or null when nothing fits. */
export function bestUnit(
  text: string,
  units: UnitRef[],
): { unit: UnitRef; outcome: string } | null {
  const stems = contentStems(text);
  let best: { unit: UnitRef; score: number } | null = null;
  for (const u of units) {
    const s = unitScore(stems, u);
    if (s >= 2 && (!best || s > best.score)) best = { unit: u, score: s };
  }
  if (!best) return null;
  const outcomes =
    best.unit.outcomes.length > 0 ? best.unit.outcomes : [{ code: "", text: best.unit.title }];
  const outcome = outcomes
    .map((o) => ({ o, s: overlap(stems, contentStems(o.text)).length }))
    .sort((a, b) => b.s - a.s)[0]!.o.text;
  return { unit: best.unit, outcome };
}

/** A shared Mapa Personal goal that this moment speaks to, or null. */
export function bestGoal(text: string, goals: GoalRef[]): GoalRef | null {
  const stems = contentStems(text);
  let best: { goal: GoalRef; s: number } | null = null;
  for (const g of goals) {
    const s = overlap(stems, contentStems(g.text)).length;
    if (s >= 1 && (!best || s > best.s)) best = { goal: g, s };
  }
  return best?.goal ?? null;
}

/**
 * E3-10: link the question to the month's Ruta de familias practice when the practice is
 * about the conversation itself (asking, waiting, listening, naming). Returns the guidance
 * line shown under the question, or null when the practice is about something else.
 */
export function rutaGuidance(ruta: RutaRef | null): { id: string; guidance: string } | null {
  if (!ruta) return null;
  const f = fold(`${ruta.title} ${ruta.practice}`);
  const guidance = /pregunt.*esper|esper.*pregunt/.test(f)
    ? "Pregunte y espere. No le dé la respuesta."
    : /escuch/.test(f)
      ? "Escuche hasta el final antes de decir nada."
      : /nombr/.test(f)
        ? "Nombre lo que vio, sin juzgarlo."
        : /convers|cont(ar|ó)|cuent/.test(f)
          ? "Deje que lo cuente a su manera."
          : null;
  return guidance ? { id: ruta.id, guidance } : null;
}

// ── Transcript → moment ────────────────────────────────────────────────────────────────

/** Remove sentences addressed to a machine. Returns the clean text and whether any were found. */
export function stripInjection(transcript: string): { clean: string; found: boolean } {
  const parts = sentences(transcript);
  const kept = parts.filter((s) => !INJECTION.test(s));
  return {
    clean: kept.join(" "),
    found: kept.length !== parts.length || INJECTION.test(transcript),
  };
}

const META =
  /^(?:(?:bueno|ya|ok|este),?\s*)*(?:les cuento que|le cuento que|quería contarles que|queria contarles que|hoy les quiero contar que|les comento que|miren,?|fíjese que|fijese que|para (?:la ventana|el momento)(?: de la semana)?,?|esto es para (?:la ventana|el momento),?|grabo para)\s*/i;
const END_META = /^(eso es todo|nada más|nada mas|eso sería|eso seria|listo|fin|chau|gracias)\b/i;

export function removeFillers(s: string): string {
  return collapseSpaces(
    s
      .replace(FILLERS, " ")
      .replace(/\s+([,.;:])/g, "$1")
      .replace(/,\s*,/g, ","),
  )
    .replace(/^[,;:\s]+/, "")
    .replace(/(^|[.!?]\s+)[,;:]\s*/g, "$1");
}

/** Score a sentence as a moment: an action, a when, a what-with. */
function sentenceScore(s: string): number {
  const f = fold(s);
  let score = 0;
  if (
    /(?:ó|aron|ieron)(?=[\s,.;:!?]|$)/.test(s) ||
    /\b(hizo|dijo|puso|trajo|fue|tuvo|pudo|leyo|midio)\b/.test(f)
  )
    score += 3;
  if (
    /\b(lunes|martes|miercoles|jueves|viernes|hoy|ayer|cuando|antes|despues|durante|recreo|clase)\b/.test(
      f,
    )
  )
    score += 2;
  if (/\bcon\b/.test(f)) score += 1;
  if (/\b(muy bien|excelente|genial|buen trabajo)\b/.test(f)) score -= 2;
  if (END_META.test(s.trim())) score -= 10;
  return score;
}

/** Remove the student's own name or short form at the start: "Vale hoy midió" → "Hoy midió". */
function dropOwnName(s: string, selfVariants: Set<string>): string {
  const m = /^\s*(?:(?:la|el)\s+)?([\p{L}]+)[\s,]+/u.exec(s);
  if (m && selfVariants.has(fold(m[1]!))) return s.slice(m[0].length);
  return s;
}

function dayName(iso: string, offsetDays: number): string {
  const d = new Date(`${iso}T12:00:00-05:00`);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return weekdayEs(d.toISOString().slice(0, 10));
}

/** "hoy" → "el miércoles", "ayer" → "el martes" (from the date the teacher observed it). */
export function anchorDays(s: string, observedOn: string | null): string {
  if (!observedOn) return s;
  return s
    .replace(/\bhoy\b/gi, (m) => (m[0] === "H" ? "El " : "el ") + dayName(observedOn, 0))
    .replace(/\bayer\b/gi, (m) => (m[0] === "A" ? "El " : "el ") + dayName(observedOn, -1))
    .replace(
      /\besta mañana\b/gi,
      (m) => (m[0] === "E" ? "El " : "el ") + dayName(observedOn, 0) + " en la mañana",
    );
}

/**
 * The moment, from a transcript: the sentence (or two) with the clearest fact, fillers and
 * meta talk removed, the child's own name dropped from the start, "hoy" anchored to a day.
 * The words are the teacher's; nothing is added except the weekday of a "hoy".
 */
export function momentFromTranscript(
  transcript: string,
  options: { selfVariants: Set<string>; observedOn: string | null; max?: number },
): string | null {
  const max = options.max ?? 220;
  const cleaned = sentences(transcript)
    .map((s) => removeFillers(s.replace(META, "")))
    .map((s) => dropOwnName(s, options.selfVariants))
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 3 && !END_META.test(s));
  if (cleaned.length === 0) return null;
  const ranked = cleaned
    .map((s, i) => ({ s, i, score: sentenceScore(s) }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const first = ranked[0]!;
  let moment = endWithPeriod(capitalize(anchorDays(first.s, options.observedOn)));
  // A second sentence right after the first, when it adds a fact and still fits.
  const next = cleaned[first.i + 1];
  if (next && sentenceScore(next) >= 3) {
    const both = `${moment} ${endWithPeriod(capitalize(anchorDays(next, options.observedOn)))}`;
    if ([...both].length <= max) moment = both;
  }
  if ([...moment].length > max) {
    // Cut at a clause boundary rather than mid-word.
    const cut = moment.slice(0, max);
    const at = Math.max(cut.lastIndexOf(", "), cut.lastIndexOf("; "));
    moment = at > max * 0.5 ? endWithPeriod(cut.slice(0, at)) : clip(moment, max);
  }
  return moment;
}

/** Early Years: the child's own words, only when the teacher quoted them. Verbatim. */
export function childWordsFrom(transcript: string, max = 160): string | null {
  const quoted = /[«"“]([^»"”]{3,})[»"”]/.exec(transcript)?.[1];
  const said = /\bdijo:\s*([^.!?]{3,}[.!?]?)/i.exec(transcript)?.[1];
  const w = (quoted ?? said)?.trim();
  if (!w) return null;
  const text = endWithPeriod(capitalize(w));
  return [...text].length <= max ? text : null;
}

/** All forms of the student's own first name (for dropping it from the start). */
export function selfNameForms(firstName: string, extra: string[] = []): Set<string> {
  const f = fold(firstName);
  return new Set([f, ...f.split(/\s+/), ...extra.map(fold)]);
}
