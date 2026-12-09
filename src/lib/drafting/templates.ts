import { LIMITS } from "@/lib/domain/schemas";
import { PDP_LABEL, type PdpQuestion, type Stage } from "@/lib/domain/enums";

import {
  capitalize,
  clip,
  collapseSpaces,
  endWithPeriod,
  fold,
  isCapitalized,
  latinQuotes,
  length,
  tokens,
} from "./text";

/**
 * Stage templates (E3-06). What the pipeline writes differs by stage:
 *
 *   Early Years       the teacher's moment, rephrased; the child's own words verbatim when
 *                     the teacher quoted them; a home task for the family instead of a
 *                     question; "Mi camino" instead of "Mapa Personal".
 *   Global Primary    the teacher's moment, rephrased; an open dinner question for the child.
 *   Global Secondary  student-written: the pipeline checks the student's text and never
 *                     rewrites it; it may add "detrás" rows linked to school records.
 *   Hard week         never drafted. `formatHardWeek` only tidies what the tutor wrote.
 */
export interface StageTemplate {
  stage: Stage;
  /** The pipeline may rephrase the source into a moment. False: student-written. */
  rewritesMoment: boolean;
  questionMode: "question" | "home_task";
  labels: {
    aprendizaje: string;
    mapa: (q: PdpQuestion) => string;
    valor: (value: string) => string;
  };
  /** One line of guidance under the question when no Ruta de familias practice fits. */
  defaultGuidance: (gradeLabel: string) => string | null;
}

export const TEMPLATES: Record<Stage, StageTemplate> = {
  early_years: {
    stage: "early_years",
    rewritesMoment: true,
    questionMode: "home_task",
    labels: {
      aprendizaje: "Lo que ya sabe hacer solo",
      mapa: (q) => `Mi camino · ${PDP_LABEL[q]}`,
      valor: (v) => `El valor que se vio · ${v}`,
    },
    defaultGuidance: (grade) => {
      const years = /(\d+)\s*años/.exec(grade)?.[1];
      return years
        ? `A los ${years} años no hace falta una pregunta: hace falta una tarea que sea suya.`
        : "A esta edad no hace falta una pregunta: hace falta una tarea que sea suya.";
    },
  },
  global_primary: {
    stage: "global_primary",
    rewritesMoment: true,
    questionMode: "question",
    labels: {
      aprendizaje: "Lo que aprendió",
      mapa: (q) => `Su Mapa Personal · ${PDP_LABEL[q]}`,
      valor: (v) => `El valor que se vio · ${v}`,
    },
    defaultGuidance: () => null,
  },
  global_secondary: {
    stage: "global_secondary",
    rewritesMoment: false,
    questionMode: "question",
    labels: {
      aprendizaje: "Lo que aprendió",
      mapa: (q) => `Su Mapa Personal · ${PDP_LABEL[q]}`,
      valor: (v) => `El valor que se vio · ${v}`,
    },
    defaultGuidance: () => null,
  },
};

// ── Values: universal principles (no religion, root CLAUDE.md) ──────────────────────────
export interface ValueCue {
  value: string;
  description: string;
  cues: RegExp;
}

export const VALUES: ValueCue[] = [
  {
    value: "Perseverancia",
    description: "Intentar otra vez hasta que salga, sin rendirse.",
    cues: /(otra vez|de nuevo|volvio a|tres veces|varias veces|no se rindio|hasta que (le )?salio|siguio intentando)/,
  },
  {
    value: "Responsabilidad",
    description: "Cumplir lo que le toca, hasta el final.",
    cues: /(su turno|su cargo|le tocaba|sin que nadie se lo pidiera|sin que se lo recordaran|cumplio|hasta el final|los cinco dias)/,
  },
  {
    value: "Solidaridad",
    description: "Ayudar a otro sin hacer su trabajo.",
    cues: /(ayudo|compartio|presto|acompano|ofrecio su)/,
  },
  {
    value: "Respeto",
    description: "Escuchar a los demás y esperar su turno para hablar.",
    cues: /(espero (a que|su turno)|escucho a|levanto la mano|pidio la palabra|dejo hablar)/,
  },
  {
    value: "Honestidad",
    description: "Reconocer un error y corregirlo.",
    cues: /(reconocio|su error|se equivoco y|lo corrigio|dijo la verdad)/,
  },
  {
    value: "Cuidado del entorno",
    description: "Cuidar los espacios y lo que es de todos.",
    cues: /(recicl|separar los papeles|cuidar el agua|cerro el cano|limpio el|recogio la basura|rego)/,
  },
];

export function valueFor(text: string): ValueCue | null {
  const f = fold(text);
  return VALUES.find((v) => v.cues.test(f)) ?? null;
}

// ── Verbs: past tense → infinitive, for questions and home tasks ────────────────────────
const IRREGULAR: Record<string, string> = {
  midio: "medir",
  escribio: "escribir",
  reescribio: "reescribir",
  corrigio: "corregir",
  eligio: "elegir",
  compartio: "compartir",
  descubrio: "descubrir",
  resolvio: "resolver",
  aprendio: "aprender",
  defendio: "defender",
  decidio: "decidir",
  ofrecio: "ofrecer",
  reconocio: "reconocer",
  vertio: "verter",
  construyo: "construir",
  leyo: "leer",
  propuso: "proponer",
  hizo: "hacer",
  dijo: "decir",
  puso: "poner",
  trajo: "traer",
  tuvo: "tener",
  pudo: "poder",
  sirvio: "servir",
  repitio: "repetir",
  pidio: "pedir",
  siguio: "seguir",
  consiguio: "conseguir",
  incluyo: "incluir",
  distribuyo: "distribuir",
  recibio: "recibir",
  subio: "subir",
  abrio: "abrir",
  cubrio: "cubrir",
  dividio: "dividir",
  respondio: "responder",
  escogio: "escoger",
  recogio: "recoger",
  movio: "mover",
  volvio: "volver",
  comprendio: "comprender",
  conto: "contar",
  mostro: "mostrar",
  encontro: "encontrar",
  probo: "probar",
  colgo: "colgar",
  rego: "regar",
  jugo: "jugar",
  sembro: "sembrar",
  recordo: "recordar",
  resto: "restar",
};

/** Past-tense forms that are also common nouns or adjectives: not verbs without an accent. */
const NOT_VERBS = new Set([
  "dibujo",
  "calculo",
  "termino",
  "registro",
  "peso",
  "limpio",
  "cuento",
  "texto",
  "grupo",
  "patio",
  "espacio",
  "silencio",
  "medio",
  "edificio",
  "juego",
  "uso",
  "paso",
  "piso",
  "plato",
  "caso",
  "modo",
  "otro",
  "todo",
  "solo",
  "algo",
  "como",
  "pero",
  "nuevo",
  "mismo",
  "luego",
  "mucho",
  "poco",
  "cinco",
  "cuatro",
  "cuadro",
  "libro",
  "salio",
  "rio",
  "tio",
  "envio",
]);

export interface Verb {
  /** As written in the text. */
  raw: string;
  infinitive: string;
  reflexive: boolean;
  /** Token index in the text. */
  index: number;
}

/** First past-tense verb in a text, with its infinitive. */
export function firstVerb(text: string): Verb | null {
  const toks = tokens(text);
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    const n = t.norm;
    let inf: string | null = IRREGULAR[n] ?? null;
    if (!inf && /ó$/.test(t.raw) && t.raw.length >= 4 && !/ió$/.test(t.raw)) {
      inf = `${n.slice(0, -1)}ar`;
    }
    if (!inf && /aron$/.test(n) && n.length >= 6) inf = `${n.slice(0, -4)}ar`;
    if (!inf && /ieron$/.test(n) && n.length >= 7) {
      // "midieron" → "midio" → medir; otherwise -er ("aprendieron").
      inf = IRREGULAR[`${n.slice(0, -5)}io`] ?? `${n.slice(0, -5)}er`;
    }
    if (!inf && /ió$/.test(t.raw) && t.raw.length >= 5) {
      // Unknown -ió verb: most are -ir in classroom speech ("dividió", "unió").
      inf = `${n.slice(0, -2)}ir`;
    }
    if (inf && !NOT_VERBS.has(n)) {
      return { raw: t.raw, infinitive: inf, reflexive: toks[i - 1]?.norm === "se", index: i };
    }
  }
  return null;
}

const DETERMINERS = new Set([
  "el",
  "la",
  "los",
  "las",
  "un",
  "una",
  "unos",
  "unas",
  "su",
  "sus",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
  "diez",
]);
const PHRASE_STOP = new Set([
  "con",
  "sin",
  "antes",
  "despues",
  "cuando",
  "para",
  "porque",
  "y",
  "mientras",
  "durante",
  "hasta",
  "sin",
  "a",
  "en",
  "al",
  "que",
  "lo",
  "por",
  "frente",
]);

const WEEKDAYS = new Set([
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
  "sabado",
  "domingo",
  "dia",
  "fin",
]);

/** The object of the verb: from the first determiner after it, up to five words. */
export function objectAfter(text: string, verb: Verb): string | null {
  const toks = tokens(text);
  let start = -1;
  for (let i = verb.index + 1; i < Math.min(toks.length, verb.index + 7); i++) {
    const next = toks[i + 1];
    // Skip "el lunes" and "el Benja" (a time, or a person: never the object).
    if (
      DETERMINERS.has(toks[i]!.norm) &&
      next &&
      !WEEKDAYS.has(next.norm) &&
      !isCapitalized(next.raw)
    ) {
      start = i;
      break;
    }
  }
  if (start < 0) return null;
  const words: string[] = [];
  for (let i = start; i < toks.length && words.length < 6; i++) {
    const t = toks[i]!;
    if (words.length >= 2 && PHRASE_STOP.has(t.norm)) break;
    const between = text.slice(toks[i - 1]!.end, t.start);
    if (i > start && /[,.;:!?]/.test(between)) break;
    if (i > start && (isCapitalized(t.raw) || WEEKDAYS.has(t.norm))) break;
    words.push(t.raw);
  }
  // Do not end on a preposition or article.
  while (
    words.length > 1 &&
    /^(de|del|la|el|los|las|un|una|su|sus|y|a|lo|que|por)$/i.test(words.at(-1)!)
  )
    words.pop();
  return words.length >= 2 ? words.join(" ") : null;
}

/** Possessives addressed to the child: "su maqueta" → "tu maqueta". */
function toChild(phrase: string): string {
  return phrase.replace(/\bsus\b/gi, "tus").replace(/\bsu\b/gi, "tu");
}

const GROUP: Record<string, string> = {
  explicar: "explain",
  presentar: "explain",
  contar: "explain",
  leer: "explain",
  defender: "explain",
  exponer: "explain",
  ayudar: "help",
  compartir: "help",
  organizar: "help",
  prestar: "help",
  corregir: "change",
  cambiar: "change",
  reescribir: "change",
  repetir: "change",
  proponer: "propose",
  decidir: "propose",
  elegir: "propose",
};

/**
 * An open question (Primary, Secondary) or a home task (Early Years) built from the moment.
 * Returns null when no verb can be found; callers then use the question bank.
 */
export function questionFromMoment(moment: string, stage: Stage): string | null {
  const verb = firstVerb(moment);
  if (!verb) return null;
  const obj = objectAfter(moment, verb);
  if (stage === "early_years") {
    const inf = verb.reflexive ? `${verb.infinitive}se` : verb.infinitive;
    const candidates = [
      obj ? `Pídale que le enseñe a ${inf} ${obj} en casa.` : null,
      obj ? `Pídale que le enseñe a ${inf} ${obj}.` : null,
      `Pídale que le enseñe a ${inf} en casa.`,
    ];
    return candidates.find((c) => c && length(c) <= LIMITS.question) ?? null;
  }
  const inf = verb.reflexive ? `${verb.infinitive}te` : verb.infinitive;
  const o = obj ? ` ${toChild(obj)}` : "";
  const group = GROUP[verb.infinitive];
  const forms =
    group === "explain"
      ? [`¿Qué fue lo más difícil de ${inf}${o}?`, `¿Qué fue lo más difícil de ${inf}?`]
      : group === "help"
        ? [`¿Cómo supiste qué hacer al ${inf}${o}?`, `¿Cómo supiste qué hacer?`]
        : group === "change"
          ? [`¿Qué te hizo ${inf}${o}?`, `¿Qué te hizo ${inf}?`]
          : group === "propose"
            ? [`¿Por qué decidiste ${inf}${o}?`, `¿Por qué decidiste ${inf}?`]
            : [`¿Qué descubriste al ${inf}${o}?`, `¿Qué descubriste al ${inf}?`];
  return forms.find((f) => length(f) <= LIMITS.question) ?? null;
}

// ── Hard week (V06): the tutor writes; the system only formats ─────────────────────────
export interface HardWeekText {
  moment: string;
  context_line?: string | null;
  question: string;
  question_guidance?: string | null;
}

export interface FormatResult<T> {
  value: T;
  /** Spanish messages for the tutor, one per field over its limit. Never truncated. */
  errors: { field: keyof T & string; message: string }[];
}

function tidy(s: string): string {
  return latinQuotes(collapseSpaces(s));
}

/**
 * Format what the tutor wrote for a hard week. It never changes a word: it collapses
 * spaces, uses «comillas latinas», capitalises the first letter and closes the sentence.
 * Text over the limit is reported, not cut.
 */
export function formatHardWeek(input: HardWeekText): FormatResult<HardWeekText> {
  const sentence = (s: string) => endWithPeriod(capitalize(tidy(s)));
  const q = tidy(input.question);
  const value: HardWeekText = {
    moment: sentence(input.moment),
    context_line: input.context_line ? sentence(input.context_line) : null,
    // A question keeps its own marks; a statement (a conversation to have) gets a period.
    question: /[?¿]/.test(q) ? capitalize(q) : sentence(q),
    question_guidance: input.question_guidance ? sentence(input.question_guidance) : null,
  };
  const errors: FormatResult<HardWeekText>["errors"] = [];
  const over = (field: keyof HardWeekText & string, max: number) => {
    const v = value[field];
    if (typeof v === "string" && length(v) > max) {
      errors.push({ field, message: `Tiene ${length(v)} caracteres; el máximo es ${max}.` });
    }
  };
  over("moment", LIMITS.moment);
  over("context_line", LIMITS.contextLine);
  over("question", LIMITS.question);
  over("question_guidance", LIMITS.questionGuidance);
  return { value, errors };
}

/** Format a student's own text (Global Secondary) without changing a word. */
export function formatStudentText(s: string): string {
  return tidy(s);
}

/** A behind row text clipped to its limit. */
export function behindText(s: string): string {
  return clip(endWithPeriod(capitalize(collapseSpaces(s))), LIMITS.behindText);
}
