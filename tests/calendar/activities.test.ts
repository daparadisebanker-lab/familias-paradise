// The school's 2027 plan of activities (content/activities/plan-actividades-2027.json): real,
// undated. It is read as it is, never given a date, and named by the school's rules.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  activitiesFor,
  activitySourceLine,
  activityYear,
  BEST_SENTENCE,
  parseActivities,
  perspectivesArea,
  SCHOOL_ACTIVITIES,
} from "@/lib/calendar/activities";
import { STAGES } from "@/lib/domain/enums";

const file = join(
  import.meta.dirname,
  "..",
  "..",
  "content",
  "activities",
  "plan-actividades-2027.json",
);
const raw = () =>
  JSON.parse(readFileSync(file, "utf8")) as { activities: Record<string, unknown>[] };

describe("actividades del colegio 2027", () => {
  it("reads all fourteen activities of the plan, in its order", () => {
    expect(SCHOOL_ACTIVITIES.map((a) => a.n)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14,
    ]);
  });

  it("has no dates and refuses one: nothing is invented", () => {
    const text = JSON.stringify(SCHOOL_ACTIVITIES);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    const dated = raw();
    dated.activities[0]!.date = "2027-05-14";
    expect(() => parseActivities(dated)).toThrow();
  });

  it("lists each stage's activities by the stage names Early Years, Global Primary, Global Secondary", () => {
    expect(activitiesFor("early_years").map((a) => a.n)).toEqual([1, 2, 4, 6, 8, 13, 14]);
    expect(activitiesFor("global_primary").map((a) => a.n)).toEqual([
      1, 2, 3, 4, 5, 6, 8, 10, 11, 12, 13,
    ]);
    expect(activitiesFor("global_secondary").map((a) => a.n)).toEqual([
      1, 2, 3, 4, 5, 7, 8, 9, 10, 12, 13,
    ]);
    const words = JSON.stringify(SCHOOL_ACTIVITIES);
    expect(words).not.toMatch(/Inicial|Primaria|Secundaria|Global Perspectives/);
  });

  it("names the Global Perspectives area by stage and grade", () => {
    const area = (stage: Parameters<typeof activitiesFor>[0], grades?: number[]) =>
      activitiesFor(stage, grades).find((a) => a.n === 5)?.area ??
      activitiesFor(stage, grades).find((a) => a.n === 2)!.area;
    expect(area("early_years")).toBe("Perspectivas globales");
    expect(area("global_primary", [4])).toBe("Perspectivas globales");
    expect(area("global_secondary", [1])).toBe("GP - Social Sciences");
    expect(area("global_secondary", [1, 2])).toBe("GP - Social Sciences");
    expect(area("global_secondary", [3])).toBe("Business");
    expect(area("global_secondary", [4, 5])).toBe("Business");
    expect(area("global_secondary", [2, 4])).toBe(
      "GP - Social Sciences (1.º–2.º) y Business (3.º–5.º)",
    );
    expect(area("global_secondary")).toBe("GP - Social Sciences (1.º–2.º) y Business (3.º–5.º)");
    expect(perspectivesArea("global_secondary", [5])).toBe("Business");
    // Areas that are not Global Perspectives keep their name everywhere.
    expect(activitiesFor("global_secondary", [3]).find((a) => a.n === 1)!.area).toBe(
      "Comunicación / Tecnología",
    );
  });

  it("puts every activity in one theme, for the children whose stage has it", () => {
    const kids = STAGES.map((stage) => ({ stage }));
    const all = activityYear(kids).flatMap((t) => t.activities);
    expect(all.map((a) => a.activity.n).sort((a, b) => a - b)).toEqual(
      SCHOOL_ACTIVITIES.map((a) => a.n),
    );
    for (const { activity, children } of all)
      expect(children.map((c) => c.stage)).toEqual(activity.stages);
    // No empty card: Early Years has nothing in Matemática.
    expect(activityYear([{ stage: "early_years" }]).map((t) => t.key)).not.toContain("matematica");
  });

  it("says how often, in plain Spanish", () => {
    expect(SCHOOL_ACTIVITIES.find((a) => a.n === 1)!.frequency).toBe("Un día a la semana");
    expect(SCHOOL_ACTIVITIES.find((a) => a.n === 2)!.frequency).toBe("Cada dos años");
    expect(SCHOOL_ACTIVITIES.filter((a) => a.yearly)).toHaveLength(12);
  });

  it("names the Cambridge English exams only with the exact BEST English Centre sentence", () => {
    expect(BEST_SENTENCE).toBe(
      "a través de BEST English Centre (PE030), nuestro Centro Examinador Autorizado de Cambridge English",
    );
    const exams = SCHOOL_ACTIVITIES.find((a) => a.n === 3)!;
    expect(exams.note).toContain(BEST_SENTENCE);
    expect(JSON.stringify(SCHOOL_ACTIVITIES)).not.toMatch(
      /colegio Cambridge|currículo Cambridge|programa Cambridge|centro examinador Paradise/i,
    );
    // Only the exams mention Cambridge, and they carry the sentence.
    for (const a of SCHOOL_ACTIVITIES.filter((x) => /Cambridge/.test(x.name)))
      expect(a.note, a.name).toContain(BEST_SENTENCE);
  });

  it("families read a generic source; staff may read the document's name (decision 2)", () => {
    expect(activitySourceLine("familia")).toBe("Fuente: plan de actividades del colegio 2027");
    expect(activitySourceLine("familia")).not.toMatch(
      /Plan Internacional|Plan Anual|PEI|Reglamento/,
    );
    expect(activitySourceLine("personal")).toMatch(/Plan Internacional de Actividades/);
  });
});
