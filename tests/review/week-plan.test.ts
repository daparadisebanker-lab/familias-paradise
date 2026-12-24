// The teacher's home (DESIGN_GUIDE «Portal docente», «La semana»): the week's jobs in the
// order the week happens, most urgent first by the clock, each with where the family meets
// it. planWeek is pure, so the clock is just the `now` of the data.
import { describe, expect, it } from "vitest";

import type { WeekHomeData } from "@/lib/review/week-home";
import { headline, planWeek, splitWork, type WorkKey } from "@/lib/review/week-plan";

const SECTION = { id: "s-4b", name: "4.º B", stage: "global_primary", role: "tutor" } as const;

/** Week 13 of the demo year: capture closes Friday 3:00 p. m., the send is Friday 4:00 p. m. */
function home(over: Partial<WeekHomeData> = {}, now = "2027-05-27T10:00:00-05:00"): WeekHomeData {
  return {
    now: new Date(now).toISOString(),
    today: now.slice(0, 10),
    week: {
      number: 13,
      isHoliday: false,
      captureClosesAt: new Date("2027-05-28T15:00:00-05:00").toISOString(),
      sendAt: new Date("2027-05-28T16:00:00-05:00").toISOString(),
      captureOpen: true,
      pastSend: false,
    },
    sections: [SECTION],
    section: SECTION,
    sectionOff: false,
    states: { sin_momento: 2, capturado: 1, borrador: 14, por_revisar: 1, aprobado: 0 },
    enrolled: 18,
    absent: 0,
    missing: [
      { id: "a", name: "Renata C." },
      { id: "b", name: "Fabián C." },
    ],
    delivered: 190,
    attendance: { kind: "clase", total: 18, recorded: 0, late: 0, absent: 0, lastAt: null },
    replies: { waiting: 0, overdue: 0, dueSoon: 0, talks: 0 },
    messages: { waiting: 0, overdue: 0, dueSoon: 0, reviews: 0 },
    gaps: [],
    learning: { bimester: 2, evidence: 40, lastEvidenceOn: "2027-05-26", withResult: 0 },
    next: null,
    upcoming: 0,
    ...over,
  } as WeekHomeData;
}

const keys = (d: WeekHomeData): WorkKey[] => planWeek(d).map((i) => i.key);

describe("planWeek: the most urgent job first, by the clock", () => {
  it("a school morning starts with attendance", () => {
    const items = planWeek(home());
    expect(items[0]!.key).toBe("asistencia");
    expect(headline(items)).toBe("Lo primero ahora: la asistencia de hoy.");
  });

  it("in the afternoon before the close, the missing moments come before attendance", () => {
    const k = keys(home({}, "2027-05-27T15:00:00-05:00"));
    expect(k.indexOf("captura")).toBeLessThan(k.indexOf("asistencia"));
  });

  it("an overdue reply comes before everything but a morning without attendance", () => {
    const d = home({ replies: { waiting: 1, overdue: 1, dueSoon: 0, talks: 0 } });
    expect(keys(d).slice(0, 2)).toEqual(["asistencia", "respuestas"]);
    const recorded = home({
      replies: { waiting: 1, overdue: 1, dueSoon: 0, talks: 0 },
      attendance: { kind: "clase", total: 18, recorded: 18, late: 0, absent: 0, lastAt: null },
    });
    expect(keys(recorded)[0]).toBe("respuestas");
  });

  it("once capture closes on Friday, the review is the job", () => {
    const d = home(
      {
        week: { ...home().week!, captureOpen: false },
        attendance: { kind: "clase", total: 18, recorded: 18, late: 1, absent: 0, lastAt: null },
      },
      "2027-05-28T15:30:00-05:00",
    );
    const items = planWeek(d);
    expect(items[0]!.key).toBe("revision");
    expect(items[0]!.state.words).toBe("Para hoy");
    expect(headline(items)).toBe("Lo primero ahora: revisar y aprobar.");
  });

  it("ties keep the order the week happens", () => {
    const k = keys(home());
    const order: WorkKey[] = ["aprendizajes", "avisos", "telar"];
    const at = order.map((key) => k.indexOf(key));
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("a week with everything done says so", () => {
    const d = home({
      states: { sin_momento: 0, capturado: 0, borrador: 0, por_revisar: 0, aprobado: 18 },
      missing: [],
      attendance: { kind: "clase", total: 18, recorded: 18, late: 0, absent: 0, lastAt: null },
      learning: null,
    });
    const items = planWeek(d);
    expect(items.every((i) => i.state.kind !== "pendiente")).toBe(true);
  });
});

describe("planWeek: who sees which job", () => {
  it("a teacher who is not the tutor gets no drafts and no review", () => {
    const teacher = { ...SECTION, role: "teacher" } as const;
    const k = keys(home({ section: teacher, sections: [teacher] }));
    expect(k).not.toContain("controles");
    expect(k).not.toContain("revision");
    expect(k).toContain("captura");
    expect(k).toContain("asistencia");
  });

  it("a delegate reviews like the tutor", () => {
    const delegate = { ...SECTION, role: "delegate" } as const;
    expect(keys(home({ section: delegate }))).toContain("revision");
  });

  it("only a Global Secondary tutor gets Ascend and the students who write", () => {
    expect(keys(home())).not.toContain("ascend");
    const gs = { ...SECTION, stage: "global_secondary", role: "tutor" } as const;
    expect(keys(home({ section: gs }))).toEqual(expect.arrayContaining(["ascend", "estudiantes"]));
    const gsTeacher = { ...gs, role: "teacher" } as const;
    expect(keys(home({ section: gsTeacher }))).not.toContain("ascend");
  });

  it("without a section the messages and the replies remain", () => {
    expect(keys(home({ section: null, sections: [] }))).toEqual(["mensajes", "respuestas"]);
  });
});

describe("splitWork: a panel for what asks for something now, a line for the rest", () => {
  it("keeps the first job first and loses none", () => {
    const items = planWeek(home({ messages: { waiting: 1, overdue: 1, dueSoon: 0, reviews: 1 } }));
    const { active, rest } = splitWork(items);
    expect(active[0]).toBe(items[0]);
    expect(active.map((i) => i.key)).toContain("mensajes");
    expect(active.every((i) => i.state.kind === "pendiente")).toBe(true);
    expect(active.length + rest.length).toBe(items.length);
    expect(items.find((i) => i.key === "mensajes")!.line).toBe(
      "Una familia espera su respuesta; le piden una revisión.",
    );
  });
});

describe("planWeek: where the family meets each job", () => {
  const items = planWeek(home({ next: null }));
  const meet = (k: WorkKey) => items.find((i) => i.key === k)!.meet;

  it("attendance → Bienestar, evidence → Aprendizajes, notices → Calendario", () => {
    expect(meet("asistencia")).toEqual({
      icon: "bienestar",
      words: "La familia lo ve en Bienestar",
    });
    expect(meet("aprendizajes").icon).toBe("aprendizajes");
    expect(meet("avisos").icon).toBe("calendario");
  });

  it("approval → the Momento on Friday at 4:00 p. m.", () => {
    const m = meet("revision");
    expect(m.icon).toBe("momento");
    // formatTime keeps «p. m.» together with no-break spaces.
    expect(m.words.replace(/\s/g, " ")).toBe(
      "La familia recibe el Momento el viernes a las 4:00 p. m.",
    );
  });

  it("every job has a live line, a state in words and a link", () => {
    for (const i of items) {
      expect(i.line.length).toBeGreaterThan(10);
      expect(i.line).not.toMatch(/\.\.|undefined|NaN|\[object/);
      expect(i.state.words.length).toBeGreaterThan(2);
      expect(i.href).toMatch(/^\/docente/);
      expect(i.meet.words.length).toBeGreaterThan(10);
    }
  });

  it("never says «ventana» or «herramientas»", () => {
    const text = JSON.stringify(planWeek(home()));
    expect(text).not.toMatch(/ventana|herramienta/i);
  });
});

describe("planWeek: the work cards' counts («vivo» meter and initials)", () => {
  it("counts the week's work in whole numbers, never more done than there is", () => {
    const items = planWeek(home());
    const by = (k: WorkKey) => items.find((i) => i.key === k)!;
    expect(by("captura").progress).toEqual({ done: 16, of: 18, label: "con momento" });
    expect(by("captura").people).toEqual(["Renata C.", "Fabián C."]);
    expect(by("asistencia").progress).toEqual({ done: 0, of: 18, label: "registrados" });
    expect(by("revision").progress).toEqual({ done: 0, of: 16, label: "aprobados" });
    for (const it of items) {
      if (!it.progress) continue;
      expect(Number.isInteger(it.progress.done) && Number.isInteger(it.progress.of)).toBe(true);
      expect(it.progress.done).toBeLessThanOrEqual(it.progress.of);
      expect(it.progress.label).not.toMatch(/%/);
    }
  });

  it("names only students the line already names, and only for capture", () => {
    const items = planWeek(home());
    const withPeople = items.filter((i) => i.people?.length).map((i) => i.key);
    expect(withPeople).toEqual(["captura"]);
  });
});
