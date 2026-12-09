import { describe, expect, it } from "vitest";

import { runWindowChecks, type WindowChecksInput } from "@/lib/drafting/checks";
import { buildRosterIndex } from "@/lib/drafting/roster";
import { suggestionKind } from "@/lib/review/checks";
import { scheduledFor } from "@/lib/review/schedule";
import { promiseState } from "@/lib/replies/promise";

/**
 * The review re-runs Drafting's checks on a tutor's edit (src/lib/drafting/recheck.ts).
 * These are the review's cases, now against the one set of rules; the database path is
 * covered in tests/review/service.test.ts and tests/integration/seams.test.ts.
 */
const UNIT = "00000000-0000-4000-8000-000000000001";
const GOAL = "00000000-0000-4000-8000-000000000002";
const roster = [
  { studentId: "camila", firstName: "Camila", lastName: "Rojas Pinto" },
  { studentId: "joaquin", firstName: "Joaquín", lastName: "Paredes Luna" },
  { studentId: "ana", firstName: "Ana", lastName: "Flores Vega" },
  { studentId: "sofia", firstName: "Sofía", lastName: "Mamani Ccori" },
];
type Over = Partial<Omit<WindowChecksInput, "fields">> & {
  fields?: Partial<WindowChecksInput["fields"]>;
};
const input = (over: Over = {}): WindowChecksInput => ({
  stage: "global_primary",
  studentWritten: false,
  index: buildRosterIndex(roster, "camila"),
  allowed: { syllabusIds: new Set([UNIT]), goalIds: new Set([GOAL]) },
  firstUnitTitle: "Fracciones",
  figureSource: "",
  ...over,
  fields: {
    moment: "El martes explicó con fichas por qué un medio es igual a dos cuartos.",
    question: "¿Cómo explicarías con fichas un medio?",
    behind: [
      {
        kind: "aprendizaje",
        text: "Matemática: representar fracciones.",
        source_ref: `syllabus:${UNIT}`,
      },
    ],
    ...over.fields,
  },
});
const run = (over: Over = {}) => {
  const i = input(over);
  // A person's edit: figures they wrote are theirs (as in recheckWindow).
  i.figureSource = [i.fields.moment, i.fields.question].join(" ");
  return runWindowChecks(i);
};
const checks = (over: Over) => run(over).map((f) => f.check);

describe("review checks = drafting checks on a person's edit", () => {
  it("a concrete, linked, open window passes", () => {
    expect(run()).toEqual([]);
  });
  it("an empty adjective without a fact fails «hecho concreto»", () => {
    const [f] = run({ fields: { moment: "Trabajó muy bien esta semana." } });
    expect(f?.check).toBe("hecho_concreto");
    expect(f?.message).toBe("Adjetivo sin hecho: «muy bien».");
  });
  it("a row that does not cite an existing unit or shared goal fails «aprendizaje vinculado»", () => {
    expect(checks({ fields: { behind: [] } })).toContain("aprendizaje_vinculado");
    expect(
      checks({
        fields: { behind: [{ kind: "mapa", text: "Su meta de Oficio.", source_ref: null }] },
      }),
    ).toContain("aprendizaje_vinculado");
    expect(
      checks({
        fields: {
          behind: [{ kind: "mapa", text: "Su meta de Oficio.", source_ref: `mapa:${GOAL}` }],
        },
      }),
    ).toEqual([]);
  });
  it("a yes/no question fails «pregunta abierta»; Early Years carries a task instead", () => {
    expect(checks({ fields: { question: "¿Te gustó el proyecto?" } })).toContain(
      "pregunta_abierta",
    );
    expect(checks({ fields: { question: "Dele unas fichas." } })).toContain("pregunta_abierta");
    expect(
      checks({
        stage: "early_years",
        fields: { question: "Pídale que le explique con fichas qué es un medio." },
      }),
    ).toEqual([]);
  });
  it("another student's name is flagged with a rewrite of the moment, also by diminutive", () => {
    const [f] = run({
      fields: { moment: "El martes ayudó a Joaquín a terminar su maqueta con fichas." },
    });
    expect(f?.check).toBe("otro_estudiante");
    expect(f?.field).toBe("moment");
    expect(f?.suggestion).not.toContain("Joaquín");
    expect(f?.suggestion).toContain("compañero");
    // The review's own rule matched first names only; drafting also catches diminutives.
    expect(
      checks({ fields: { moment: "El martes ayudó a Joaquincito con las fichas de fracciones." } }),
    ).toContain("otro_estudiante");
    expect(
      checks({ fields: { moment: "El martes usó una banana para contar fracciones." } }),
    ).not.toContain("otro_estudiante");
  });
  it("a sensitive topic is flagged towards a hard week", () => {
    const flags = run({ fields: { moment: "El lunes tuvo una pelea en el recreo." } });
    expect(flags.map((f) => f.check)).toContain("tema_sensible");
    expect(suggestionKind("tema_sensible", flags[0]!.suggestion)).toBe("hard_week");
  });
  it("only rewrites can be accepted as they are", () => {
    expect(suggestionKind("otro_estudiante", "Ayudó a un compañero.")).toBe("replace_moment");
    expect(suggestionKind("hecho_concreto", "¿Qué hizo exactamente?")).toBe("rerecord");
    expect(suggestionKind("tema_sensible", null)).toBe("hard_week");
    expect(suggestionKind("pregunta_abierta", "¿Cómo lo hiciste?")).toBe("replace_question");
    expect(suggestionKind("aprendizaje_vinculado", null)).toBe("edit");
  });
});

describe("schedule and the 24 h promise", () => {
  const send = new Date("2027-05-28T21:00:00Z");
  it("approved before 4:00 p. m. → the week's send time; after → the next delivery run", () => {
    expect(scheduledFor(send, new Date("2027-05-28T19:40:00Z"))).toEqual(send);
    const monday = new Date("2027-05-31T13:00:00Z");
    expect(scheduledFor(send, monday)).toEqual(monday);
  });
  it("a reply is on time, due soon after 18 h, overdue after 24 h", () => {
    const created = new Date("2027-05-28T22:00:00Z");
    const at = (h: number) => new Date(created.getTime() + h * 3_600_000);
    expect(promiseState(created, false, at(2)).kind).toBe("on_time");
    expect(promiseState(created, false, at(19)).kind).toBe("due_soon");
    expect(promiseState(created, false, at(26))).toEqual({ kind: "overdue", hoursLate: 2 });
    expect(promiseState(created, true, at(26)).kind).toBe("acknowledged");
  });
});
