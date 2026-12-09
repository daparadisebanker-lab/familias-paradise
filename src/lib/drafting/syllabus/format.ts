import { z } from "zod";

/**
 * Syllabus file format (E3-03), documented in docs/DRAFTING.md §3. Two equivalent forms:
 *
 * JSON
 *   { "format": "paradise-syllabus/1", "school_year": 2027,
 *     "sections": [ { "section": "4.º B", "units": [
 *       { "area": "Matemática", "bimester": 2, "unit": 4, "title": "…",
 *         "starts_on": "2027-05-17", "ends_on": "2027-06-11",
 *         "outcomes": [ { "code": "4B-MAT-4-1", "text": "…" } ] } ] } ] }
 *
 * CSV (UTF-8, comma-separated, double quotes for fields with commas; one row per outcome)
 *   school_year,section,area,bimester,unit,title,starts_on,ends_on,outcome_code,outcome_text
 *
 * `section` is the section name exactly as families read it ("4.º B", "Sala de 4 años").
 */
export const SYLLABUS_FORMAT = "paradise-syllabus/1";

const isoDate = z.iso.date();
const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max);

export const outcomeSchema = z.object({
  code: trimmed(2, 30).regex(/^[A-Za-z0-9.\-_]+$/, "Use letras, números, puntos o guiones."),
  text: trimmed(3, 200),
});

export const unitSchema = z
  .object({
    area: trimmed(2, 60),
    bimester: z.coerce.number().int().min(1).max(4),
    unit: z.coerce.number().int().min(1).max(20),
    title: trimmed(3, 160),
    starts_on: isoDate.nullable().optional(),
    ends_on: isoDate.nullable().optional(),
    outcomes: z.array(outcomeSchema).max(12).default([]),
  })
  .refine((u) => !u.starts_on || !u.ends_on || u.starts_on <= u.ends_on, {
    message: "starts_on debe ser anterior o igual a ends_on.",
    path: ["ends_on"],
  })
  .refine((u) => new Set(u.outcomes.map((o) => o.code)).size === u.outcomes.length, {
    message: "Códigos de logro repetidos en la unidad.",
    path: ["outcomes"],
  });
export type SyllabusUnitInput = z.infer<typeof unitSchema>;

export const syllabusFileSchema = z.object({
  format: z.literal(SYLLABUS_FORMAT),
  school_year: z.coerce.number().int().min(2026).max(2100),
  sections: z
    .array(z.object({ section: trimmed(2, 40), units: z.array(unitSchema).min(1).max(200) }))
    .min(1),
});
export type SyllabusFile = z.infer<typeof syllabusFileSchema>;

export const CSV_COLUMNS = [
  "school_year",
  "section",
  "area",
  "bimester",
  "unit",
  "title",
  "starts_on",
  "ends_on",
  "outcome_code",
  "outcome_text",
] as const;

/** Minimal RFC 4180 reader: quoted fields, doubled quotes, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (quoted) throw new Error("syllabus_csv: unterminated quoted field");
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

/** CSV → the JSON form (then validated by the same schema). */
export function csvToSyllabus(text: string): unknown {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error("syllabus_csv: empty file");
  const cols = header.map((h) => h.trim());
  const missing = CSV_COLUMNS.filter((c) => !cols.includes(c));
  if (missing.length) throw new Error(`syllabus_csv: missing columns ${missing.join(", ")}`);
  const at = (r: string[], c: (typeof CSV_COLUMNS)[number]) => (r[cols.indexOf(c)] ?? "").trim();
  const years = new Set(rows.map((r) => at(r, "school_year")));
  if (years.size > 1) throw new Error("syllabus_csv: one school_year per file");
  const sections = new Map<
    string,
    Map<string, Record<string, unknown> & { outcomes: unknown[] }>
  >();
  for (const r of rows) {
    const section = at(r, "section");
    const key = [at(r, "area"), at(r, "bimester"), at(r, "unit")].join("|");
    const units = sections.get(section) ?? new Map();
    sections.set(section, units);
    const unit = units.get(key) ?? {
      area: at(r, "area"),
      bimester: at(r, "bimester"),
      unit: at(r, "unit"),
      title: at(r, "title"),
      starts_on: at(r, "starts_on") || null,
      ends_on: at(r, "ends_on") || null,
      outcomes: [],
    };
    units.set(key, unit);
    if (at(r, "outcome_code") || at(r, "outcome_text")) {
      unit.outcomes.push({ code: at(r, "outcome_code"), text: at(r, "outcome_text") });
    }
  }
  return {
    format: SYLLABUS_FORMAT,
    school_year: [...years][0] ?? "",
    sections: [...sections].map(([section, units]) => ({ section, units: [...units.values()] })),
  };
}

export interface ParseIssue {
  path: string;
  message: string;
}

/** Parse and validate a syllabus file (JSON or CSV by name or content). */
export function parseSyllabus(
  text: string,
  kind: "json" | "csv",
): { ok: true; file: SyllabusFile } | { ok: false; issues: ParseIssue[] } {
  let raw: unknown;
  try {
    raw = kind === "json" ? JSON.parse(text) : csvToSyllabus(text);
  } catch (error) {
    return { ok: false, issues: [{ path: "", message: (error as Error).message }] };
  }
  const parsed = syllabusFileSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    };
  }
  const issues: ParseIssue[] = [];
  parsed.data.sections.forEach((s, si) => {
    const seen = new Set<string>();
    s.units.forEach((u, ui) => {
      const k = `${u.area.toLowerCase()}|${u.bimester}|${u.unit}`;
      if (seen.has(k)) {
        issues.push({
          path: `sections.${si}.units.${ui}`,
          message: `Unidad repetida: ${u.area}, bimestre ${u.bimester}, unidad ${u.unit}.`,
        });
      }
      seen.add(k);
    });
  });
  return issues.length ? { ok: false, issues } : { ok: true, file: parsed.data };
}
