import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { liveStep, liveStudents, SCRIPT_STEPS } = await import("@/lib/demo/live");
const { backoffMs, MAX_BACKOFF_MS, POLL_INTERVAL_MS } = await import("@/lib/live/client");

const valentina = liveStudents().find((s) => s.key === "valentina")!;
const base = {
  studentId: valentina.id,
  sectionId: valentina.sectionId,
  weekId: "w",
  windowStatus: "sin_momento",
  asistencia: false,
  aprendizaje: false,
  evento: false,
  respuesta: false,
};

describe("the live demo's students", () => {
  it("one per stage and the three Ascend scenarios, each with a tutor and a family", () => {
    const all = liveStudents();
    expect(new Set(all.map((s) => s.stage))).toEqual(
      new Set(["early_years", "global_primary", "global_secondary"]),
    );
    expect(all.filter((s) => s.note?.startsWith("Ascend"))).toHaveLength(3);
    for (const s of all) {
      expect(s.tutor.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(s.guardian.id).toMatch(/^[0-9a-f-]{36}$/);
    }
  });
});

describe("liveStep", () => {
  it("walks the five steps in order, then says the script is complete", () => {
    expect(liveStep(base, valentina)).toMatchObject({ n: 1, title: "Asistencia" });
    // Attendance shows first on the child's door on Inicio (and in Bienestar).
    expect(liveStep(base, valentina).familia).toBe("/");
    const s2 = { ...base, asistencia: true };
    expect(liveStep(s2, valentina)).toMatchObject({ n: 2, title: "Momento" });
    expect(liveStep(s2, valentina).docente).toMatch(/^\/docente\/captura\?seccion=.*&estudiante=/);
    expect(liveStep({ ...s2, windowStatus: "listo" }, valentina).prompt).toMatch(
      /Familia no ve nada hasta la aprobación y el envío/,
    );
    expect(liveStep({ ...s2, windowStatus: "aprobado" }, valentina).prompt).toMatch(
      /Adelantar al viernes 4:00 p\. m\./,
    );
    const s3 = { ...s2, windowStatus: "entregado" };
    expect(liveStep(s3, valentina)).toMatchObject({
      n: 3,
      familia: `/aprendizajes/${valentina.id}`,
    });
    expect(liveStep({ ...s3, aprendizaje: true }, valentina)).toMatchObject({
      n: 4,
      familia: "/calendario",
    });
    expect(liveStep({ ...s3, aprendizaje: true, evento: true }, valentina)).toMatchObject({
      n: 5,
      docente: "/docente/respuestas",
    });
    const done = { ...s3, aprendizaje: true, evento: true, respuesta: true };
    expect(liveStep(done, valentina).n).toBe(SCRIPT_STEPS + 1);
  });

  it("copy says Momento, never the internal words", () => {
    const states = [
      base,
      { ...base, asistencia: true },
      { ...base, asistencia: true, windowStatus: "borrador" },
      { ...base, asistencia: true, windowStatus: "listo" },
    ];
    for (const s of states) {
      const { prompt, title } = liveStep(s, valentina);
      expect(`${title} ${prompt}`).not.toMatch(/ventana|herramienta|!/i);
    }
  });
});

describe("the poller's backoff", () => {
  it("1 s, 2 s, 4 s … after failures, capped at 15 s; the normal interval otherwise", () => {
    expect(backoffMs(0)).toBe(POLL_INTERVAL_MS);
    expect([1, 2, 3, 4, 5, 9].map((n) => backoffMs(n))).toEqual([
      1000,
      2000,
      4000,
      8000,
      MAX_BACKOFF_MS,
      MAX_BACKOFF_MS,
    ]);
  });
});
