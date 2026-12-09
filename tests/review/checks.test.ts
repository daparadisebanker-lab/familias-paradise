import { describe, expect, it } from "vitest";

import {
  otherStudentsNamed,
  runChecks,
  suggestionKind,
  type CheckInput,
} from "@/lib/review/checks";
import { scheduledFor } from "@/lib/review/schedule";
import { promiseState } from "@/lib/replies/promise";

const base: CheckInput = {
  stageVariant: "global_primary",
  firstName: "Camila",
  moment: "El martes explicó con fichas por qué un medio es igual a dos cuartos.",
  question: "¿Cómo lo demostrarías con comida?",
  behind: [{ kind: "aprendizaje", text: "Matemática: representar fracciones." }],
  rosterFirstNames: ["Camila", "Joaquín", "Ana", "Sofía"],
};
const checks = (over: Partial<CheckInput>) => runChecks({ ...base, ...over }).map((f) => f.check);

describe("review checks (deterministic)", () => {
  it("a concrete, linked, open window passes", () => {
    expect(runChecks(base)).toEqual([]);
  });
  it("an empty adjective without a fact fails «hecho concreto»", () => {
    const [f] = runChecks({ ...base, moment: "Trabajó muy bien esta semana." });
    expect(f?.check).toBe("hecho_concreto");
    expect(f?.message).toBe("Adjetivo sin hecho: «muy bien».");
  });
  it("no learning or goal row fails «aprendizaje vinculado»", () => {
    expect(checks({ behind: [] })).toContain("aprendizaje_vinculado");
    expect(checks({ behind: [{ kind: "mapa", text: "Su meta de Oficio." }] })).toEqual([]);
  });
  it("a yes/no question fails «pregunta abierta»; Early Years carries a task instead", () => {
    expect(checks({ question: "¿Te gustó el proyecto?" })).toContain("pregunta_abierta");
    expect(checks({ question: "Dele una planta." })).toContain("pregunta_abierta");
    expect(checks({ stageVariant: "early_years", question: "Dele una planta." })).toEqual([]);
  });
  it("another student's name is flagged with a rewrite of the moment", () => {
    const [f] = runChecks({
      ...base,
      moment: "Ayudó a Joaquín a terminar su maqueta cuando él se atrasó.",
    });
    expect(f?.check).toBe("otro_estudiante");
    expect(f?.suggestion).toBe("Ayudó a un compañero a terminar su maqueta cuando él se atrasó.");
    // Accents and case are matched as whole words only.
    expect(otherStudentsNamed("Habló con ANA y Sofía.", "Camila", base.rosterFirstNames)).toEqual([
      "Ana",
      "Sofía",
    ]);
    expect(otherStudentsNamed("Usó una banana.", "Camila", base.rosterFirstNames)).toEqual([]);
  });
  it("a sensitive topic is flagged towards a hard week", () => {
    expect(checks({ moment: "El lunes tuvo una pelea en el recreo." })).toContain("tema_sensible");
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
