import {
  COMMON_WORD_NAMES,
  NICKNAMES,
  NOT_A_PERSON,
  PERSON_CUES,
  WORD_USE_BEFORE,
} from "./lexicons";
import { STOP_WORDS, fold, isCapitalized, tokens, type Token } from "./text";

/**
 * Other-student detection (E3-05 «otro estudiante», spec §5.4): a window never names
 * another student. Deterministic layer, in order:
 *   1. roster first names and last names, accent-insensitive ("Joaquin" = "Joaquín");
 *   2. diminutives and short forms derived from the roster ("Cami", "Joaco", "Brunito");
 *   3. names that are also ordinary words ("Mía", "Abril", "Alba") count only when they
 *      read as a name: capitalised mid-sentence, not after an article or preposition;
 *   4. classroom nicknames after an article ("el chato", "la flaca");
 *   5. any other capitalised word mid-sentence in a person position ("con Pepe",
 *      "su amigo Pepe") that is not a place, subject, programme or school role.
 * The model check (Drafter.review) runs after this for nicknames the lists cannot know.
 */
export interface RosterEntry {
  studentId: string;
  firstName: string;
  lastName: string;
}

export type MentionKind = "name" | "diminutive" | "last_name" | "nickname" | "possible_name";

export interface Mention {
  raw: string;
  start: number;
  end: number;
  kind: MentionKind;
  /** Roster student it points to, when known. */
  studentId: string | null;
  female: boolean;
}

/** Known short forms (folded). Derived forms (-ito/-ita, first syllables) are added below. */
const SHORT_FORMS: Record<string, string[]> = {
  valentina: ["vale", "valen", "valentinita", "tina"],
  samuel: ["samu", "sami", "samuelito"],
  camila: ["cami", "camilita", "mila"],
  joaquin: ["joaco", "juaco", "joaquincito"],
  ariana: ["ari", "arianita"],
  bruno: ["brunito"],
  emilia: ["emi", "emilita"],
  nicolas: ["nico", "nicolasito"],
  sofia: ["sofi", "sofita"],
  lucas: ["luqui", "luquitas"],
  isabella: ["isa", "isabelita", "bella"],
  gael: ["gaelito"],
  luciana: ["lu", "lucha", "luchita", "luci"],
  adrian: ["adri", "adriancito"],
  renata: ["rena", "renatita"],
  fabian: ["fabi", "fabiancito"],
  antonella: ["anto", "antito", "nela"],
  santiago: ["santi", "chago", "santito"],
  mateo: ["mate", "matecito"],
  daniela: ["dani", "danielita"],
  sebastian: ["seba", "sebas", "sebitas"],
  valeria: ["vale", "valeriita"],
  rodrigo: ["rodri", "rorro"],
  ximena: ["xime", "jime", "ximenita"],
  alonso: ["alon", "poncho"],
  mariana: ["mari", "marianita"],
  leonardo: ["leo", "leito", "leonardito"],
  fernanda: ["fer", "fercha", "ferchi", "fernandita"],
  matias: ["mati", "matiitas"],
  andrea: ["andre", "andreita"],
  emiliano: ["emi", "emilianito"],
  micaela: ["mica", "micaelita"],
  ignacio: ["nacho", "nachito", "iñaki"],
  paula: ["pau", "paulita"],
  thiago: ["thiaguito", "chiago"],
  luana: ["lu", "luanita"],
  dylan: ["dylancito"],
  mia: ["miita"],
  liam: ["liamcito"],
  zoe: ["zoecita"],
  gabriel: ["gabo", "gabi", "gabrielito"],
  alba: ["albita"],
  iker: ["ikercito"],
  abril: ["abrilcita"],
  bastian: ["basti", "bastiancito"],
  ivanna: ["ivi", "ivannita"],
  facundo: ["facu", "facundito"],
  amaia: ["amaiita"],
  benjamin: ["benja", "benjita"],
};

/** Short forms that are ordinary words too: treated like COMMON_WORD_NAMES. */
const COMMON_SHORT_FORMS = new Set([
  "vale",
  "leo",
  "mate",
  "lu",
  "pau",
  "fer",
  "mari",
  "bella",
  "isa",
  "mila",
]);

const FEMALE_NAMES_NOT_ENDING_IN_A = new Set([
  "zoe",
  "abril",
  "isabel",
  "luz",
  "sol",
  "carmen",
  "ruth",
  "belen",
  "maribel",
  "pilar",
  "rocio",
  "noemi",
  "raquel",
  "ines",
  "beatriz",
]);

export function isFemaleName(folded: string): boolean {
  return /a$/.test(folded) || FEMALE_NAMES_NOT_ENDING_IN_A.has(folded);
}

/** Every folded form of a first name: the name, its parts, known short forms, diminutives. */
export function nameVariants(first: string): string[] {
  const f = fold(first);
  const parts = f.split(/\s+/);
  const out = new Set<string>([f, ...parts]);
  for (const p of parts) {
    for (const s of SHORT_FORMS[p] ?? []) out.add(fold(s));
    // Generic diminutives: Camila → camilita; Samuel → samuelito; Bruno → brunito.
    const stem = /[aeo]$/.test(p) ? p.slice(0, -1) : p;
    if (stem.length >= 3) {
      out.add(`${stem}ito`);
      out.add(`${stem}ita`);
    }
    if (p.length >= 3) {
      out.add(`${p}cito`);
      out.add(`${p}cita`);
    }
  }
  return [...out].filter((v) => v.length >= 2);
}

export interface RosterIndex {
  self: Set<string>;
  /** folded variant → entries (several students can share a first name or short form) */
  variants: Map<string, { entry: RosterEntry; kind: MentionKind }[]>;
  lastNames: Map<string, RosterEntry[]>;
  selfLastNames: Set<string>;
  allowed: Set<string>;
}

/**
 * @param roster every student of the section (the student themself included)
 * @param selfId the student the window is about
 * @param allowedNames staff first names and any other names that may appear (signature)
 */
export function buildRosterIndex(
  roster: RosterEntry[],
  selfId: string,
  allowedNames: string[] = [],
): RosterIndex {
  const me = roster.find((r) => r.studentId === selfId);
  const self = new Set<string>(me ? nameVariants(me.firstName) : []);
  const selfLastNames = new Set<string>(me ? fold(me.lastName).split(/\s+/) : []);
  const variants = new Map<string, { entry: RosterEntry; kind: MentionKind }[]>();
  const lastNames = new Map<string, RosterEntry[]>();
  for (const r of roster) {
    if (r.studentId === selfId) continue;
    const base = fold(r.firstName);
    for (const v of nameVariants(r.firstName)) {
      if (self.has(v)) continue; // shared first name: a mention reads as this student
      const list = variants.get(v) ?? [];
      list.push({
        entry: r,
        kind: v === base || base.split(/\s+/).includes(v) ? "name" : "diminutive",
      });
      variants.set(v, list);
    }
    for (const ln of fold(r.lastName).split(/\s+/)) {
      if (ln.length < 3 || selfLastNames.has(ln)) continue;
      const list = lastNames.get(ln) ?? [];
      list.push(r);
      lastNames.set(ln, list);
    }
  }
  return {
    self,
    variants,
    lastNames,
    selfLastNames,
    allowed: new Set(allowedNames.map(fold)),
  };
}

function readsAsName(
  t: Token,
  prev: Token | undefined,
  next: Token | undefined,
  shortForm = false,
): boolean {
  if (!isCapitalized(t.raw)) return false;
  // "la Pau", "el Leo": in Peru an article before a capitalised short form is a person.
  if (shortForm && prev && (prev.norm === "la" || prev.norm === "el") && !t.sentenceStart)
    return true;
  if (prev && WORD_USE_BEFORE.has(prev.norm)) return false;
  if (t.sentenceStart) {
    // "Mía regó…": a capital at the start followed by a verb in the past reads as a name.
    return Boolean(next && /ó$/.test(next.raw));
  }
  return true;
}

/** Find every mention of another person in `text`. */
export function findOtherStudents(text: string, index: RosterIndex): Mention[] {
  const toks = tokens(text);
  const out: Mention[] = [];
  const seen = new Set<number>();
  const push = (
    t: Token,
    kind: MentionKind,
    studentId: string | null,
    female: boolean,
    from = t,
  ) => {
    if (seen.has(from.start)) return;
    seen.add(from.start);
    out.push({
      raw: text.slice(from.start, t.end),
      start: from.start,
      end: t.end,
      kind,
      studentId,
      female,
    });
  };

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    const prev = toks[i - 1];
    const next = toks[i + 1];
    if (index.self.has(t.norm) || index.allowed.has(t.norm)) continue;

    const hits = index.variants.get(t.norm);
    if (hits && hits.length > 0) {
      const ambiguous = COMMON_WORD_NAMES.has(t.norm) || COMMON_SHORT_FORMS.has(t.norm);
      if (!ambiguous || readsAsName(t, prev, next, COMMON_SHORT_FORMS.has(t.norm))) {
        const h = hits[0]!;
        // Two different students share this form: the mention is a name, whose is unclear.
        const sid = hits.every((x) => x.entry.studentId === h.entry.studentId)
          ? h.entry.studentId
          : null;
        push(t, h.kind, sid, isFemaleName(fold(h.entry.firstName.split(" ")[0]!)));
        continue;
      }
    }

    const ln = index.lastNames.get(t.norm);
    if (
      ln &&
      !index.selfLastNames.has(t.norm) &&
      isCapitalized(t.raw) &&
      !t.sentenceStart &&
      !COMMON_WORD_NAMES.has(t.norm) &&
      !NOT_A_PERSON.has(t.norm)
    ) {
      push(t, "last_name", ln.length === 1 ? ln[0]!.studentId : null, false);
      continue;
    }

    if (NICKNAMES.includes(t.norm)) {
      const article = prev && ["el", "la", "al", "del"].includes(prev.norm);
      if (article || (isCapitalized(t.raw) && !t.sentenceStart)) {
        push(t, "nickname", null, /a$/.test(t.norm), article ? prev! : t);
        continue;
      }
    }

    // A person cue followed by a word that is not ordinary: "su amigo pepe".
    if (prev && PERSON_CUES.has(prev.norm) && t.norm.length >= 3 && !STOP_WORDS.has(t.norm)) {
      if (
        !NOT_A_PERSON.has(t.norm) &&
        !/^(de|del|nuevo|nueva|mayor|menor|favorito|favorita|que|y)$/.test(t.norm)
      ) {
        if (isCapitalized(t.raw) || !/(ado|ada|ido|ida|ito|ita|oso|osa|nte)$/.test(t.norm)) {
          push(t, "possible_name", null, prev.norm.endsWith("a") || prev.norm.endsWith("as"));
          continue;
        }
      }
    }

    // Any other capital mid-sentence in a person position.
    if (
      isCapitalized(t.raw) &&
      !t.sentenceStart &&
      t.raw.length >= 3 &&
      t.raw !== t.raw.toUpperCase() &&
      !NOT_A_PERSON.has(t.norm) &&
      prev &&
      ["con", "y", "a", "para", "junto", "e", "ni"].includes(prev.norm)
    ) {
      push(t, "possible_name", null, isFemaleName(t.norm));
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Offer a rewrite with each mention replaced by "un compañero" / "una compañera"
 * (V08: «Ayudó a un compañero a terminar su maqueta cuando se atrasó.»).
 */
export function rewriteWithoutOthers(text: string, mentions: Mention[]): string {
  let out = "";
  let last = 0;
  for (const m of mentions) {
    let start = m.start;
    let before = text.slice(last, start);
    const phrase = m.female ? "una compañera" : "un compañero";
    // "al Chato" → "a un compañero"; "del Chato" → "de un compañero"; "el Chato" → "un compañero".
    const lead = /(\b(?:al|del|el|la)\s+)$/i.exec(before);
    let replacement = phrase;
    if (lead && !m.raw.match(/^(el|la|al|del)\s/i)) {
      const w = lead[1]!.trim().toLowerCase();
      if (w === "al") replacement = `a ${phrase}`;
      else if (w === "del") replacement = `de ${phrase}`;
      before = before.slice(0, before.length - lead[1]!.length);
      start = m.start;
    } else if (/^(al|del)\s/i.test(m.raw)) {
      replacement = /^al\s/i.test(m.raw) ? `a ${phrase}` : `de ${phrase}`;
    }
    const atSentenceStart = /(^|[.!?]\s*)$/.test(before);
    out +=
      before +
      (atSentenceStart ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement);
    last = m.end;
  }
  out += text.slice(last);
  return out
    .replace(
      /\b(un compañero|una compañera) y (un compañero|una compañera)\b/gi,
      (_m, a: string) => (/^[A-Z]/.test(a) ? "Dos compañeros" : "dos compañeros"),
    )
    .replace(/\b(cuando|porque|y|que|pero) (él|ella) /gi, "$1 ")
    .replace(/\s+/g, " ")
    .trim();
}
