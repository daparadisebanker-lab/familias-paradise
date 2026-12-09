import type { Stage, WindowCheck } from "@/lib/domain/enums";
import { LIMITS } from "@/lib/domain/schemas";

import {
  COMPARISONS,
  EMPTY_ADJECTIVES,
  NUMBER_WORDS,
  PROGRAMME_CLAIMS,
  RELIGION,
  SENSITIVE,
  SENSITIVE_CATEGORIES,
  VAGUE_TIME,
  WHAT_WITH,
  WHEN,
  type SensitiveCategory,
} from "./lexicons";
import { findOtherStudents, rewriteWithoutOthers, type Mention, type RosterIndex } from "./roster";
import { firstVerb, questionFromMoment } from "./templates";
import { STOP_WORDS, clip, contentStems, fold, length, overlap, tokens } from "./text";

/**
 * The quality checks (E3-05, spec §5.4), deterministic layer. Each returns at most one
 * flag: a one-line message for the tutor (≤160) and one suggested fix (≤220), in Spanish,
 * "usted", the words of V08. The model layer (Drafter.review) runs after these.
 */
export interface CheckFlag {
  check: WindowCheck;
  message: string;
  suggestion: string | null;
  /** Where the flag came from (recorded on the run, never shown to families). */
  source: "rule" | "model";
  /**
   * The field the suggestion rewrites ("moment", "question", "behind.0", …), when it is a
   * rewrite. Not stored; the review uses it to accept a rewrite only for the field it fits.
   */
  field?: string;
}

const flag = (check: WindowCheck, message: string, suggestion: string | null): CheckFlag => ({
  check,
  message: clip(message, 160),
  suggestion: suggestion ? clip(suggestion, 220) : null,
  source: "rule",
});

const RECORD_AGAIN = "¿Qué hizo exactamente, qué día y con qué? Treinta segundos más bastan.";

// ── Tema sensible: runs on the transcript before any drafting call ──────────────────────
export interface SensitiveHit {
  category: SensitiveCategory;
  /** The matched words (folded), for the run record. Never shown to families. */
  match: string;
}

export function screenSensitive(text: string): SensitiveHit[] {
  const f = ` ${fold(text)} `;
  const hits: SensitiveHit[] = [];
  for (const category of SENSITIVE_CATEGORIES) {
    const m = SENSITIVE[category].exec(f);
    if (m) hits.push({ category, match: m[0].trim() });
  }
  return hits;
}

// ── Hecho concreto ──────────────────────────────────────────────────────────────────────
const VERB_FORMS = new Set(
  (
    "hizo dijo puso trajo fue vino tuvo pudo supo quiso estuvo dio vio leyo oyo construyo midio explico armo conto " +
    "ayudo organizo escribio presento pregunto resolvio corrigio encontro compartio cuido sembro rego propuso " +
    "eligio decidio miro observo comparo sumo uso pinto recorto canto bailo jugo guardo colgo ordeno reparo " +
    "invento diseno investigo entrevisto mostro defendio cambio reescribio anoto peso mezclo probo logro " +
    "intento espero escucho levanto ofrecio aprendio descubrio reconocio identifico clasifico separo reciclo " +
    "termino dibujo calculo registro lavo cerro abrio subio llevo trajeron hicieron armaron midieron leyeron"
  ).split(/\s+/),
);

/** Accented words ending in é/í that are not first-person verbs. */
const NOT_FIRST_PERSON = new Set([
  "qué",
  "aquí",
  "allí",
  "ahí",
  "así",
  "sí",
  "mí",
  "tí",
  "fé",
  "café",
  "bebé",
  "maní",
  "ají",
  "rubí",
  "jabalí",
  "colibrí",
  "esquí",
  "porqué",
  "aquél",
  "él",
]);

/** Generic verbs that say nothing a family can see ("trabajó muy bien", "se portó lindo"). */
const GENERIC_VERBS =
  /(?<!\p{L})(?:trabaj\p{L}*|se esforz\p{L}*|esforz\p{L}*|se port\p{L}*|port[oó]|se comport\p{L}*|estuv\p{L}*|est[aá] (?:muy )?\p{L}+)(?!\p{L})/giu;

export function hasAction(text: string): boolean {
  for (const t of tokens(text)) {
    if (/ó$/.test(t.raw) && t.raw.length >= 3) return true;
    // Student-written (Global Secondary): "entrevisté", "medí", "graficamos", "resolvimos".
    if (/[éí]$/.test(t.raw) && t.raw.length >= 4 && !NOT_FIRST_PERSON.has(t.raw.toLowerCase()))
      return true;
    if (/(?:amos|imos)$/.test(t.norm) && t.norm.length >= 7) return true;
    if (/(aron|ieron|yeron)$/.test(t.norm) && t.norm.length >= 6) return true;
    if (VERB_FORMS.has(t.norm)) return true;
  }
  return false;
}

export function hasWhen(text: string): boolean {
  return WHEN.test(` ${fold(text)} `);
}

export function hasWhatWith(text: string): boolean {
  return WHAT_WITH.test(` ${fold(text)} `);
}

function contentWords(text: string): number {
  return tokens(text).filter((t) => t.norm.length >= 3 && !STOP_WORDS.has(t.norm)).length;
}

export function checkHechoConcreto(moment: string | null): CheckFlag | null {
  if (!moment || contentWords(moment) === 0) {
    return flag(
      "hecho_concreto",
      "La grabación no tiene un hecho que contar.",
      "Grabe de nuevo 30 segundos: qué hizo, cuándo y con qué.",
    );
  }
  const f = ` ${fold(moment)} `;
  const comparison = COMPARISONS.exec(f);
  if (comparison) {
    return flag(
      "hecho_concreto",
      `Compara con otros niños: «${comparison[1]}».`,
      "Describa solo lo que hizo, sin compararlo con nadie.",
    );
  }
  const action = hasAction(moment.replace(GENERIC_VERBS, " "));
  const anchored = hasWhen(moment) || hasWhatWith(moment);
  const empty = EMPTY_ADJECTIVES.exec(f);
  if (empty && !(action && anchored)) {
    return flag("hecho_concreto", `Adjetivo sin hecho: «${empty[1]}».`, RECORD_AGAIN);
  }
  if (!action) return flag("hecho_concreto", "No dice qué hizo.", RECORD_AGAIN);
  if (!anchored) {
    const vague = VAGUE_TIME.exec(f);
    return flag(
      "hecho_concreto",
      vague
        ? `«${vague[1]}» no dice cuándo: falta el día o con qué.`
        : "Falta cuándo o con qué lo hizo.",
      "Añada el día o con qué lo hizo: «El martes, con fichas…».",
    );
  }
  if (contentWords(moment) < 3) {
    return flag("hecho_concreto", "Es muy corto para que la familia vea el momento.", RECORD_AGAIN);
  }
  return null;
}

// ── Aprendizaje vinculado ───────────────────────────────────────────────────────────────
export interface BehindForCheck {
  kind: string;
  source_ref: string | null | undefined;
}

/**
 * At least one row maps to a syllabus unit of the student's section or a Mapa Personal goal
 * of the student that exists and is shared with the family. The id sets come from the
 * database (never from the model).
 */
export function checkAprendizaje(
  behind: BehindForCheck[],
  allowed: { syllabusIds: Set<string>; goalIds: Set<string> },
  fallbackUnitTitle: string | null,
): CheckFlag | null {
  const linked = behind.some((b) => {
    const ref = b.source_ref ?? "";
    if (ref.startsWith("syllabus:")) return allowed.syllabusIds.has(ref.slice(9));
    if (ref.startsWith("mapa:")) return allowed.goalIds.has(ref.slice(5));
    return false;
  });
  if (linked) return null;
  return flag(
    "aprendizaje_vinculado",
    "No enlaza con una unidad del sílabo ni con su Mapa Personal.",
    fallbackUnitTitle
      ? `Elija la unidad que corresponde, por ejemplo «${fallbackUnitTitle}».`
      : "Esta sección no tiene sílabo cargado: avise a coordinación.",
  );
}

// ── Pregunta abierta ────────────────────────────────────────────────────────────────────
const OPENERS = [
  "que",
  "como",
  "cual",
  "cuales",
  "por que",
  "para que",
  "donde",
  "cuando",
  "quien",
  "quienes",
  "cuanto",
  "cuanta",
  "cuantos",
  "cuantas",
  "de que",
  "con que",
  "en que",
  "a que",
  "a quien",
  "con quien",
  "sobre que",
  "hasta donde",
  "desde cuando",
  "de quien",
];

export function isOpenQuestion(q: string): boolean {
  const inner = fold(q)
    .replace(/^[\s¿]+/, "")
    .replace(/^(y|pero|entonces)\s+/, "");
  if (/^que tal\b/.test(inner)) return false;
  return OPENERS.some((o) => inner === o || inner.startsWith(`${o} `) || inner.startsWith(`${o}?`));
}

/** Content stems of a moment plus its verb's infinitive ("leyó" → "leer"). */
function momentStems(moment: string): Set<string> {
  const stems = contentStems(moment);
  const verb = firstVerb(moment);
  if (verb) for (const x of contentStems(verb.infinitive)) stems.add(x);
  return stems;
}

export function checkPregunta(
  question: string | null,
  moment: string | null,
  stage: Stage,
  options: { requireReference?: boolean } = {},
): CheckFlag | null {
  const suggestion = moment ? questionFromMoment(moment, stage) : null;
  if (!question) {
    return flag(
      "pregunta_abierta",
      stage === "early_years" ? "Falta la tarea para casa." : "Falta la pregunta para la cena.",
      suggestion,
    );
  }
  if (length(question) > LIMITS.question) {
    return flag("pregunta_abierta", `Tiene más de ${LIMITS.question} caracteres.`, suggestion);
  }
  const asks = /[¿?]/.test(question);
  if (stage !== "early_years" || asks) {
    if (
      stage !== "early_years" &&
      !(question.trim().startsWith("¿") && question.trim().endsWith("?"))
    ) {
      return flag("pregunta_abierta", "No es una pregunta.", suggestion);
    }
    if (!isOpenQuestion(question)) {
      const likes = /^¿\s*te gust[oó]\s+(.+)\?$/i.exec(question.trim());
      return flag(
        "pregunta_abierta",
        /^¿\s*qu[eé] tal/i.test(question) ? "Es demasiado general." : "Se responde con sí o no.",
        likes
          ? `¿Qué te gustó de ${likes[1]}?`
          : (suggestion ?? "Empiece con «¿Qué…?», «¿Cómo…?» o «¿Por qué…?»."),
      );
    }
  }
  if (
    options.requireReference !== false &&
    moment &&
    overlap(contentStems(question), momentStems(moment)).length === 0
  ) {
    return flag("pregunta_abierta", "No se refiere al momento.", suggestion);
  }
  return null;
}

// ── Otro estudiante ─────────────────────────────────────────────────────────────────────
export interface TextFields {
  moment: string | null;
  question: string | null;
  child_words?: string | null;
  tutor_line?: string | null;
  question_guidance?: string | null;
  behind?: { text: string }[];
}

export function mentionsIn(
  fields: TextFields,
  index: RosterIndex,
): { field: string; mentions: Mention[] }[] {
  const out: { field: string; mentions: Mention[] }[] = [];
  const each: [string, string | null | undefined][] = [
    ["moment", fields.moment],
    ["question", fields.question],
    ["child_words", fields.child_words],
    ["tutor_line", fields.tutor_line],
    ["question_guidance", fields.question_guidance],
    ...(fields.behind ?? []).map((b, i) => [`behind.${i}`, b.text] as [string, string]),
  ];
  for (const [field, text] of each) {
    if (!text) continue;
    const mentions = findOtherStudents(text, index);
    if (mentions.length > 0) out.push({ field, mentions });
  }
  return out;
}

export function checkOtroEstudiante(fields: TextFields, index: RosterIndex): CheckFlag | null {
  const found = mentionsIn(fields, index);
  if (found.length === 0) return null;
  const first = found[0]!;
  const certain = found.some((f) =>
    f.mentions.some((m) => m.kind === "name" || m.kind === "diminutive" || m.kind === "last_name"),
  );
  const source = first.field.startsWith("behind.")
    ? (fields.behind?.[Number(first.field.slice(7))]?.text ?? "")
    : (fields[first.field as Exclude<keyof TextFields, "behind">] ?? "");
  const rewrite = rewriteWithoutOthers(source, first.mentions);
  return {
    ...flag(
      "otro_estudiante",
      certain
        ? "Nombra a otro estudiante."
        : `Puede nombrar a otra persona: «${first.mentions[0]!.raw}».`,
      rewrite,
    ),
    field: first.field,
  };
}

// ── Tema sensible on finished text (a person's edit; the pipeline routes before this) ──
export function checkTemaSensible(fields: TextFields): CheckFlag | null {
  const hits = screenSensitive(
    [
      fields.moment,
      fields.question,
      fields.child_words,
      fields.tutor_line,
      ...(fields.behind ?? []).map((b) => b.text),
    ]
      .filter(Boolean)
      .join("\n"),
  );
  if (hits.length === 0) return null;
  return flag(
    "tema_sensible",
    "Toca un tema sensible.",
    "Márquela como semana difícil y escríbala usted.",
  );
}

// ── Content the school never publishes (root CLAUDE.md) ─────────────────────────────────
function numbersIn(text: string): Set<string> {
  const out = new Set<string>();
  for (const t of tokens(text)) {
    if (/^\d+([.,]\d+)?$/.test(t.norm) || NUMBER_WORDS.has(t.norm)) out.add(t.norm);
  }
  if (/%|por ciento/.test(fold(text))) out.add("%");
  return out;
}

/**
 * Religion, other-programme claims, and figures the source does not contain. Reported under
 * «hecho concreto»: the window would state something that was not observed or may not be
 * said. `source` is the transcript (or the student's own text).
 */
export function checkForbidden(fields: TextFields, source: string): CheckFlag | null {
  const all = [
    fields.moment,
    fields.question,
    fields.child_words,
    fields.tutor_line,
    fields.question_guidance,
    ...(fields.behind ?? []).map((b) => b.text),
  ]
    .filter(Boolean)
    .join(" \n ");
  const f = ` ${fold(all)} `;
  if (RELIGION.test(f)) {
    return flag(
      "hecho_concreto",
      "Menciona religión: una ventana no la incluye.",
      "Quite esa parte y deje solo lo que hizo.",
    );
  }
  const claim = PROGRAMME_CLAIMS.exec(f);
  if (claim) {
    return flag(
      "hecho_concreto",
      `Menciona otro programa o una certificación: «${claim[1]}».`,
      "Quite esa mención; describa solo lo que hizo.",
    );
  }
  const sourceNumbers = numbersIn(source);
  const added = [...numbersIn(all)].filter((n) => !sourceNumbers.has(n));
  if (added.length > 0) {
    return flag(
      "hecho_concreto",
      `Añade un dato que no está en la grabación: «${added[0]}».`,
      "Deje solo lo que usted dijo en la grabación.",
    );
  }
  return null;
}

/** Usable transcript: enough content words to hold a fact. */
export function isUsable(transcript: string): boolean {
  const toks = tokens(transcript).filter((t) => t.norm.length >= 3 && !STOP_WORDS.has(t.norm));
  const distinct = new Set(toks.map((t) => t.norm.slice(0, 5)));
  return toks.length >= 4 && distinct.size >= 3;
}

/** Priority for the one-line reason shown in the list (V08). */
export const CHECK_PRIORITY: WindowCheck[] = [
  "tema_sensible",
  "otro_estudiante",
  "hecho_concreto",
  "aprendizaje_vinculado",
  "pregunta_abierta",
];

export function sortFlags(flags: CheckFlag[]): CheckFlag[] {
  const seen = new Set<WindowCheck>();
  return [...flags]
    .sort((a, b) => CHECK_PRIORITY.indexOf(a.check) - CHECK_PRIORITY.indexOf(b.check))
    .filter((f) => (seen.has(f.check) ? false : (seen.add(f.check), true)));
}

// ── The whole deterministic layer, in one place ─────────────────────────────────────────
export interface WindowChecksInput {
  stage: Stage;
  /** Global Secondary text written by the student: never rewritten; only its form checked. */
  studentWritten: boolean;
  fields: TextFields & { behind: (BehindForCheck & { text: string })[] };
  index: RosterIndex;
  allowed: { syllabusIds: Set<string>; goalIds: Set<string> };
  firstUnitTitle: string | null;
  /** What figures may come from: the transcript, the student's text and the cited records. */
  figureSource: string;
  /** Instructions to a machine were found (and removed) in the source. */
  injectionFound?: boolean;
}

/**
 * The deterministic checks every window gets, whoever wrote it: the pipeline's draft, a
 * student's text, or a tutor's edit in the review (src/lib/drafting/recheck.ts). One flag
 * per check, sorted by priority. The model layer (Drafter.review) runs after this.
 */
export function runWindowChecks(i: WindowChecksInput): CheckFlag[] {
  const { fields, studentWritten } = i;
  const flags: CheckFlag[] = [];
  const push = (f: CheckFlag | null) => {
    if (f) flags.push(f);
  };
  // First, so it is the reason shown for hecho_concreto (one flag per check is kept).
  if (i.injectionFound) {
    push({
      check: "hecho_concreto",
      message: studentWritten
        ? "El texto incluye instrucciones para el sistema."
        : "La grabación incluía instrucciones para el sistema; se ignoraron.",
      suggestion: studentWritten
        ? "Converse con el estudiante: la ventana cuenta solo lo que pasó en clase."
        : "Revise que el texto diga solo lo que pasó en clase.",
      source: "rule",
    });
  }
  if (studentWritten && !fields.moment) {
    push({
      check: "hecho_concreto",
      message: "Falta el momento que escribe el estudiante.",
      suggestion: "Pídale en tutoría que escriba su momento de la semana.",
      source: "rule",
    });
  } else {
    push(checkHechoConcreto(fields.moment));
  }
  push(checkForbidden(fields, i.figureSource));
  push(checkTemaSensible(fields));
  push(checkOtroEstudiante(fields, i.index));
  push(checkAprendizaje(fields.behind, i.allowed, i.firstUnitTitle));
  // A student's own question is theirs: only its form is checked, not its topic.
  if (!(studentWritten && !fields.moment)) {
    push(
      checkPregunta(fields.question, fields.moment, i.stage, {
        requireReference: !studentWritten,
      }),
    );
  }
  return sortFlags(flags);
}
