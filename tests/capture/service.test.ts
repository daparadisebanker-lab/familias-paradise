import { randomUUID } from "node:crypto";

import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CURRENT_WEEK } from "@/seed";
import { saveCapture, type CaptureFiles } from "@/lib/capture/service";
import { CaptureError } from "@/lib/capture/errors";
import type { StaffActor } from "@/lib/auth/guards";

import { expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const week = SEED.week(CURRENT_WEEK);
const staff = (key: string) => db.actors.staff(key) as StaffActor;

/** Bytes that sniff as WebM (EBML header) and are plausible for a few seconds of voice. */
function webm(size = 24_000): Uint8Array {
  const b = new Uint8Array(size);
  b.set([0x1a, 0x45, 0xdf, 0xa3]);
  return b;
}

async function jpegWithGps(): Promise<Uint8Array> {
  const buf = await sharp({
    create: { width: 2400, height: 1800, channels: 3, background: { r: 200, g: 120, b: 80 } },
  })
    .jpeg()
    .withExif({
      IFD0: { Artist: "Prueba", Copyright: "Prueba" },
      IFD3: { GPSLatitudeRef: "S", GPSLatitude: "18/1 0/1 0/1" },
    })
    .toBuffer();
  return new Uint8Array(buf);
}

function meta(actorKey: string, studentKey: string, extra: Record<string, unknown> = {}) {
  return {
    clientId: randomUUID(),
    studentId: SEED.students[studentKey],
    staffId: SEED.staff[actorKey],
    recordedAt: db.clock.now().toISOString(),
    audioSeconds: 12,
    audioMime: "audio/webm;codecs=opus",
    ...extra,
  };
}

const deps = () => ({ clock: db.clock, media: db.media, demo: false });

async function save(actorKey: string, m: Record<string, unknown>, files: CaptureFiles = {}) {
  return saveCapture(staff(actorKey), m, { audio: webm(), ...files }, deps());
}

async function windowOf(studentKey: string) {
  return db.system((tx) =>
    tx.one<{ status: string; capture_id: string | null }>(
      "select status, capture_id from public.windows where student_id = $1 and week_id = $2",
      [SEED.students[studentKey], week],
    ),
  );
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof CaptureError) return e.code;
    throw e;
  }
  throw new Error("expected a CaptureError");
}

describe("saveCapture · the seam", () => {
  it("stores the capture and moves the window sin_momento → capturado", async () => {
    expect((await windowOf("renata")).status).toBe("sin_momento");
    const m = meta("lucia", "renata");
    const r = await save("lucia", m);
    expect(r.duplicate).toBe(false);
    expect(r.windowStatus).toBe("capturado");
    const w = await windowOf("renata");
    expect(w).toEqual({ status: "capturado", capture_id: r.captureId });
    const row = await db.system((tx) =>
      tx.one<Record<string, unknown>>("select * from public.captures where id = $1", [r.captureId]),
    );
    expect(row).toMatchObject({
      student_id: SEED.students.renata,
      staff_id: SEED.staff.lucia,
      week_id: week,
      client_capture_id: m.clientId,
      audio_mime: "audio/webm",
      source: "voz",
      photo_path: null,
    });
    expect(String(row.audio_path)).toBe(`capturas/${week}/${m.clientId}/voz.webm`);
    expect(db.media.keys()).toContain(row.audio_path);
  });

  it("a retry with the same client id never duplicates", async () => {
    const m = meta("lucia", "fabian");
    const first = await save("lucia", m);
    const again = await save("lucia", m);
    expect(again).toMatchObject({ captureId: first.captureId, duplicate: true });
    const n = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.captures where client_capture_id = $1",
        [m.clientId],
      ),
    );
    expect(n.n).toBe(1);
  });

  it("a second capture leaves a window that is further along untouched", async () => {
    const before = await windowOf("valentina");
    const r = await save("lucia", meta("lucia", "valentina"));
    expect(r.windowStatus).toBe("listo");
    expect(await windowOf("valentina")).toEqual(before);
  });

  it("a re-recording replaces the capture of a window still waiting for transcription", async () => {
    expect((await windowOf("nicolas")).status).toBe("capturado");
    const r = await save("lucia", meta("lucia", "nicolas"));
    expect(await windowOf("nicolas")).toEqual({ status: "capturado", capture_id: r.captureId });
  });

  it("a specialist teacher can capture for a section they teach", async () => {
    const r = await save("andres", meta("andres", "joaquin"));
    expect(r.duplicate).toBe(false);
  });
});

describe("saveCapture · boundaries", () => {
  it("refuses a student outside the teacher's sections, and nothing is stored", async () => {
    const before = db.media.keys().length;
    expect(await code(save("carla", meta("carla", "valentina")))).toBe("student_not_in_section");
    expect(await code(save("lucia", meta("lucia", "thiago")))).toBe("student_not_in_section");
    expect(db.media.keys().length).toBe(before);
  });
  it("refuses recording in another staff member's name", async () => {
    expect(await code(save("lucia", meta("andres", "renata")))).toBe("staff_mismatch");
  });
  it("refuses guardians, students, psychology and the signed-out", async () => {
    const m = meta("lucia", "renata");
    await expect(
      saveCapture(db.actors.guardian("rosa_torres"), m, { audio: webm() }, deps()),
    ).rejects.toThrow(/not_staff/);
    await expect(saveCapture({ kind: "anonymous" }, m, { audio: webm() }, deps())).rejects.toThrow(
      /not_signed_in/,
    );
    expect(await code(save("mariela", { ...meta("mariela", "renata") }))).toBe(
      "student_not_in_section",
    );
  });
  it("refuses another teacher reusing a client id", async () => {
    const m = meta("lucia", "sofia");
    await save("lucia", m);
    expect(await code(save("andres", { ...m, staffId: SEED.staff.andres }))).toBe("staff_mismatch");
  });
  it("refuses after Friday 3:00 p. m. and on a recorded-at far from now", async () => {
    db.clock.set("2027-05-28T15:30:00-05:00");
    expect(await code(save("lucia", meta("lucia", "renata")))).toBe("capture_closed");
    db.clock.set("2027-05-27T10:00:00-05:00");
    expect(
      await code(
        save("lucia", meta("lucia", "renata", { recordedAt: "2027-06-30T10:00:00-05:00" })),
      ),
    ).toBe("recorded_at_invalid");
  });
  it("accepts an offline capture recorded before the close and uploaded after it", async () => {
    db.clock.set("2027-05-28T17:00:00-05:00");
    const r = await save(
      "lucia",
      meta("lucia", "luciana", { recordedAt: "2027-05-28T14:50:00-05:00" }),
    );
    expect(r.duplicate).toBe(false);
    db.clock.set("2027-05-27T10:00:00-05:00");
  });
});

describe("saveCapture · media validation", () => {
  it("refuses audio whose bytes are not a known container or disagree with the type", async () => {
    expect(
      await code(
        saveCapture(
          staff("lucia"),
          meta("lucia", "gael"),
          { audio: new Uint8Array(5000).fill(7) },
          deps(),
        ),
      ),
    ).toBe("audio_type_invalid");
    expect(await code(save("lucia", meta("lucia", "gael", { audioMime: "audio/mp4" })))).toBe(
      "audio_type_mismatch",
    );
  });
  it("refuses more than 30 seconds and sizes implausible for the duration", async () => {
    expect(await code(save("lucia", meta("lucia", "gael", { audioSeconds: 31.2 })))).toBe(
      "audio_too_long",
    );
    expect(
      await code(
        saveCapture(
          staff("lucia"),
          meta("lucia", "gael", { audioSeconds: 2 }),
          { audio: webm(900_000) },
          deps(),
        ),
      ),
    ).toBe("audio_duration_mismatch");
  });
  it("refuses a WAV unless it is the demo dictation stand-in", async () => {
    const wav = new Uint8Array(4000);
    wav.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]);
    expect(
      await code(
        saveCapture(
          staff("lucia"),
          meta("lucia", "gael", { audioMime: "audio/wav" }),
          { audio: wav },
          deps(),
        ),
      ),
    ).toBe("audio_type_invalid");
  });
});

describe("saveCapture · photo rule (E2-05)", () => {
  it("keeps a confirmed photo, re-encoded as WebP with no EXIF or GPS", async () => {
    const r = await save("lucia", meta("lucia", "isabella", { photoConfirmed: true }), {
      photo: await jpegWithGps(),
    });
    expect(r.hasPhoto).toBe(true);
    const path = await db.system((tx) =>
      tx.one<{ photo_path: string; photo_only_this_student: boolean }>(
        "select photo_path, photo_only_this_student from public.captures where id = $1",
        [r.captureId],
      ),
    );
    expect(path.photo_only_this_student).toBe(true);
    const stored = await db.media.get(path.photo_path);
    expect(stored?.contentType).toBe("image/webp");
    const m = await sharp(stored!.bytes).metadata();
    expect(m.format).toBe("webp");
    expect(m.exif).toBeUndefined();
    expect(m.xmp).toBeUndefined();
    expect(Math.max(m.width!, m.height!)).toBeLessThanOrEqual(1600);
  });
  it("saves without the photo when it was not confirmed", async () => {
    const r = await save("lucia", meta("lucia", "adrian", { photoConfirmed: false }), {
      photo: await jpegWithGps(),
    });
    expect(r).toMatchObject({ hasPhoto: false, photoDropped: true });
  });
  it("refuses a photo for a student without image consent, on the server and in the database", async () => {
    expect(
      await code(
        save("lucia", meta("lucia", "camila", { photoConfirmed: true }), {
          photo: await jpegWithGps(),
        }),
      ),
    ).toBe("consent_required: imagen");
    await expectRefused(
      db.as
        .staff("lucia")
        .query(
          "insert into public.captures (student_id, staff_id, week_id, client_capture_id, observed_on, photo_path, photo_only_this_student) values ($1, $2, $3, 'test-photo-0200', '2027-05-26', 'capturas/x.webp', true)",
          [SEED.students.camila, SEED.staff.lucia, week],
        ),
      /consent_required: imagen/,
    );
  });
  it("refuses a file that is not an image", async () => {
    expect(
      await code(
        save("lucia", meta("lucia", "santiago", { photoConfirmed: true }), {
          photo: new TextEncoder().encode("not an image at all, just text"),
        }),
      ),
    ).toBe("image_type_invalid");
  });
});

describe("saveCapture · Early Years (E2-06)", () => {
  const eyStudent = async (): Promise<string> => {
    const row = await db.system((tx) =>
      tx.one<{ key: string }>(
        `select st.id as key from public.windows w join public.students st on st.id = w.student_id
          where w.week_id = $1 and w.status = 'sin_momento' and st.section_id = $2 limit 1`,
        [week, SEED.sections.sala4],
      ),
    );
    return row.key;
  };

  it("stores the child's own words and a photo of the drawing", async () => {
    const studentId = await eyStudent();
    const r = await saveCapture(
      staff("carla"),
      {
        ...meta("carla", "thiago"),
        studentId,
        childAudioSeconds: 6,
        childAudioMime: "audio/webm",
        drawingConfirmed: true,
      },
      { audio: webm(), childAudio: webm(12_000), drawing: await jpegWithGps() },
      deps(),
    );
    const row = await db.system((tx) =>
      tx.one<Record<string, unknown>>(
        "select child_audio_path, child_audio_seconds, drawing_path, drawing_only_child_work from public.captures where id = $1",
        [r.captureId],
      ),
    );
    expect(String(row.child_audio_path)).toMatch(/sus-palabras\.webm$/);
    expect(Number(row.child_audio_seconds)).toBe(6);
    expect(String(row.drawing_path)).toMatch(/dibujo\.webp$/);
    expect(row.drawing_only_child_work).toBe(true);
  });
  it("refuses the child's words and drawing outside Early Years", async () => {
    expect(
      await code(
        save(
          "lucia",
          meta("lucia", "gael", { childAudioSeconds: 5, childAudioMime: "audio/webm" }),
          {
            childAudio: webm(),
          },
        ),
      ),
    ).toBe("capture_early_years_only");
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "insert into public.captures (student_id, staff_id, week_id, client_capture_id, observed_on, drawing_path, drawing_only_child_work) values ($1, $2, $3, 'test-drawing-0200', '2027-05-26', 'capturas/d.webp', true)",
          [SEED.students.gael, SEED.staff.lucia, week],
        ),
      ),
      /capture_early_years_only/,
    );
  });
  it("refuses the child's recorded voice without voice consent (database invariant)", async () => {
    const studentId = await eyStudent();
    await db.system((tx) =>
      tx.query(
        "update public.consents set revoked_at = granted_at + interval '1 day' where student_id = $1 and kind = 'voz'",
        [studentId],
      ),
    );
    await expectRefused(
      db.system((tx) =>
        tx.query(
          "insert into public.captures (student_id, staff_id, week_id, client_capture_id, observed_on, child_audio_path, child_audio_seconds) values ($1, $2, $3, 'test-voice-0200', '2027-05-26', 'capturas/v.webm', 4)",
          [studentId, SEED.staff.carla, week],
        ),
      ),
      /consent_required: voz/,
    );
  });
  it("a capture's identity never changes once written", async () => {
    await expectRefused(
      db.as
        .staff("lucia")
        .query("update public.captures set student_id = $1 where student_id = $2", [
          SEED.students.renata,
          SEED.students.valentina,
        ]),
      /capture_identity_immutable/,
    );
  });
});

describe("saveCapture · demo dictation", () => {
  it("is refused when demo mode is off", async () => {
    expect(
      await code(
        saveCapture(
          staff("lucia"),
          meta("lucia", "lucas", { dictation: "El martes leyó su poema en voz alta." }),
          {},
          deps(),
        ),
      ),
    ).toBe("dictation_disabled");
  });
  it("in demo mode goes through the Transcriber like a recording", async () => {
    const text = "El martes explicó a su grupo cómo midió la sombra del poste.";
    const r = await saveCapture(
      staff("lucia"),
      meta("lucia", "gael", { dictation: text }),
      {},
      { ...deps(), demo: true },
    );
    const row = await db.system((tx) =>
      tx.one<{ audio_path: string; source: string; audio_mime: string }>(
        "select audio_path, source, audio_mime from public.captures where id = $1",
        [r.captureId],
      ),
    );
    expect(row.source).toBe("dictado_demo");
    expect(row.audio_mime).toBe("audio/wav");
    const { createFixtureTranscriber } = await import("@/lib/ports/transcriber");
    const out = await createFixtureTranscriber(db.media).transcribe({
      audioPath: row.audio_path,
      mimeType: row.audio_mime,
      language: "es-PE",
    });
    expect(out.text).toBe(text);
  });
});
