import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { AttendanceMonth } from "@/lib/academics/attendance";
import { loadSpaceChildren, loadSpacePanels, SPACE_LOADERS } from "@/lib/family/spaces";
import { loadAprendizajesSummary } from "@/lib/family/spaces/aprendizajes";
import { attendanceSentence, attendanceState, loadBienestar } from "@/lib/family/spaces/bienestar";
import { termOf } from "@/lib/family/spaces/child";
import { comunicacionPanel, loadConversation } from "@/lib/family/spaces/comunicacion";
import { loadComunidad } from "@/lib/family/spaces/comunidad";
import { futuroLaterPanel } from "@/lib/family/spaces/futuro";
import { loadFamilyMapa, mapaPanel } from "@/lib/family/spaces/mapa";
import { loadBimesterSummary } from "@/lib/family/spaces/resumen";
import { loadRuta } from "@/lib/family/spaces/ruta";
import { SPACE_KEYS, SPACE_SURFACE, spaceHref } from "@/lib/family/spaces/types";
import { MAPA_GOALS } from "@/seed/data";

import { freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const now = () => db.clock.now();
const rosa = () => db.actors.guardian("rosa_torres");
const V = () => SEED.students.valentina!;
const M = () => SEED.students.mateo!;
const T = () => SEED.students.thiago!;

/** Every private goal text of the seed: none may ever reach a guardian. */
const PRIVATE = MAPA_GOALS.filter((g) => !g.shared).map((g) => g.text);

describe("the eight panels on Inicio (Rosa Torres)", () => {
  it("gives Valentina eight panels, in order, each with a live sentence and its source", async () => {
    const panels = await loadSpacePanels(rosa(), { id: V(), stage: "global_primary" }, now());
    expect(panels.map((p) => p.key)).toEqual([...SPACE_KEYS]);
    for (const p of panels) {
      expect(p.sentence.length).toBeGreaterThan(10);
      expect(p.source.length).toBeGreaterThan(3);
      expect(p.state.label.length).toBeGreaterThan(2);
      expect(`${p.name} ${p.sentence} ${p.source} ${p.state.label}`).not.toMatch(
        /herramienta|ventana/i,
      );
    }
    const by = Object.fromEntries(panels.map((p) => [p.key, p]));
    expect(by.bienestar!.sentence).toBe("Asistió dieciocho días de mayo, sin faltas.");
    expect(by.bienestar!.source).toMatch(/^Registro de asistencia · /);
    // The state speaks of the record, never of the child.
    expect(by.bienestar!.state).toEqual({ kind: "al_dia", label: "Registro al día" });
    expect(by.mapa!.sentence).toBe("Valentina comparte dos metas con ustedes: Ser y Oficio.");
    expect(by.futuro!.state.kind).toBe("por_venir");
    expect(by.futuro!.href).toBe(`/futuro/${V()}`);
    expect(by.comunidad!.sentence).toBe("Reunión de aula con las familias, jueves 3 de junio.");
    expect(by.comunidad!.state).toEqual({ kind: "por_venir", label: "Por venir en junio" });
    expect(by.resumen!.state).toEqual({ kind: "en_curso", label: "Semana 3 de 10" });
    expect(by.ruta!.sentence).toMatch(/«Preguntar y esperar»/);
    // The practices are the seed's examples until the school's programme arrives.
    expect(by.ruta!.source).toMatch(/^Práctica de ejemplo · Momento del /);
    expect(by.mapa!.source).toMatch(/^Metas que Valentina comparte · al /);
  });

  it("opens Paradise Ascend from Mateo's Futuro, and names Thiago's map «Mi camino»", async () => {
    const mateo = await loadSpacePanels(rosa(), { id: M(), stage: "global_secondary" }, now());
    const futuro = mateo.find((p) => p.key === "futuro")!;
    expect(futuro.href).toBe(`/ascend/${M()}`);
    expect(futuro.state.kind).toBe("en_curso");
    const thiago = await loadSpacePanels(rosa(), { id: T(), stage: "early_years" }, now());
    expect(thiago.find((p) => p.key === "mapa")!.name).toBe("Mi camino");
    expect(thiago.find((p) => p.key === "futuro")!.href).toBe(`/futuro/${T()}`);
  });

  it("keeps the surfaces in a rhythm where no two touching panels share one", () => {
    const s = SPACE_KEYS.map((k) => SPACE_SURFACE[k]);
    for (let i = 1; i < s.length; i++) expect(s[i]).not.toBe(s[i - 1]); // one column
    for (let i = 2; i < s.length; i++) expect(s[i]).not.toBe(s[i - 2]); // two columns
  });

  it("links every space for one child, Futuro by stage", () => {
    expect(spaceHref("futuro", "x", "global_secondary")).toBe("/ascend/x");
    expect(spaceHref("futuro", "x", "early_years")).toBe("/futuro/x");
    expect(spaceHref("comunicacion", "x", "global_primary")).toBe("/comunicacion?hijo=x");
  });
});

describe("a family sees nothing of another family's child", () => {
  it("every loader returns nothing for Milagros Huamán reading Valentina", async () => {
    const other = db.actors.guardian("milagros_huaman");
    for (const key of SPACE_KEYS) {
      expect(await SPACE_LOADERS[key](other, V(), now()), key).toBeNull();
    }
    expect(await loadSpacePanels(other, { id: V(), stage: "global_primary" }, now())).toEqual([]);
    expect(await loadBienestar(other, V(), now())).toBeNull();
    expect(await loadFamilyMapa(other, V(), now())).toBeNull();
    expect(await loadConversation(other, V(), now())).toBeNull();
    expect(await loadBimesterSummary(other, V(), now())).toBeNull();
    expect(await loadAprendizajesSummary(other, V(), now())).toBeNull();
    const children = (await loadSpaceChildren(other)).map((c) => c.id);
    expect(children).not.toContain(V());
    expect((await loadComunidad(other, now())).map((c) => c.child.id)).not.toContain(V());
    const ruta = await loadRuta(other, now());
    expect(ruta?.children.map((c) => c.child.id) ?? []).not.toContain(V());
  });

  it("an unverified guardian has no children and no panels", async () => {
    const pedro = db.actors.guardian("pedro_ramos");
    expect(await loadSpaceChildren(pedro)).toEqual([]);
    expect(await loadComunidad(pedro, now())).toEqual([]);
  });

  it("staff and students read no family space", async () => {
    for (const actor of [db.actors.staff("lucia"), db.actors.student("valentina")]) {
      for (const key of SPACE_KEYS) expect(await SPACE_LOADERS[key](actor, V(), now())).toBeNull();
      expect(await loadSpaceChildren(actor)).toEqual([]);
    }
  });
});

describe("the Mapa Personal a family reads", () => {
  it("never carries a private goal to a guardian", async () => {
    expect(PRIVATE.length).toBeGreaterThan(0);
    for (const id of [V(), M(), T()]) {
      const mapa = await loadFamilyMapa(rosa(), id, now());
      expect(mapa).not.toBeNull();
      const panels = await loadSpacePanels(rosa(), { id, stage: mapa!.child.stage }, now());
      const everything = JSON.stringify({ mapa, panels });
      for (const text of PRIVATE) expect(everything).not.toContain(text);
    }
    // Valentina keeps Carácter and Contribución to herself: not counted, not drawn.
    const v = (await loadFamilyMapa(rosa(), V(), now()))!;
    expect(v.goals.map((g) => g.question).sort()).toEqual(["oficio", "ser"]);
    const fig = mapaPanel(v, now()).figure;
    expect(fig.kind).toBe("metas");
    if (fig.kind === "metas") {
      const hidden = fig.lanes.filter((l) => !l.shared);
      expect(hidden.map((l) => l.question).sort()).toEqual(["caracter", "contribucion"]);
      expect(hidden.every((l) => l.marks.length === 0)).toBe(true);
    }
  });

  it("is row-level security first: a guardian's own query sees shared goals only", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query<{ text: string; shared_with_family: boolean }>(
        "select text, shared_with_family from public.mapa_goals",
      );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.shared_with_family)).toBe(true);
    for (const text of PRIVATE) expect(rows.map((r) => r.text)).not.toContain(text);
  });

  it("says plainly when nothing is shared", () => {
    const p = mapaPanel(
      {
        child: { id: "x", firstName: "Ana", stage: "global_primary" } as never,
        name: "Mapa Personal",
        goals: [],
        weeks: [],
        today: null,
      },
      new Date("2027-05-27T15:00:00Z"),
    );
    expect(p.sentence).toBe("Ana todavía no comparte metas con ustedes.");
    expect(p.state).toEqual({ kind: "sin_registros", label: "Lo decide Ana" });
    expect(p.source).toMatch(/^Lo que Ana decide compartir · al /);
  });
});

describe("the page loaders", () => {
  it("Bienestar: the month, and this bimester's Momentos about Ser and Carácter only", async () => {
    const b = (await loadBienestar(rosa(), M(), now()))!;
    expect(b.month.month).toBe("2027-05");
    expect(b.momentos.every((m) => m.question === "ser" || m.question === "caracter")).toBe(true);
    expect(b.bimesterMomentos).toBeGreaterThanOrEqual(b.momentos.length);
    expect(b.latestMomentoId).not.toBeNull();
    const april = (await loadBienestar(rosa(), M(), now(), "2027-04"))!;
    expect(april.month.month).toBe("2027-04");
  });

  it("Comunicación: one thread for the child, the family's own replies, notices", async () => {
    const c = (await loadConversation(rosa(), V(), now()))!;
    expect(c.turns.length).toBeGreaterThan(0);
    expect(c.turns[0]!.week).toBeGreaterThanOrEqual(c.turns.at(-1)!.week);
    expect(c.notices.some((e) => e.title === "Reunión de aula con las familias")).toBe(true);
    expect(c.notices.every((e) => e.kind !== "momento")).toBe(true);
    // Replies are per guardian: Jorge does not read Rosa's.
    const jorge = await loadConversation(db.actors.guardian("jorge_quispe"), V(), now());
    if (jorge) {
      const mine = new Set(c.turns.flatMap((t) => t.replies.map((r) => r.id)));
      for (const t of jorge.turns) for (const r of t.replies) expect(mine.has(r.id)).toBe(false);
    }
  });

  it("Resumen: the current bimester by default, an earlier one on request, never a future one", async () => {
    const s = (await loadBimesterSummary(rosa(), V(), now()))!;
    expect(s.bimester).toBe(2);
    expect(s.inCourse).toBe(true);
    expect(s.available).toEqual([1, 2]);
    expect(s.subjects.length).toBeGreaterThan(0);
    const first = (await loadBimesterSummary(rosa(), V(), now(), 1))!;
    expect(first.bimester).toBe(1);
    expect(first.inCourse).toBe(false);
    expect((await loadBimesterSummary(rosa(), V(), now(), 4))!.bimester).toBe(2);
  });

  it("Ruta: the month's practices and each child's latest Momento", async () => {
    const r = (await loadRuta(rosa(), now()))!;
    expect(r.month).toBe(5);
    expect(r.practices.find((p) => p.month === 5)?.title).toBe("Preguntar y esperar");
    expect(r.children.map((c) => c.child.id).sort()).toEqual([V(), M(), T()].sort());
  });

  it("Comunidad: dates ahead and the stage's activities, per child", async () => {
    const all = await loadComunidad(rosa(), now());
    const thiago = all.find((c) => c.child.id === T())!;
    expect(thiago.next[0]?.title).toBe("Mañana de juegos con las familias");
    expect(thiago.activities.length).toBeGreaterThan(0);
  });
});

describe("pure sentences", () => {
  const month = (counts: Partial<AttendanceMonth["counts"]>, recorded = true): AttendanceMonth =>
    ({
      studentId: "x",
      month: "2027-05",
      days: recorded ? [{ day: "2027-05-03", recordedAt: new Date(), recordedBy: "x" }] : [],
      counts: {
        presente: 0,
        tardanza: 0,
        falta_justificada: 0,
        falta: 0,
        sin_registro: 0,
        ...counts,
      },
      months: [],
      lastRecorded: null,
    }) as unknown as AttendanceMonth;

  it("attendance in words, absences before late arrivals", () => {
    expect(attendanceSentence(month({ presente: 18 }))).toBe(
      "Asistió dieciocho días de mayo, sin faltas.",
    );
    expect(attendanceSentence(month({ presente: 16, tardanza: 1 }))).toBe(
      "Asistió diecisiete días de mayo y llegó tarde una vez.",
    );
    expect(attendanceSentence(month({ presente: 15, falta: 1, tardanza: 1 }))).toBe(
      "Asistió dieciséis días de mayo y faltó un día.",
    );
    expect(attendanceSentence(month({}))).toBe("Todavía no hay asistencia registrada en mayo.");
  });

  it("attendance state: al día, days the school has not recorded, nothing yet", () => {
    expect(attendanceState(month({ presente: 3 }))).toEqual({
      kind: "al_dia",
      label: "Registro al día",
    });
    expect(attendanceState(month({ presente: 3, sin_registro: 2 }))).toEqual({
      kind: "en_curso",
      label: "Dos días sin registro",
    });
    expect(attendanceState(month({}, false)).kind).toBe("sin_registros");
  });

  it("Futuro before Global Secondary is «por venir», not an error", () => {
    const p = futuroLaterPanel({ id: "x", firstName: "Thiago", stage: "early_years" } as never);
    expect(p.state).toEqual({ kind: "por_venir", label: "Llega en Global Secondary" });
    expect(p.sentence).toBe(
      "Paradise Ascend empieza para Thiago en Global Secondary, después de Global Primary.",
    );
    expect(p.source).toMatch(/incluido en la pensión de Global Secondary/);
  });

  it("Comunicación: pending, sent and read", () => {
    const child = { id: "x", firstName: "Ana", stage: "global_primary", tutorTitle: "tutora" };
    const turn = (replies: { readAt: Date | null }[]) => ({
      id: "w",
      week: 12,
      label: "Sem 12 · 21 may",
      day: "2027-05-21",
      moment: "m",
      question: "q",
      hard: false,
      replies: replies.map((r, i) => ({
        id: `r${i}`,
        text: "t",
        transcript: null,
        audioSeconds: null,
        at: new Date("2027-05-21T23:00:00Z"),
        readBy: null,
        ...r,
      })),
      requests: [],
    });
    const conv = (replies: { readAt: Date | null }[]) =>
      ({ child, turns: [turn(replies)], notices: [], recentWeeks: [11, 12] }) as never;
    expect(comunicacionPanel(conv([])).state.label).toBe("Pendiente de su respuesta");
    expect(comunicacionPanel(conv([])).sentence).toBe(
      "El Momento del 21 de mayo espera su respuesta.",
    );
    expect(comunicacionPanel(conv([{ readAt: null }])).sentence).toBe(
      "Usted respondió el Momento del 21 de mayo; su tutora aún no lee su respuesta.",
    );
    const read = comunicacionPanel(conv([{ readAt: new Date("2027-05-24T15:00:00Z") }]));
    expect(read.state.kind).toBe("al_dia");
    expect(read.sentence).toBe("Su tutora leyó su respuesta el 24 de mayo.");
  });

  it("the school term from the weeks: week, bimester and weeks so far", () => {
    const weeks = Array.from({ length: 40 }, (_, i) => {
      const start = new Date(Date.UTC(2027, 2, 1 + i * 7));
      const end = new Date(start.getTime() + 4 * 86400000);
      return {
        number: i + 1,
        starts_on: start.toISOString().slice(0, 10),
        ends_on: end.toISOString().slice(0, 10),
      };
    });
    const t = termOf(weeks, "2027-05-27", "2027-05-24");
    expect(t.week).toBe(13);
    expect(t.bimester).toBe(2);
    expect(t.weeks).toEqual([11, 20]);
    expect(t.weeksSoFar).toBe(3);
    expect(termOf(weeks, "2027-02-01", "2027-02-01").weeksSoFar).toBe(0);
  });
});
