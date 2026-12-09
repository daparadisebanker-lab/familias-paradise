import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  processCapture,
  processPending,
  processStudentWindow,
  sweepKey,
} from "@/lib/drafting/pipeline";
import { JOBS } from "@/lib/jobs";
import { runJob } from "@/lib/jobs/run";
import { createFixtureDrafter, type Drafter } from "@/lib/ports/drafter";
import { setPorts } from "@/lib/ports";

import { DENIED, expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";

/** A drafter that records every call, so a test can prove it was never called. */
function spyDrafter(inner: Drafter = createFixtureDrafter()): Drafter & { calls: number } {
  const spy = {
    name: inner.name,
    calls: 0,
    async draft(input: Parameters<Drafter["draft"]>[0]) {
      spy.calls++;
      return inner.draft(input);
    },
  };
  return spy;
}

async function captureOf(db: TestDb, studentKey: string, week = 13): Promise<string> {
  const r = await db.system((tx) =>
    tx.one<{ capture_id: string }>("select capture_id from public.windows where id = $1", [
      SEED.window(studentKey, week),
    ]),
  );
  return r.capture_id;
}

async function windowOf(db: TestDb, studentKey: string, week = 13) {
  return db.system((tx) =>
    tx.one<{
      status: string;
      stage_variant: string;
      drafted_by: string | null;
      moment: string | null;
      question: string | null;
    }>(
      "select status::text, stage_variant::text, drafted_by::text, moment, question from public.windows where id = $1",
      [SEED.window(studentKey, week)],
    ),
  );
}

/** Week 14 has no windows in the seed: new captures go there (windows are append-only). */
const NEW_WEEK = 14;

/** A new capture with a transcript, for a student with no window yet this week. */
async function newCapture(
  db: TestDb,
  studentKey: string,
  transcript: string,
  week = NEW_WEEK,
): Promise<string> {
  return db.system(async (tx) => {
    const st = await tx.one<{ section_id: string; tutor_staff_id: string }>(
      "select s.section_id, sec.tutor_staff_id from public.students s join public.sections sec on sec.id = s.section_id where s.id = $1",
      [SEED.students[studentKey]],
    );
    const c = await tx.one<{ id: string }>(
      `insert into public.captures (student_id, staff_id, week_id, client_capture_id, transcript, observed_on)
       values ($1, $2, $3, $5, $4, '2027-06-01') returning id`,
      [
        SEED.students[studentKey],
        st.tutor_staff_id,
        SEED.week(week),
        transcript,
        `test-${studentKey}-${week}`,
      ],
    );
    await tx.query(
      `insert into public.windows (id, student_id, week_id, status, capture_id, stage_variant)
       select $4, $1, $2, 'transcrito', $3, sec.stage::text::public.stage_variant
         from public.students s join public.sections sec on sec.id = s.section_id where s.id = $1`,
      [SEED.students[studentKey], SEED.week(week), c.id, SEED.window(studentKey, week)],
    );
    return c.id;
  });
}

describe("drafting pipeline (E3-02, E3-05, E3-08)", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());

  it("drafts a usable capture into listo or marcado, with sources and a run record", async () => {
    const id = await captureOf(db, "sofia");
    const out = await processCapture(id);
    expect(out.status).toBe("succeeded");
    expect(["listo", "marcado"]).toContain(out.result?.outcome);
    const w = await windowOf(db, "sofia");
    expect(["listo", "marcado"]).toContain(w.status);
    expect(w.drafted_by).toBe("pipeline");
    expect(w.moment).toMatch(/fichas/);
    const behind = await db.system((tx) =>
      tx.query<{ kind: string; source_ref: string }>(
        "select kind::text, source_ref from public.window_behind where window_id = $1",
        [SEED.window("sofia", 13)],
      ),
    );
    for (const r of behind) expect(r.source_ref).toMatch(/^(syllabus|mapa|capture):/);
    const runs = await db.system((tx) =>
      tx.query<{
        outcome: string;
        prompt_version: string;
        model: string;
        drafter: string;
        checks: Record<string, string>;
      }>(
        "select outcome::text, prompt_version, model, drafter, checks from public.draft_runs where capture_id = $1",
        [id],
      ),
    );
    expect(runs).toHaveLength(1);
    expect(runs[0]!.prompt_version).toMatch(/^gate-1\+fixture-/);
    expect(runs[0]!.drafter).toBe("fixture");
    expect(Object.keys(runs[0]!.checks)).toContain("otro_estudiante");
  });

  it("is idempotent: a second call is skipped and writes nothing", async () => {
    const id = await captureOf(db, "sofia");
    const again = await processCapture(id);
    expect(again.status).toBe("skipped");
    const n = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.draft_runs where capture_id = $1",
        [id],
      ),
    );
    expect(n.n).toBe(1);
  });

  it("transcribes a capture with audio and no transcript first", async () => {
    const id = await captureOf(db, "nicolas");
    const out = await processCapture(id);
    expect(out.status).toBe("succeeded");
    const c = await db.system((tx) =>
      tx.one<{ transcript: string | null }>(
        "select transcript from public.captures where id = $1",
        [id],
      ),
    );
    expect(c.transcript).toBeTruthy();
    expect(["listo", "marcado"]).toContain((await windowOf(db, "nicolas")).status);
  });

  it("concurrent runs on the same capture produce one draft", async () => {
    const id = await newCapture(
      db,
      "camila",
      "El miércoles midió el patio con una cuerda y anotó los metros en su cuaderno.",
    );
    const results = await Promise.all([processCapture(id), processCapture(id), processCapture(id)]);
    expect(results.filter((r) => r.status === "succeeded")).toHaveLength(1);
    const n = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.draft_runs where capture_id = $1",
        [id],
      ),
    );
    expect(n.n).toBe(1);
  });

  it("a sensitive transcript never reaches the drafter: dificil, no content, tutor notified", async () => {
    const spy = spyDrafter();
    setPorts({ drafter: spy });
    try {
      const id = await newCapture(
        db,
        "bruno",
        "Hoy Bruno vomitó en el recreo y lo llevamos a la enfermería.",
      );
      const out = await processCapture(id);
      expect(out.result?.outcome).toBe("dificil");
      expect(spy.calls).toBe(0);
      const w = await windowOf(db, "bruno", NEW_WEEK);
      expect(w).toMatchObject({
        status: "dificil",
        stage_variant: "dificil",
        drafted_by: null,
        moment: null,
      });
      const run = await db.system((tx) =>
        tx.one<{
          outcome: string;
          drafter_called: boolean;
          sensitive_by: string;
          sensitive_categories: string[];
        }>(
          "select outcome::text, drafter_called, sensitive_by, sensitive_categories from public.draft_runs where capture_id = $1",
          [id],
        ),
      );
      expect(run).toMatchObject({
        outcome: "dificil",
        drafter_called: false,
        sensitive_by: "rule",
      });
      expect(run.sensitive_categories).toContain("salud");
      const mail = await db.system((tx) =>
        tx.query<{ template: string; body: string }>(
          "select template, payload::text as body from public.outbox where template = 'aviso_semana_dificil'",
        ),
      );
      expect(mail.length).toBeGreaterThanOrEqual(1);
      expect(JSON.stringify(mail)).not.toMatch(/vomit|Bruno/);
    } finally {
      setPorts({ drafter: createFixtureDrafter() });
    }
  });

  it("names another student → marcado with an otro_estudiante flag and a rewrite", async () => {
    const id = await newCapture(
      db,
      "ariana",
      "El jueves Ariana armó con Gael una maqueta del ciclo del agua con botellas.",
    );
    const out = await processCapture(id);
    expect(out.result?.outcome).toBe("marcado");
    const flags = await db.system((tx) =>
      tx.query<{ check: string; suggestion: string | null }>(
        'select "check"::text as check, suggestion from public.window_flags where window_id = $1 and resolved_at is null',
        [SEED.window("ariana", NEW_WEEK)],
      ),
    );
    const f = flags.find((x) => x.check === "otro_estudiante");
    expect(f).toBeTruthy();
    expect(f!.suggestion ?? "").not.toMatch(/Gael/);
  });

  it("nothing usable → marcado without a drafting call", async () => {
    const spy = spyDrafter();
    setPorts({ drafter: spy });
    try {
      const id = await newCapture(db, "emilia", "Eh, bueno, este, nada, ya.");
      const out = await processCapture(id);
      expect(out.result?.outcome).toBe("marcado");
      expect(spy.calls).toBe(0);
    } finally {
      setPorts({ drafter: createFixtureDrafter() });
    }
  });

  it("only goals shared with the family can appear, and invented ids are dropped", async () => {
    const liar: Drafter = {
      name: "liar",
      async draft() {
        return {
          output: {
            moment: "El martes ordenó los datos de su encuesta en una tabla de doble entrada.",
            behind: [
              {
                kind: "aprendizaje",
                label: "Lo que aprendió",
                text: "Organizar datos en tablas.",
                source_ref: "syllabus:00000000-0000-4000-8000-000000000000",
              },
              {
                kind: "mapa",
                label: "Su Mapa Personal",
                text: "Una meta que no existe.",
                source_ref: "mapa:00000000-0000-4000-8000-000000000001",
              },
            ],
            question: "¿Qué descubriste al ordenar tus datos?",
            pdp_question: null,
            flags: [],
          },
          promptVersion: "liar-1",
          model: "liar",
          latencyMs: 0,
          usage: { inputTokens: 1, outputTokens: 1, costUsdMicros: 1 },
        };
      },
    };
    setPorts({ drafter: liar });
    try {
      const id = await newCapture(
        db,
        "joaquin",
        "El martes ordenó los datos de su encuesta en una tabla.",
      );
      const out = await processCapture(id);
      expect(out.status).toBe("succeeded");
      const behind = await db.system((tx) =>
        tx.query("select 1 from public.window_behind where window_id = $1", [
          SEED.window("joaquin", NEW_WEEK),
        ]),
      );
      expect(behind).toHaveLength(0);
      const run = await db.system((tx) =>
        tx.one<{ dropped_rows: number }>(
          "select dropped_rows from public.draft_runs where capture_id = $1",
          [id],
        ),
      );
      expect(run.dropped_rows).toBe(2);
      expect(out.result?.outcome).toBe("marcado");
    } finally {
      setPorts({ drafter: createFixtureDrafter() });
    }
  });

  it("an invalid structure from the drafter is refused and recorded", async () => {
    const bad: Drafter = {
      name: "bad",
      async draft() {
        return {
          output: { moment: "x".repeat(400) } as never,
          promptVersion: "bad-1",
          model: "bad",
          latencyMs: 0,
          usage: { inputTokens: 0, outputTokens: 0, costUsdMicros: 0 },
        };
      },
    };
    setPorts({ drafter: bad });
    try {
      const id = await newCapture(
        db,
        "adrian",
        "El jueves construyó un puente de palitos que resistió tres cuadernos.",
      );
      const out = await processCapture(id);
      expect(out).toMatchObject({ status: "failed", errorCode: "draft_invalid_output" });
      expect((await windowOf(db, "adrian", NEW_WEEK)).status).toBe("transcrito");
    } finally {
      setPorts({ drafter: createFixtureDrafter() });
    }
  });

  it("a failing drafter records an error run and the claim can be retried", async () => {
    const broken: Drafter = {
      name: "broken",
      async draft() {
        throw new Error("provider_down: timeout");
      },
    };
    setPorts({ drafter: broken });
    const id = await newCapture(
      db,
      "isabella",
      "El lunes explicó a la clase cómo cuidó su planta de frijol.",
    );
    const out = await processCapture(id);
    expect(out.status).toBe("failed");
    const run = await db.system((tx) =>
      tx.one<{ outcome: string; error: string }>(
        "select outcome::text, error from public.draft_runs where capture_id = $1",
        [id],
      ),
    );
    expect(run).toMatchObject({ outcome: "error", error: "provider_down" });
    expect((await windowOf(db, "isabella", NEW_WEEK)).status).toBe("transcrito");
    setPorts({ drafter: createFixtureDrafter() });
    const retry = await processCapture(id);
    expect(retry.status).toBe("succeeded");
  });

  it("a screen that keeps failing routes the window to the tutor (fails closed)", async () => {
    const noScreen: Drafter = {
      ...createFixtureDrafter(),
      name: "noscreen",
      async screen() {
        throw new Error("provider_down: 529");
      },
    };
    setPorts({ drafter: noScreen });
    try {
      const id = await newCapture(
        db,
        "luciana",
        "El viernes leyó en voz alta el cuento que escribió con su grupo.",
      );
      expect((await processCapture(id)).status).toBe("failed");
      expect((await processCapture(id)).status).toBe("failed");
      const third = await processCapture(id);
      expect(third.result?.outcome).toBe("dificil");
      expect((await windowOf(db, "luciana", NEW_WEEK)).status).toBe("dificil");
    } finally {
      setPorts({ drafter: createFixtureDrafter() });
    }
  });

  it("Global Secondary: checks the student's own text without rewriting it", async () => {
    const before = await windowOf(db, "mateo");
    expect(before.drafted_by).toBe("student");
    const out = await processStudentWindow(SEED.window("mateo", 13));
    expect(out.status).toBe("succeeded");
    const after = await windowOf(db, "mateo");
    expect(after.moment).toBe(before.moment);
    expect(after.question).toBe(before.question);
    expect(["listo", "marcado"]).toContain(after.status);
    const kinds = await db.system((tx) =>
      tx.query<{ kind: string }>(
        "select kind::text from public.window_behind where window_id = $1 order by position",
        [SEED.window("mateo", 13)],
      ),
    );
    expect(kinds.map((k) => k.kind)).toContain("ascend");
    // Same text: a second check is skipped.
    expect((await processStudentWindow(SEED.window("mateo", 13))).status).toBe("skipped");
  });

  it("the sweep job is registered and processes what is waiting", async () => {
    expect(JOBS["redactar-capturas"]).toBeDefined();
    expect(sweepKey(new Date("2027-05-27T15:04:00Z"))).toBe("2027-05-27T10:04");
    const summary = await processPending();
    expect(summary.failed).toBe(0);
    const waiting = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.windows where status in ('capturado', 'transcrito') and capture_id is not null",
      ),
    );
    expect(waiting.n).toBe(0);
    const res = await runJob(
      "redactar-capturas",
      "k1",
      JOBS["redactar-capturas"]!.run.bind(null, db.clock),
    );
    expect(res.status).toBe("succeeded");
  });
});

describe("draft run details stay inside the section (access)", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
    await processCapture(await captureOf(db, "sofia"));
  });
  afterAll(() => db.close());

  const SQL = "select checks, reason, suggestion from public.draft_runs where window_id = $1";
  it("the section tutor reads the run", async () => {
    expect(await db.as.staff("lucia").query(SQL, [SEED.window("sofia", 13)])).toHaveLength(1);
  });
  it("staff of another section, guardians and students read nothing", async () => {
    expect(await db.as.staff("carla").query(SQL, [SEED.window("sofia", 13)])).toHaveLength(0);
    const g = await db.as
      .guardian("rosa_torres")
      .query(SQL, [SEED.window("sofia", 13)])
      .catch(() => []);
    expect(g).toHaveLength(0);
    const s = await db.as
      .student("mateo")
      .query(SQL, [SEED.window("sofia", 13)])
      .catch(() => []);
    expect(s).toHaveLength(0);
  });
  it("nobody but the system writes runs", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.draft_runs (window_id, prompt_version, model, outcome) values ($1, 'x', 'x', 'listo')",
          [SEED.window("sofia", 13)],
        ),
      DENIED,
    );
  });
});
