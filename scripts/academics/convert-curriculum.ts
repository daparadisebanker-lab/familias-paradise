/**
 * tsx scripts/academics/convert-curriculum.ts [<paradise-tacna>/content]
 *
 * Converts the public website's curriculum data (written from the 2026 syllabi) into the
 * typed files Aprendizajes reads, `content/curriculum/*.json`. Every item keeps a `source`
 * that names the website file and the key it came from. Nothing is invented: where the
 * website has no unit per bimester, `units` stays empty (docs/PENDING_SOURCES.md lists it).
 *
 * Inputs (read-only): grades-primary.json, grades-global-secondary.json, early-years.json,
 * english.json, and the examples of recorrido-primary.json / recorrido-global-secondary.json
 * (the same website, same 2026 syllabi; they add the bimester of each «Trabajado en 2026»
 * example). Run it again when the website data changes and review the diff.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

import { format } from "prettier";

const SRC = path.resolve(process.argv[2] ?? "/home/user/paradise-tacna/content");
const OUT = path.resolve("content/curriculum");
const WEB = "Sitio web del colegio (paradise-tacna)";

type Stage = "early_years" | "global_primary" | "global_secondary";

interface Example {
  id: string;
  title: string;
  why: string;
  when: string;
  bimesters: number[];
  label: "Trabajado en 2026";
  source: string;
}
interface Statement {
  id: string;
  text: string;
  /** Early Years only: the moment of the year the website places it in. */
  phase?: "inicia" | "practica" | "consolida" | "al_cerrar";
  source: string;
}
interface Subject {
  id: string;
  key: string;
  name: string;
  position: number;
  /** v=true on the website: taken from the 2026 syllabi; false: completed by the website. */
  fromSyllabus2026: boolean;
  hoursPerWeek: number | null;
  englishTarget: string | null;
  summary: string;
  summarySource: string;
  canDo: Statement[];
  units: { id: string; bimester: number; title: string; source: string }[];
  worked2026: Example[];
}
interface GradeFile {
  grade: number;
  label: string;
  summary: { text: string; source: string } | null;
  subjects: Subject[];
}

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4 };

/** "III bimestre · agosto" → [3]; "I y IV bimestre" → [1, 4]; "Todo el año" → [1, 2, 3, 4]. */
function bimestersOf(when: string): number[] {
  if (/todo el año/i.test(when)) return [1, 2, 3, 4];
  const m = /^([IV]+(?:\s*(?:,|y)\s*[IV]+)*)\s+bimestre/.exec(when.trim());
  if (!m) return [];
  return m[1]!
    .split(/\s*(?:,|y)\s*/)
    .map((r) => ROMAN[r] ?? 0)
    .filter((n) => n > 0);
}

const AREA_KEYS: Record<string, string> = {
  Matemática: "mat",
  Comunicación: "com",
  Inglés: "ing",
  "Ciencia y Tecnología": "cie",
  "Biología, Física y Química": "cie",
  "Personal Social": "per",
  "Ciencias Sociales y DPCC": "soc",
  "Perspectivas globales": "glo",
  "GP - Social Sciences": "glo",
  Business: "glo",
  "Arte y Educación Física": "art",
  "Arte, Educación Física y EPT": "art",
  "Tutoría y Valores": "tut",
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clean = (s: string) =>
  s
    .replace(/\s+/g, " ")
    .replace(/[.;\s]+$/, "")
    .trim();

/**
 * The website writes "lo que sabe hacer al cerrar el grado" as one line of clauses joined by
 * semicolons (and sentences). Each clause becomes one «lo que ya puede hacer» statement.
 * Target lines about English exams are not statements: english.json carries them.
 */
function clauses(text: string): string[] {
  return text
    .split(/;\s*|\.\s+(?=[A-ZÁÉÍÓÚÑ])/)
    .map(clean)
    .filter((c) => c.length > 2)
    .filter((c) => !/^(Meta en|Grupos por nivel)/.test(c))
    .map(capital);
}

async function json<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(path.join(SRC, file), "utf8")) as T;
}

interface GradesFile {
  grades: Record<string, { curso: string; texto: string; v: boolean }[]>;
  summaries: Record<string, string>;
}
interface RecorridoFile {
  areas: {
    key: string;
    g: Record<string, { ex: { t: string; why: string; when: string }[] }>;
  }[];
}
interface EnglishFile {
  hoursPerWeek: { earlyYears: number | null; primary: number; globalSecondary: number };
  primaryTargets: Record<string, string>;
  secondaryGroups: Record<string, string[]>;
}

function englishTarget(stage: Stage, grade: number, english: EnglishFile): string | null {
  if (stage === "global_primary") {
    const t = english.primaryTargets[String(grade)];
    return t ? `Meta de ${grade}.º: ${t}` : null;
  }
  if (stage === "global_secondary") {
    const groups = english.secondaryGroups[grade <= 2 ? "1-2" : "3-5"];
    return groups ? `Grupos por nivel: ${groups.join(", ")}` : null;
  }
  return null;
}

async function gradesStage(
  stage: Stage,
  gradesFile: string,
  recorridoFile: string,
  labelOf: (g: number) => string,
  english: EnglishFile,
): Promise<GradeFile[]> {
  const grades = await json<GradesFile>(gradesFile);
  const recorrido = await json<RecorridoFile>(recorridoFile);
  return Object.entries(grades.grades).map(([g, courses]) => {
    const grade = Number(g);
    return {
      grade,
      label: labelOf(grade),
      summary: grades.summaries[g]
        ? { text: grades.summaries[g]!, source: `${WEB} · ${gradesFile} · summaries.${g}` }
        : null,
      subjects: courses.map((c, i) => {
        const key = AREA_KEYS[c.curso];
        if (!key) throw new Error(`No area key for «${c.curso}» (${gradesFile} grade ${g})`);
        const id = `${stage}:${grade}:${key}`;
        const source = `${WEB} · ${gradesFile} · grades.${g} · ${c.curso}`;
        const examples = recorrido.areas.find((a) => a.key === key)?.g[g]?.ex ?? [];
        return {
          id,
          key,
          name: c.curso,
          position: i + 1,
          fromSyllabus2026: c.v,
          hoursPerWeek:
            key === "ing"
              ? stage === "global_primary"
                ? english.hoursPerWeek.primary
                : english.hoursPerWeek.globalSecondary
              : null,
          englishTarget: key === "ing" ? englishTarget(stage, grade, english) : null,
          summary: c.texto,
          summarySource: source,
          canDo: clauses(c.texto).map((text, n) => ({ id: `${id}:p${n + 1}`, text, source })),
          units: [],
          worked2026: examples.map((e, n) => ({
            id: `${id}:t${n + 1}`,
            title: e.t,
            why: e.why,
            when: e.when,
            bimesters: bimestersOf(e.when),
            label: "Trabajado en 2026" as const,
            source: `${WEB} · ${recorridoFile} · areas.${key}.g.${g}.ex[${n}]`,
          })),
        };
      }),
    };
  });
}

interface EarlyYearsFile {
  areas: {
    key: string;
    name: string;
    plain: string;
    thread: string;
    ages: Record<
      string,
      {
        snap: string;
        intro: string;
        prac: string;
        cons: string;
        ex: { t: string; why: string; when: string }[];
      }
    >;
  }[];
}

async function earlyYears(): Promise<GradeFile[]> {
  const ey = await json<EarlyYearsFile>("early-years.json");
  return ["3", "4", "5"].map((age) => ({
    grade: Number(age),
    label: `${age} años`,
    summary: null,
    subjects: ey.areas.map((a, i) => {
      const id = `early_years:${age}:${a.key}`;
      const at = a.ages[age]!;
      const base = `${WEB} · early-years.json · areas.${a.key}.ages.${age}`;
      return {
        id,
        key: a.key,
        name: a.name,
        position: i + 1,
        fromSyllabus2026: true,
        hoursPerWeek: null,
        englishTarget: null,
        summary: `${a.plain}. ${a.thread}`,
        summarySource: `${WEB} · early-years.json · areas.${a.key} (plain, thread)`,
        canDo: [
          { id: `${id}:p1`, text: clean(at.intro), phase: "inicia", source: `${base}.intro` },
          { id: `${id}:p2`, text: clean(at.prac), phase: "practica", source: `${base}.prac` },
          { id: `${id}:p3`, text: clean(at.cons), phase: "consolida", source: `${base}.cons` },
          { id: `${id}:p4`, text: clean(at.snap), phase: "al_cerrar", source: `${base}.snap` },
        ] satisfies Statement[],
        units: [],
        worked2026: at.ex.map((e, n) => ({
          id: `${id}:t${n + 1}`,
          title: e.t,
          why: e.why,
          when: e.when,
          bimesters: bimestersOf(e.when),
          label: "Trabajado en 2026" as const,
          source: `${base}.ex[${n}]`,
        })),
      };
    }),
  }));
}

async function main() {
  const english = await json<EnglishFile>("english.json");
  const files: [string, Stage, GradeFile[], string][] = [
    [
      "early-years.json",
      "early_years",
      await earlyYears(),
      "Early Years (3, 4 y 5 años): ocho áreas; por edad, lo que inicia, practica y consolida, y ejemplos «Trabajado en 2026». Horas de inglés en Early Years: no están en los datos del sitio (docs/PENDING_SOURCES.md).",
    ],
    [
      "global-primary.json",
      "global_primary",
      await gradesStage(
        "global_primary",
        "grades-primary.json",
        "recorrido-primary.json",
        (g) => `${g}.º de primaria`,
        english,
      ),
      "Global Primary (1.º a 6.º): lo que sabe hacer al cerrar cada grado, por curso; inglés 7 horas a la semana con metas YLE; ejemplos «Trabajado en 2026». Sin unidades por bimestre en el sitio.",
    ],
    [
      "global-secondary.json",
      "global_secondary",
      await gradesStage(
        "global_secondary",
        "grades-global-secondary.json",
        "recorrido-global-secondary.json",
        (g) => `${g}.º de secundaria`,
        english,
      ),
      "Global Secondary (1.º a 5.º): lo que sabe hacer al cerrar cada grado, por curso; inglés 7 horas a la semana en grupos por nivel; GP - Social Sciences en 1.º y 2.º, Business de 3.º a 5.º (clave glo). Sin unidades por bimestre en el sitio.",
    ],
  ];
  await mkdir(OUT, { recursive: true });
  for (const [name, stage, grades, note] of files) {
    const body = {
      _note: note,
      stage,
      convertedFrom: WEB,
      grades,
    };
    // Written as the repository formats it (pnpm format), so a re-run diffs only on content.
    await writeFile(path.join(OUT, name), await format(JSON.stringify(body), { parser: "json" }));
    console.log(
      `${name}: ${grades.length} grades, ${grades.flatMap((g) => g.subjects).length} subjects`,
    );
  }
}

await main();
