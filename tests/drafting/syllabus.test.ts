import { readFile } from "node:fs/promises";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { csvToSyllabus, parseCsv, parseSyllabus } from "@/lib/drafting/syllabus/format";
import { loadSyllabus } from "@/lib/drafting/syllabus/load";

import { freshDb, type TestDb } from "../helpers/db";

const SAMPLE = path.resolve(import.meta.dirname, "../../data/syllabus/ejemplo-2027.json");

const CSV = `school_year,section,area,bimester,unit,title,starts_on,ends_on,outcome_code,outcome_text
2027,4.º B,Matemática,3,6,"Medidas de longitud, masa y tiempo",2027-09-06,2027-10-01,4B-MAT-6-1,"Estima y mide longitudes, con regla y cinta."
2027,4.º B,Matemática,3,6,"Medidas de longitud, masa y tiempo",2027-09-06,2027-10-01,4B-MAT-6-2,Convierte metros en centímetros.
`;

describe("syllabus format (E3-03)", () => {
  it("reads quoted CSV fields with commas", () => {
    const rows = parseCsv(CSV);
    expect(rows).toHaveLength(3);
    expect(rows[1]![5]).toBe("Medidas de longitud, masa y tiempo");
  });

  it("groups CSV rows into units with outcomes", () => {
    const r = parseSyllabus(CSV, "csv");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.file.sections[0]!.units).toHaveLength(1);
    expect(r.file.sections[0]!.units[0]!.outcomes.map((o) => o.code)).toEqual([
      "4B-MAT-6-1",
      "4B-MAT-6-2",
    ]);
  });

  it("refuses missing columns, bad dates, repeated units and repeated outcome codes", () => {
    expect(parseSyllabus("section,area\n4.º B,X", "csv").ok).toBe(false);
    const base = JSON.parse(JSON.stringify(csvToSyllabus(CSV))) as {
      sections: { units: { starts_on: string; ends_on: string; outcomes: { code: string }[] }[] }[];
    };
    const badDates = structuredClone(base);
    badDates.sections[0]!.units[0]!.ends_on = "2027-01-01";
    expect(parseSyllabus(JSON.stringify(badDates), "json").ok).toBe(false);
    const repeatedCode = structuredClone(base);
    repeatedCode.sections[0]!.units[0]!.outcomes[1]!.code = "4B-MAT-6-1";
    expect(parseSyllabus(JSON.stringify(repeatedCode), "json").ok).toBe(false);
    const repeatedUnit = structuredClone(base);
    repeatedUnit.sections[0]!.units.push(structuredClone(repeatedUnit.sections[0]!.units[0]!));
    const r = parseSyllabus(JSON.stringify(repeatedUnit), "json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0]!.message).toMatch(/Unidad repetida/);
    expect(parseSyllabus("{not json", "json").ok).toBe(false);
  });

  it("the sample file is valid and fictional", async () => {
    const text = await readFile(SAMPLE, "utf8");
    expect(parseSyllabus(text, "json").ok).toBe(true);
    expect(text).not.toMatch(/cambridge|\bIB\b|dios|relig/i);
  });
});

describe("syllabus loader (E3-03)", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());

  const count = () =>
    db.system((tx) =>
      tx.one<{ n: number }>("select count(*)::int as n from public.syllabus_units"),
    );

  it("a dry run plans the changes and writes nothing", async () => {
    const parsed = parseSyllabus(await readFile(SAMPLE, "utf8"), "json");
    if (!parsed.ok) throw new Error("sample invalid");
    const before = await count();
    const report = await db.system((tx) => loadSyllabus(tx, parsed.file, { dryRun: true }));
    expect(report.ok).toBe(true);
    expect(report.counts.insert).toBe(7);
    expect((await count()).n).toBe(before.n);
    expect(report.notInFile.length).toBeGreaterThan(0);
  });

  it("applies, then a second load is unchanged; an edit is an update", async () => {
    const parsed = parseSyllabus(await readFile(SAMPLE, "utf8"), "json");
    if (!parsed.ok) throw new Error("sample invalid");
    const before = await count();
    const first = await db.system((tx) => loadSyllabus(tx, parsed.file, { dryRun: false }));
    expect(first.counts.insert).toBe(7);
    expect((await count()).n).toBe(before.n + 7);
    const again = await db.system((tx) => loadSyllabus(tx, parsed.file, { dryRun: false }));
    expect(again.counts).toEqual({ insert: 0, update: 0, unchanged: 7 });
    parsed.file.sections[0]!.units[0]!.title = "Decimales en compras, medidas y recetas";
    const edited = await db.system((tx) => loadSyllabus(tx, parsed.file, { dryRun: false }));
    expect(edited.counts.update).toBe(1);
  });

  it("an unknown section refuses the whole file", async () => {
    const parsed = parseSyllabus(CSV.replace(/4\.º B/g, "9.º Z"), "csv");
    if (!parsed.ok) throw new Error("csv invalid");
    const before = await count();
    const report = await db.system((tx) => loadSyllabus(tx, parsed.file, { dryRun: false }));
    expect(report.ok).toBe(false);
    expect(report.issues[0]!.message).toMatch(/No existe la sección/);
    expect((await count()).n).toBe(before.n);
  });

  it("staff of another section cannot read the loaded units (RLS unchanged)", async () => {
    const rows = await db.as
      .staff("carla")
      .query(
        "select 1 from public.syllabus_units su join public.sections s on s.id = su.section_id where s.name = '4.º B'",
      );
    expect(rows).toHaveLength(0);
  });
});
