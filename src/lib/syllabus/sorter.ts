import { BIMESTERS, type Bimester } from "@/lib/academics/bimesters";

import {
  emptyUnit,
  MAX_ITEM,
  MAX_ITEMS,
  MAX_TITLE,
  MAX_UNITS,
  MAX_WEEK,
  type Unit,
  type UnitField,
} from "./model";

/**
 * Turns a syllabus written as plain text (typed, copied from Word or a sheet, or prepared
 * with an AI tool) into units, by fixed rules: the heading words of a bimester, a unit and
 * each part of a unit. It never writes a word of its own. Whatever it cannot place comes back
 * in `leftover`, in order, and the teacher places it. Pure: the screen shows it while the
 * teacher pastes and the server runs it again on save.
 */
export type Place = "bimestre" | "unidad" | "semanas" | UnitField | "titulo_campo" | "suelta";

export interface SortedLine {
  text: string;
  /** Where the line went; null for an empty line or a divider. */
  place: Place | null;
}
export interface SortedBimester {
  /** Null: the text did not say which bimester it is. */
  bimester: Bimester | null;
  units: Unit[];
  leftover: string[];
}
export interface SortedText {
  bimesters: SortedBimester[];
  lines: SortedLine[];
}

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4 };
const ORDINAL: Record<string, number> = { primer: 1, segundo: 2, tercer: 3, cuarto: 4 };

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
/** The same letters in the same places as `plain`, so an index in one is an index in the other. */
const composed = (s: string) => s.normalize("NFC");

/** The words that name each part of a unit. Only as a heading: alone, or before a colon. */
const FIELD_WORDS: [UnitField, RegExp][] = [
  [
    "can_do",
    /^(lo que (podran|podra|sabran|sabra) hacer|al terminar(,? podran?)?|propositos?( de aprendizaje)?|aprendizajes?( esperados?)?|logros?( de aprendizaje| esperados?)?|objetivos?( de aprendizaje)?|desempenos?( precisados)?|capacidades|competencias?( y capacidades)?|resultados? de aprendizaje|learning (outcomes?|objectives?)|objectives?)$/,
  ],
  [
    "topics",
    /^(temas?|temario|contenidos?( tematicos?)?|campos? tematicos?|conocimientos|topics?|contents?)$/,
  ],
  [
    "assessed",
    /^(como se evalua(ra)?|evaluacion(es)?|criterios?( de evaluacion)?|evidencias?( de aprendizaje)?|instrumentos?( de evaluacion)?|productos?( final(es)?)?|assessments?)$/,
  ],
  [
    "materials",
    /^(materiales( y recursos)?|recursos( y materiales)?( didacticos)?|bibliografia|libros?|materials?|resources?)$/,
  ],
];
const fieldOf = (words: string): UnitField | null =>
  FIELD_WORDS.find(([, re]) => re.test(plain(words).trim()))?.[0] ?? null;

const BIMESTER =
  /^(?:bimestre\s+(iv|iii|ii|i|[1-4])\b|(primer|segundo|tercer|cuarto|iv|iii|ii|i|[1-4])\s*(?:er|do|to|\.?[º°])?\s+bimestre\b)/;
const UNIT =
  /^(?:unidad(?: de aprendizaje| didactica)?|experiencia de aprendizaje|proyecto(?: de aprendizaje)?|modulo|unit)\s*(?:n\.?\s*[º°o]?\.?\s*)?(?:(?:\d{1,2}|x{0,1}(?:ix|iv|v?i{1,3}|v)|x|cero|uno|dos|tres|cuatro|cinco|seis)\b\s*[.:\-–—]*|[:\-–—]+)\s*/;
const WEEKS =
  /\(?\s*\bsemanas?\s*:?\s*(?:de la\s+|del?\s+)?(\d{1,2})(?:\s*(?:a la|al|a|y|-|–|—)\s*(\d{1,2}))?\s*\)?/;
const BULLET = /^\s*(?:[-*•·▪◦●○–—➢✓]+\s+|\(?\d{1,2}[.)]\s+|[a-z][.)]\s+)/i;

/** A line without its list mark, Markdown marks and outer quotes. */
function clean(raw: string): string {
  return composed(raw)
    .replace(/^\s*>+\s*/, "")
    .replace(/^\s*#{1,6}\s*/, "")
    .replace(BULLET, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
const unquote = (s: string) =>
  s
    .replace(/^[«"“'‘\s]+|[»"”'’\s]+$/g, "")
    .replace(/[\s:–—-]+$/, "")
    .trim();
const isDivider = (s: string) => /^[\s|:=_*\-–—]*$/.test(s);

function readWeeks(text: string): { from: number; to: number; rest: string } | null {
  const m = WEEKS.exec(plain(text));
  if (!m) return null;
  const from = Number(m[1]);
  const to = Number(m[2] ?? m[1]);
  if (from < 1 || to > MAX_WEEK || from > to) return null;
  const rest = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`;
  return { from, to, rest: rest.replace(/\s+/g, " ").trim() };
}

type Column = UnitField | "unidad" | "semanas" | null;
const columnOf = (cell: string): Column => {
  const words = plain(cell).trim();
  if (/^(unidad(es)?( de aprendizaje)?|titulo|unit)$/.test(words)) return "unidad";
  if (/^(semanas?|duracion|weeks?)$/.test(words)) return "semanas";
  return fieldOf(words);
};
const cellsOf = (raw: string): string[] | null => {
  const parts = raw.includes("\t")
    ? raw.split("\t")
    : raw.includes("|")
      ? raw
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
      : null;
  return parts && parts.length > 1 ? parts : null;
};
/** Several entries in one line or cell: «a; b; c», or a cell's <br>. */
const split = (s: string) =>
  s
    .split(/;|<br\s*\/?>|\s•\s/i)
    .map(clean)
    .filter(Boolean);

export function sortSyllabusText(text: string): SortedText {
  const out: SortedBimester[] = [];
  const lines: SortedLine[] = [];
  let current: SortedBimester | null = null;
  let unit: Unit | null = null;
  let field: UnitField | null = null;
  let columns: Column[] | null = null;
  /** The last entry placed, so a line broken by a PDF or a mail can join it. */
  let open: { list: string[] } | null = null;

  const inBimester = (b: Bimester | null): SortedBimester => {
    let found = out.find((x) => x.bimester === b);
    if (!found) {
      found = { bimester: b, units: [], leftover: [] };
      out.push(found);
    }
    return found;
  };
  const here = () => (current ??= inBimester(null));
  const loose = (s: string) => {
    here().leftover.push(s);
    return "suelta" as const;
  };
  const newUnit = (): Unit | null => {
    const to = here();
    if (to.units.length >= MAX_UNITS) return null;
    const made = emptyUnit();
    to.units.push(made);
    return made;
  };
  const put = (to: UnitField, entries: string[]): Place => {
    if (entries.length === 0) return to;
    unit ??= newUnit();
    let place: Place = to;
    for (const e of entries) {
      if (unit && e.length <= MAX_ITEM && unit[to].length < MAX_ITEMS) {
        unit[to].push(e);
        open = { list: unit[to] };
      } else place = loose(e);
    }
    return place;
  };
  const setTitle = (raw: string): Place => {
    if (!unit) return loose(raw);
    let title = raw;
    const w = readWeeks(title);
    if (w) {
      unit.from_week = w.from;
      unit.to_week = w.to;
      title = w.rest;
    }
    title = unquote(title);
    if (title.length > MAX_TITLE) return loose(title);
    unit.title = title;
    return "unidad";
  };

  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (isDivider(raw)) {
      lines.push({ text: raw, place: null });
      if (!raw.includes("|")) {
        columns = null;
        open = null;
      }
      continue;
    }
    const cells = cellsOf(raw);
    if (cells) {
      const heads = cells.map(columnOf);
      if (heads.filter(Boolean).length >= 2) {
        columns = heads;
        field = null;
        lines.push({ text: raw, place: "titulo_campo" });
        continue;
      }
      if (columns) {
        const cols = columns;
        const value = (c: Column) => clean(cells[cols.indexOf(c)] ?? "");
        // A row without a unit name continues the unit above it (a merged cell).
        if (cols.includes("unidad") && value("unidad")) {
          unit = newUnit();
          setTitle(value("unidad").replace(prefix(UNIT, value("unidad")), ""));
        }
        cells.forEach((cell, i) => {
          const c = cols[i] ?? null;
          const said = clean(cell);
          if (!said || c === "unidad") return;
          if (c === "semanas") {
            const w = readWeeks(/semana/i.test(said) ? said : `semana ${said}`);
            if (w && !w.rest && unit) {
              unit.from_week = w.from;
              unit.to_week = w.to;
            } else loose(said);
          } else if (c) put(c, split(cell));
          else loose(said);
        });
        open = null;
        lines.push({ text: raw, place: cols.includes("unidad") ? "unidad" : "suelta" });
        continue;
      }
    }
    columns = null;

    const line = clean(raw);
    const p = plain(line);
    const b = BIMESTER.exec(p);
    if (b) {
      const word = (b[1] ?? b[2])!;
      current = inBimester((ROMAN[word] ?? ORDINAL[word] ?? Number(word)) as Bimester);
      unit = null;
      field = null;
      open = null;
      const rest = line.slice(b[0].length).replace(/^[\s:.\-–—]+/, "");
      if (rest) loose(rest);
      lines.push({ text: raw, place: "bimestre" });
      continue;
    }
    const uh = UNIT.exec(p);
    if (uh) {
      const made = newUnit();
      field = null;
      open = null;
      if (made) unit = made;
      const place = made ? setTitle(line.slice(uh[0].length)) : loose(line);
      lines.push({ text: raw, place: place === "suelta" ? "suelta" : "unidad" });
      continue;
    }
    // «Evaluación: …», «Evaluación»: a heading, with or without its first entries.
    const colon = line.indexOf(":");
    const named = fieldOf(colon >= 0 ? line.slice(0, colon) : line);
    if (named) {
      field = named;
      open = null;
      const rest = colon >= 0 ? line.slice(colon + 1).trim() : "";
      const place = rest ? put(named, split(rest)) : "titulo_campo";
      lines.push({ text: raw, place });
      continue;
    }
    const w = readWeeks(line);
    if (w && !w.rest.replace(/^duracion\s*:?$/i, "") && unit) {
      unit.from_week = w.from;
      unit.to_week = w.to;
      lines.push({ text: raw, place: "semanas" });
      continue;
    }
    if (unit && !unit.title && !field) {
      lines.push({ text: raw, place: setTitle(line) });
      continue;
    }
    if (field) {
      // Set inside `put`, which the compiler does not follow.
      const into = (open as { list: string[] } | null)?.list;
      const last = into?.at(-1);
      const broken =
        last !== undefined &&
        !BULLET.test(raw) &&
        /^\p{Ll}/u.test(line) &&
        !/[.;:!?]$/.test(last) &&
        last.length + line.length < MAX_ITEM;
      if (broken) {
        into![into!.length - 1] = `${last} ${line}`;
        lines.push({ text: raw, place: field });
      } else lines.push({ text: raw, place: put(field, split(line)) });
      continue;
    }
    lines.push({ text: raw, place: loose(line) });
  }

  const order = (x: SortedBimester) =>
    x.bimester === null ? 0 : BIMESTERS.indexOf(x.bimester) + 1;
  return { bimesters: out.sort((a, z) => order(a) - order(z)), lines };
}

/** The start of `line` that `re` matches once its accents are gone, as written. */
function prefix(re: RegExp, line: string): string {
  const m = re.exec(plain(line));
  return m ? line.slice(0, m[0].length) : "";
}

/**
 * Gives a bimester to the part of the text that names none. When the text names others, that
 * part is its heading (the course, the year): it joins the first one found, so it is not lost.
 */
export function assignBimesters(
  sorted: SortedText,
  fallback: Bimester,
): { bimester: Bimester; units: Unit[]; leftover: string[] }[] {
  const named = sorted.bimesters.filter((b) => b.bimester !== null);
  const loose = sorted.bimesters.find((b) => b.bimester === null);
  const out = named.map((b) => ({
    bimester: b.bimester!,
    units: [...b.units],
    leftover: [...b.leftover],
  }));
  if (!loose || (loose.units.length === 0 && loose.leftover.length === 0)) return out;
  if (loose.units.length === 0 && out[0]) {
    out[0].leftover.unshift(...loose.leftover);
    return out;
  }
  let to = out.find((b) => b.bimester === fallback);
  if (!to) out.push((to = { bimester: fallback, units: [], leftover: [] }));
  const units = [...loose.units, ...to.units];
  to.units = units.slice(0, MAX_UNITS);
  to.leftover.unshift(
    ...loose.leftover,
    ...units
      .slice(MAX_UNITS)
      .flatMap((u) => [u.title, ...u.can_do, ...u.topics, ...u.assessed, ...u.materials])
      .filter(Boolean),
  );
  return out.sort((a, b) => a.bimester - b.bimester);
}
