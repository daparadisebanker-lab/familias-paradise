import { randomUUID } from "node:crypto";

import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CURRENT_WEEK } from "@/seed";
import type { StaffActor } from "@/lib/auth/guards";
import { saveCapture, type CaptureFiles } from "@/lib/capture/service";
import { processCapture, processPending, processReviewRequest } from "@/lib/drafting/pipeline";
import { editWindow, requestRerecord } from "@/lib/review/service";

import { freshDb, SEED, type TestDb } from "../helpers/db";

/**
 * The seams between Capture, Review and Drafting, driven through each area's own entry
 * points (the same calls the upload route and the review actions make), not through SQL.
 *
 *   saveCapture → processCapture            a capture becomes a checked draft
 *   editWindow → processReviewRequest       a tutor's edit gets Drafting's checks; 'revisar' closes
 *   requestRerecord → saveCapture           the new recording closes 'regrabar' and is drafted again
 */

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const week = SEED.week(CURRENT_WEEK);
const staff = (key: string) => db.actors.staff(key) as StaffActor;

function webm(size = 24_000): Uint8Array {
  const b = new Uint8Array(size);
  b.set([0x1a, 0x45, 0xdf, 0xa3]);
  return b;
}

async function jpeg(): Promise<Uint8Array> {
  const buf = await sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: 90, g: 140, b: 200 } },
  })
    .jpeg()
    .toBuffer();
  return new Uint8Array(buf);
}

function meta(actorKey: string, studentId: string, extra: Record<string, unknown> = {}) {
  return {
    clientId: randomUUID(),
    studentId,
    staffId: SEED.staff[actorKey],
    recordedAt: db.clock.now().toISOString(),
    audioSeconds: 12,
    audioMime: "audio/webm;codecs=opus",
    ...extra,
  };
}

const save = (actorKey: string, m: Record<string, unknown>, files: CaptureFiles = {}) =>
  saveCapture(staff(actorKey), m, files, { clock: db.clock, media: db.media, demo: true });

/**
 * A student of the section whose window this week still waits for a moment (the next one
 * each call, since each test captures for it). `media`: with voice and image consent.
 */
async function waitingStudent(sectionId: string, media = false): Promise<string> {
  const row = await db.system((tx) =>
    tx.one<{ id: string }>(
      `select st.id from public.windows w join public.students st on st.id = w.student_id
        where w.week_id = $1 and w.status = 'sin_momento' and st.section_id = $2
          and (not $3 or (app.student_has_consent(st.id, 'voz')
                          and app.student_has_consent(st.id, 'imagen')))
        order by st.first_name limit 1`,
      [week, sectionId, media],
    ),
  );
  return row.id;
}

const windowFor = (studentId: string) =>
  db.system((tx) =>
    tx.one<{
      id: string;
      status: string;
      capture_id: string | null;
      drafted_by: string | null;
      moment: string | null;
      question: string | null;
      child_audio_path: string | null;
      drawing_path: string | null;
      drawing_alt: string | null;
      hash: string;
    }>(
      `select w.id, w.status::text, w.capture_id, w.drafted_by::text, w.moment, w.question,
              w.child_audio_path, w.drawing_path, w.drawing_alt,
              app.window_content_hash(w) as hash
         from public.windows w where w.student_id = $1 and w.week_id = $2`,
      [studentId, week],
    ),
  );

const openRequests = (windowId: string) =>
  db.system((tx) =>
    tx.query<{ kind: string; resolved_at: Date | null; resolved_by: string | null }>(
      "select kind::text, resolved_at, resolved_by from public.review_requests where window_id = $1 order by created_at",
      [windowId],
    ),
  );

describe("Capture → Drafting", () => {
  it("demo dictation flows through the Transcriber fixture into a checked draft", async () => {
    const studentId = await waitingStudent(SEED.sections["4b"]!);
    const text = "El martes explicó a su grupo cómo midió la sombra del poste en el patio.";
    const r = await save("lucia", meta("lucia", studentId, { dictation: text }));
    expect(r.windowStatus).toBe("capturado");

    const out = await processCapture(r.captureId, { trigger: "capture" });
    expect(out.status).toBe("succeeded");
    const w = await windowFor(studentId);
    expect(["listo", "marcado"]).toContain(w.status);
    expect(w.drafted_by).toBe("pipeline");
    expect(w.moment).toBeTruthy();
    const c = await db.system((tx) =>
      tx.one<{ transcript: string; source: string }>(
        "select transcript, source::text from public.captures where id = $1",
        [r.captureId],
      ),
    );
    expect(c).toEqual({ transcript: text, source: "dictado_demo" });
    const run = await db.system((tx) =>
      tx.one<{ trigger: string }>(
        "select trigger from public.draft_runs where capture_id = $1 order by created_at desc limit 1",
        [r.captureId],
      ),
    );
    expect(run.trigger).toBe("capture");
  });

  it("an Early Years child's own words and drawing reach the window", async () => {
    const studentId = await waitingStudent(SEED.sections.sala4!, true);
    const r = await save(
      "carla",
      meta("carla", studentId, {
        dictation: "Hoy armó una torre con bloques y contó en voz alta hasta diez.",
        childAudioSeconds: 6,
        childAudioMime: "audio/webm",
        drawingConfirmed: true,
      }),
      { childAudio: webm(12_000), drawing: await jpeg() },
    );
    await processCapture(r.captureId, { trigger: "capture" });
    const w = await windowFor(studentId);
    expect(["listo", "marcado"]).toContain(w.status);
    expect(w.child_audio_path).toMatch(/sus-palabras\.webm$/);
    expect(w.drawing_path).toMatch(/dibujo\.webp$/);
    expect(w.drawing_alt).toMatch(/^Dibujo de /);
  });

  it("the sweep drafts a capture the after() call missed", async () => {
    const studentId = await waitingStudent(SEED.sections["3a"]!);
    await save(
      "diego",
      meta("diego", studentId, { dictation: "El jueves resolvió el problema de las fracciones." }),
    );
    expect((await windowFor(studentId)).status).toBe("capturado");
    const summary = await processPending();
    expect(summary.captures).toBeGreaterThanOrEqual(1);
    expect(["listo", "marcado"]).toContain((await windowFor(studentId)).status);
  });
});

describe("Review → Drafting", () => {
  it("a tutor's edit records 'revisar'; Drafting re-checks and resolves it", async () => {
    const studentId = await waitingStudent(SEED.sections["4b"]!);
    const r = await save(
      "lucia",
      meta("lucia", studentId, { dictation: "El lunes leyó en voz alta el cuento que escribió." }),
    );
    await processCapture(r.captureId);
    const before = await windowFor(studentId);

    const edit = await editWindow(
      staff("lucia"),
      {
        windowId: before.id,
        seenHash: before.hash,
        moment: "El lunes leyó en voz alta el cuento que escribió sobre su barrio.",
        question: before.question ?? "¿Qué parte del cuento le gustó más escribir?",
        behind: [],
      },
      db.clock.now(),
    );
    const requests = await openRequests(before.id);
    expect(requests.filter((q) => q.kind === "revisar" && !q.resolved_at)).toHaveLength(1);

    const out = await processReviewRequest(before.id, { trigger: "review" });
    expect(out.status).toBe("succeeded");
    const after = await windowFor(studentId);
    expect(after.status).toBe(edit.status);
    expect((await openRequests(before.id)).every((q) => q.resolved_at !== null)).toBe(true);
    const run = await db.system((tx) =>
      tx.one<{ trigger: string }>(
        "select trigger from public.draft_runs where window_id = $1 order by created_at desc limit 1",
        [before.id],
      ),
    );
    expect(run.trigger).toBe("review");

    // The same text is checked once.
    expect((await processReviewRequest(before.id)).status).toBe("skipped");
  });

  it("a flag introduced by the edit is caught by the re-check", async () => {
    const studentId = await waitingStudent(SEED.sections["4b"]!);
    const r = await save(
      "lucia",
      meta("lucia", studentId, { dictation: "El miércoles midió el aula con su cinta métrica." }),
    );
    await processCapture(r.captureId);
    const w = await windowFor(studentId);
    const other = await db.system((tx) =>
      tx.one<{ first_name: string }>(
        "select first_name from public.students where section_id = $1 and id <> $2 order by first_name limit 1",
        [SEED.sections["4b"], studentId],
      ),
    );
    const edit = await editWindow(
      staff("lucia"),
      {
        windowId: w.id,
        seenHash: w.hash,
        moment: `El miércoles midió el aula con ${other.first_name} y anotó cada medida.`,
        question: w.question ?? "¿Cómo decidió qué medir primero?",
        behind: [],
      },
      db.clock.now(),
    );
    expect(edit.status).toBe("marcado");
    expect(edit.failures.map((f) => f.check)).toContain("otro_estudiante");
    await processReviewRequest(w.id);
    expect((await windowFor(studentId)).status).toBe("marcado");
  });
});

describe("Review → Capture → Drafting (regrabar)", () => {
  it("the answering capture resolves 'regrabar' and the window is drafted again", async () => {
    const studentId = await waitingStudent(SEED.sections.sala4!);
    const first = await save(
      "carla",
      meta("carla", studentId, { dictation: "Hoy ordenó los cuentos del rincón de lectura." }),
    );
    await processCapture(first.captureId);
    const w = await windowFor(studentId);

    await requestRerecord(
      staff("carla"),
      { windowId: w.id, check: "hecho_concreto" },
      db.clock.now(),
    );
    expect((await openRequests(w.id)).some((q) => q.kind === "regrabar" && !q.resolved_at)).toBe(
      true,
    );

    const second = await save(
      "carla",
      meta("carla", studentId, {
        dictation: "Hoy separó doce libros por color y le contó al grupo cómo los eligió.",
      }),
    );
    const restarted = await windowFor(studentId);
    expect(restarted.status).toBe("capturado");
    expect(restarted.capture_id).toBe(second.captureId);
    const regrabar = (await openRequests(w.id)).find((q) => q.kind === "regrabar")!;
    expect(regrabar.resolved_at).not.toBeNull();
    expect(regrabar.resolved_by).toBe(SEED.staff.carla);

    await processCapture(second.captureId);
    const redrafted = await windowFor(studentId);
    expect(["listo", "marcado"]).toContain(redrafted.status);
    expect(redrafted.moment).toMatch(/libros/);
  });

  it("a hard week is never sent back to capture", async () => {
    const hard = await db.system((tx) =>
      tx.one<{ id: string; student_id: string; capture_id: string | null }>(
        `select w.id, w.student_id, w.capture_id from public.windows w
           join public.students st on st.id = w.student_id
          where w.week_id = $1 and w.status = 'dificil' and st.section_id = $2 limit 1`,
        [week, SEED.sections["4b"]],
      ),
    );
    await db.system((tx) =>
      tx.query(
        `insert into public.review_requests (window_id, student_id, week_id, kind, requested_by, created_at)
         values ($1, $2, $3, 'regrabar', $4, $5)`,
        [hard.id, hard.student_id, week, SEED.staff.lucia, db.clock.now()],
      ),
    );
    await save(
      "lucia",
      meta("lucia", hard.student_id, { dictation: "El martes ayudó a ordenar el aula." }),
    );
    const after = await windowFor(hard.student_id);
    expect(after.status).toBe("dificil");
    expect(after.capture_id).toBe(hard.capture_id);
  });
});
