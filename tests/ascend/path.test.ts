import { describe, expect, it } from "vitest";

import { ascendCaption, ascendListLine, ascendSummary } from "@/lib/ascend/copy";
import { tallyPaths } from "@/lib/ascend/counts";
import { ASCEND_ROUTES, ASCEND_STEP_KEYS, gsGrade } from "@/lib/ascend/model";
import { shapeAscendPath, stageSteps, type AscendRecord } from "@/lib/ascend/path";
import { ASCEND_STEPS } from "@/lib/ascend/steps";
import { ASCEND_SCENARIOS, ASCEND_STORIES, planAscend } from "@/seed/ascend";
import { SECTIONS } from "@/seed/data";

const rec = (r: Partial<AscendRecord> & Pick<AscendRecord, "step" | "kind">): AscendRecord => ({
  id: `${r.step}-${r.kind}-${r.on ?? "2027-05-01"}-${r.route ?? "x"}`,
  route: null,
  note: "Una frase.",
  on: "2027-05-01",
  byStudent: r.kind === "decision" || r.kind === "pregunta",
  ...r,
});

const story = (key: string): AscendRecord[] =>
  (ASCEND_STORIES[key] ?? []).map((r, i) => ({
    id: `${key}-${i}`,
    step: r.step,
    kind: r.kind,
    route: r.route ?? null,
    note: r.note,
    on: r.on,
    byStudent: r.kind === "decision" || r.kind === "pregunta",
  }));

describe("Ascend model", () => {
  it("the step keys follow the path's order", () => {
    expect(ASCEND_STEPS.map((s) => s.key)).toEqual([...ASCEND_STEP_KEYS]);
    expect(ASCEND_STEPS.map((s) => s.position)).toEqual(ASCEND_STEPS.map((_, i) => i + 1));
  });
  it("routes are compared from «Compara» on, and only there", () => {
    const first = ASCEND_STEPS.findIndex((s) => s.routes);
    expect(ASCEND_STEPS[first]!.key).toBe("compara");
    expect(ASCEND_STEPS.slice(0, first).every((s) => !s.routes)).toBe(true);
  });
  it("reads the Global Secondary year from the grade label, and nothing outside the stage", () => {
    expect(gsGrade("global_secondary", "3.º de secundaria")).toBe(3);
    expect(gsGrade("global_secondary", "5.° de secundaria")).toBe(5);
    expect(gsGrade("global_secondary", "Secundaria")).toBeNull();
    expect(gsGrade("global_primary", "3.º de primaria")).toBeNull();
    expect(gsGrade("early_years", "Sala de 4 años")).toBeNull();
  });
});

describe("shapeAscendPath", () => {
  it("one column per step, in order, whatever order the steps come in", () => {
    const p = shapeAscendPath([...ASCEND_STEPS].reverse(), [], 3);
    expect(p.columns.map((c) => c.step.key)).toEqual([...ASCEND_STEP_KEYS]);
    expect(p.fork).toBe(ASCEND_STEP_KEYS.indexOf("compara"));
  });
  it("a 1.º student with nothing recorded is at the start: everything still to come", () => {
    const p = shapeAscendPath(ASCEND_STEPS, [], 1);
    expect(p.walked).toBe(-1);
    expect(p.next?.step.key).toBe("organiza");
    expect(p.columns.every((c) => c.state !== "hecho")).toBe(true);
    expect(p.decided).toBe(false);
    expect(p.total).toBe(0);
  });
  it("earlier years are behind the student; in their year, up to the last step with a record", () => {
    const p = shapeAscendPath(ASCEND_STEPS, [rec({ step: "intereses", kind: "conversacion" })], 3);
    expect(p.columns.find((c) => c.step.key === "se_conoce")!.state).toBe("hecho");
    expect(p.columns.find((c) => c.step.key === "intereses")!.state).toBe("hecho");
    expect(p.next?.step.key).toBe("profesion");
    expect(p.columns.find((c) => c.step.key === "cv")!.state).toBe("por_venir");
    expect(p.stages.map((s) => s.state)).toEqual(["hecho", "actual", "pendiente", "pendiente"]);
  });
  it("an open question does not move «Hoy», even on a step still to come", () => {
    const p = shapeAscendPath(ASCEND_STEPS, [rec({ step: "postula", kind: "pregunta" })], 5);
    expect(p.next?.step.key).toBe("ensayo");
    expect(p.questions).toHaveLength(1);
  });
  it("puts a record on the trunk, or on the lane of its route; marks never repeat in a cell", () => {
    const p = shapeAscendPath(
      ASCEND_STEPS,
      [
        rec({ step: "compara", kind: "exploracion", route: "tacna" }),
        rec({ step: "compara", kind: "exploracion", route: "tacna", on: "2027-05-02" }),
        rec({ step: "compara", kind: "conversacion" }),
        rec({ step: "plan", kind: "decision", route: "peru" }),
        rec({ step: "plan", kind: "pregunta", route: "peru" }),
      ],
      5,
    );
    const compara = p.columns.find((c) => c.step.key === "compara")!;
    expect(compara.trunk.marks).toEqual(["knot"]);
    expect(compara.lanes.tacna.marks).toEqual(["knot"]);
    expect(compara.lanes.tacna.records).toHaveLength(2);
    expect(compara.lanes.extranjero.marks).toEqual([]);
    const plan = p.columns.find((c) => c.step.key === "plan")!;
    expect(plan.lanes.peru.marks).toEqual(["decision", "pregunta"]);
    expect(p.decided).toBe(true);
    expect(p.routes.map((r) => r.route)).toEqual([...ASCEND_ROUTES]);
  });
  it("ignores records on steps it does not know", () => {
    const p = shapeAscendPath(
      ASCEND_STEPS.slice(0, 3),
      [rec({ step: "plan", kind: "decision" })],
      5,
    );
    expect(p.total).toBe(0);
  });
  it("the four stages for the small Steps figure", () => {
    const p = shapeAscendPath(ASCEND_STEPS, [], 4);
    expect(stageSteps(p, { se_conoce: "a", explora: "b", compara: "c", decide: "d" })).toEqual([
      { key: "se_conoce", label: "a", state: "hecho" },
      { key: "explora", label: "b", state: "hecho" },
      { key: "compara", label: "c", state: "actual" },
      { key: "decide", label: "d", state: "pendiente" },
    ]);
  });
});

describe("the three scenarios", () => {
  const naomi = shapeAscendPath(ASCEND_STEPS, story("5b_naomi"), 5);
  const noelia = shapeAscendPath(ASCEND_STEPS, story("4a_noelia"), 4);
  const mateo = shapeAscendPath(ASCEND_STEPS, story("mateo"), 3);

  it("Naomi (5.º) is far along, with a decision abroad and evidence at most steps", () => {
    expect(naomi.routes.find((r) => r.route === "extranjero")!.decisions.length).toBeGreaterThan(0);
    expect(naomi.next?.step.key).toBe("postula");
    expect(naomi.columns.filter((c) => c.records.length > 0).length).toBeGreaterThanOrEqual(9);
  });
  it("Noelia (4.º) decides in Peru, on the same path, after looking at all three routes", () => {
    expect(noelia.routes.find((r) => r.route === "peru")!.decisions.length).toBeGreaterThan(0);
    expect(noelia.routes.find((r) => r.route === "extranjero")!.decisions).toEqual([]);
    const compara = noelia.columns.find((c) => c.step.key === "compara")!;
    expect(ASCEND_ROUTES.every((r) => compara.lanes[r].records.length > 0)).toBe(true);
  });
  it("Mateo (3.º) has not decided, has open questions, and that reads as normal", () => {
    expect(mateo.decided).toBe(false);
    expect(mateo.questions.length).toBeGreaterThan(0);
    expect(ascendSummary(mateo, "familia", "Mateo")).toMatch(/es lo normal/);
    expect(ascendListLine(mateo)).toBe("Todavía explora.");
  });
  it("every scenario student is in the seed, in the year the scenario says", () => {
    for (const sc of ASCEND_SCENARIOS) {
      const section = SECTIONS.find((s) => s.students.some((st) => st.key === sc.student));
      expect(section?.stage).toBe("global_secondary");
      expect(sc.title).toContain(section!.name);
    }
  });
});

describe("words and counts", () => {
  const paths = [
    shapeAscendPath(ASCEND_STEPS, story("5b_naomi"), 5),
    shapeAscendPath(ASCEND_STEPS, story("4a_noelia"), 4),
    shapeAscendPath(ASCEND_STEPS, story("mateo"), 3),
  ];
  it("never a score, a level, a percentage or a ranking", () => {
    for (const p of paths) {
      for (const a of ["estudiante", "familia", "docente"] as const) {
        const words = `${ascendCaption(p, a, "X")} ${ascendSummary(p, a, "X")} ${ascendListLine(p)}`;
        expect(words).not.toMatch(
          /%|puntaje|nivel|ranking|mejor|peor|notas?\b|ventana|herramienta/i,
        );
      }
    }
  });
  it("counts students per step and per route in whole numbers", () => {
    const t = tallyPaths(paths);
    expect(t.total).toBe(3);
    expect(t.undecided).toBe(1);
    expect(t.decided).toEqual({ tacna: 1, peru: 2, extranjero: 1 });
    for (const n of [...Object.values(t.byStep), ...Object.values(t.explored)]) {
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeLessThanOrEqual(3);
    }
    expect(t.byStep.organiza).toBeLessThanOrEqual(3);
  });
});

describe("the seed plan", () => {
  const plan = planAscend(SECTIONS);
  const gs = SECTIONS.filter((s) => s.stage === "global_secondary").flatMap((s) => s.students);
  it("gives every Global Secondary student records, and nobody else any", () => {
    const students = new Set(plan.map((r) => r.student));
    expect([...students].sort()).toEqual(gs.map((s) => s.key).sort());
  });
  it("only students note decisions and questions, routes only where the step compares", () => {
    const routes = new Map(ASCEND_STEPS.map((s) => [s.key, s.routes]));
    for (const r of plan) {
      if (r.route) expect(routes.get(r.step)).toBe(true);
      expect(r.note.length).toBeGreaterThan(0);
      expect(r.note.length).toBeLessThanOrEqual(200);
      expect(r.on <= "2027-05-27").toBe(true);
    }
  });
  it("never records a step of a year the student has not reached", () => {
    const grade = new Map(
      SECTIONS.flatMap((s) => s.students.map((st) => [st.key, gsGrade(s.stage, s.gradeLabel)])),
    );
    const stepGrade = new Map(ASCEND_STEPS.map((s) => [s.key, s.grade]));
    for (const r of plan) expect(stepGrade.get(r.step)!).toBeLessThanOrEqual(grade.get(r.student)!);
  });
  it("is the same every time", () => {
    expect(planAscend(SECTIONS)).toEqual(plan);
  });
});
