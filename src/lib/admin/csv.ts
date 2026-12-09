/**
 * Minimal RFC 4180 CSV reader (no dependency): comma or semicolon separated (spreadsheets
 * in Peru often export with ";"), quoted fields with "" escapes, CRLF or LF, optional BOM.
 * Returns the header (trimmed, lower-cased) and the data rows with their 1-based line
 * number in the file (the header is line 1), so the dry-run report can point at a row.
 */
export interface CsvTable {
  header: string[];
  rows: { line: number; values: Record<string, string> }[];
}

export class CsvError extends Error {
  constructor(
    readonly code: "csv_empty" | "csv_unterminated_quote" | "csv_too_large" | "csv_column_count",
    readonly line?: number,
  ) {
    super(`${code}: invalid CSV${line ? ` at line ${line}` : ""}`);
    this.name = "CsvError";
  }
}

export const CSV_MAX_BYTES = 2_000_000;
export const CSV_MAX_ROWS = 5_000;

function detectDelimiter(firstLine: string): "," | ";" {
  const commas = (firstLine.match(/,/g) ?? []).length;
  const semis = (firstLine.match(/;/g) ?? []).length;
  return semis > commas ? ";" : ",";
}

export function parseCsv(input: string): CsvTable {
  if (input.length > CSV_MAX_BYTES) throw new CsvError("csv_too_large");
  const text = input.replace(/^﻿/, "");
  if (!text.trim()) throw new CsvError("csv_empty");
  const delimiter = detectDelimiter(text.slice(0, text.search(/\r?\n|$/)));

  const records: { line: number; fields: string[] }[] = [];
  let field = "";
  let fields: string[] = [];
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        if (ch === "\n") line += 1;
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === "") {
      quoted = true;
    } else if (ch === delimiter) {
      fields.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      fields.push(field);
      records.push({ line: recordLine, fields });
      fields = [];
      field = "";
      line += 1;
      recordLine = line;
    } else {
      field += ch;
    }
  }
  if (quoted) throw new CsvError("csv_unterminated_quote", recordLine);
  if (field !== "" || fields.length) {
    fields.push(field);
    records.push({ line: recordLine, fields });
  }
  const nonEmpty = records.filter((r) => r.fields.some((f) => f.trim() !== ""));
  if (!nonEmpty.length) throw new CsvError("csv_empty");
  if (nonEmpty.length - 1 > CSV_MAX_ROWS) throw new CsvError("csv_too_large");
  const [head, ...body] = nonEmpty;
  const header = head!.fields.map((h) => h.trim().toLowerCase());
  const rows = body.map((r) => {
    if (r.fields.length > header.length) throw new CsvError("csv_column_count", r.line);
    const values: Record<string, string> = {};
    header.forEach((h, idx) => {
      values[h] = (r.fields[idx] ?? "").trim();
    });
    return { line: r.line, values };
  });
  return { header, rows };
}
