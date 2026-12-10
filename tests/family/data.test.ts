import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  loadHome,
  loadThread,
  loadWindow,
  loadWindowMediaPath,
  loadWindowNote,
} from "@/lib/family/queries";
import { createConversationRequest, createReply } from "@/lib/family/replies";
import { CURRENT_WEEK } from "@/seed";

import { freshDb, SEED, type TestDb } from "../helpers/db";

/**
 * The family read and write paths (src/lib/family) against the seeded database, through the
 * real withActor. What a guardian sees: own verified children, delivered windows only, own
 * replies only. Another family's id and a missing id give the same answer.
 */
let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const W = SEED.window;
const MISSING = "00000000-0000-4000-8000-000000000000";
const now = () => db.clock.now();
const g = (key: string) => db.actors.guardian(key);

describe("loadWindow", () => {
  it("marks only the child's newest delivered window as the one that opens", async () => {
    const views = [];
    for (let week = 1; week <= 12; week++) {
      const view = await loadWindow(g("rosa_torres"), W("valentina", week), now());
      if (view) views.push({ week, isLatest: view.isLatest });
    }
    expect(views.length).toBeGreaterThan(1);
    expect(views.filter((v) => v.isLatest)).toEqual([{ week: 12, isLatest: true }]);
  });

  it("opens a delivered window of the guardian's own child, signed media, own replies only", async () => {
    const view = await loadWindow(g("rosa_torres"), W("valentina", 12), now());
    expect(view?.student.firstName).toBe("Valentina");
    expect(view?.photo?.src ?? "").toMatch(/^\/ventana\/[0-9a-f-]{36}\/medio\/foto\?exp=\d+&sig=/);
    const jorge = await loadWindow(g("jorge_quispe"), W("valentina", 12), now());
    expect(jorge).not.toBeNull();
    const rosaIds = new Set(view!.myReplies.map((r) => r.id));
    for (const r of jorge!.myReplies) expect(rosaIds.has(r.id)).toBe(false);
  });

  it("another family's window is null, exactly like a missing one", async () => {
    expect(await loadWindow(g("milagros_huaman"), W("valentina", 12), now())).toBeNull();
    expect(await loadWindow(g("milagros_huaman"), MISSING, now())).toBeNull();
    expect(await loadWindowNote(g("milagros_huaman"), W("valentina", 12), now())).toBeNull();
    expect(await loadWindowNote(g("milagros_huaman"), MISSING, now())).toBeNull();
  });

  it("an unverified guardian sees nothing", async () => {
    expect(await loadWindow(g("pedro_ramos"), W("camila", 12), now())).toBeNull();
    expect(await loadHome(g("pedro_ramos"), now())).toMatchObject({ children: [] });
    expect(await loadThread(g("pedro_ramos"), SEED.students.camila!, null, now())).toBeNull();
  });

  it("draft and withdrawn windows are never returned, only a state", async () => {
    expect(await loadWindow(g("rosa_torres"), W("valentina", CURRENT_WEEK), now())).toBeNull();
    expect(
      await loadWindowNote(g("rosa_torres"), W("valentina", CURRENT_WEEK), now()),
    ).toMatchObject({ state: "pendiente" });
    expect(await loadWindow(g("carmen_paredes"), W("bruno", 11), now())).toBeNull();
    expect(await loadWindowNote(g("carmen_paredes"), W("bruno", 11), now())).toMatchObject({
      state: "retirada",
    });
  });

  it("staff and students get nothing from the family loaders", async () => {
    expect(await loadWindow(db.actors.staff("lucia"), W("valentina", 12), now())).toBeNull();
    expect(await loadHome(db.actors.student("mateo"), now())).toBeNull();
  });

  it("markOpened records the first open through app.mark_window_opened", async () => {
    const win = await db.system((tx) =>
      tx.one<{ id: string; guardian_id: string }>(
        `select w.id, gs.guardian_id from public.windows w
           join public.guardian_students gs on gs.student_id = w.student_id
          where w.status = 'entregado' and w.opened_at is null
            and gs.verified_at is not null and gs.revoked_at is null
          limit 1`,
      ),
    );
    await loadWindow({ kind: "guardian", id: win.guardian_id }, win.id, now(), {
      markOpened: true,
    });
    const row = await db.system((tx) =>
      tx.one<{ status: string; opened_at: string | null }>(
        "select status, opened_at from public.windows where id = $1",
        [win.id],
      ),
    );
    expect(row.status).toBe("abierto");
    expect(row.opened_at).not.toBeNull();
  });
});

describe("loadHome and loadThread", () => {
  it("home lists the guardian's three children, each with this week's state", async () => {
    const home = await loadHome(g("rosa_torres"), now());
    expect(home?.children.map((c) => c.student.firstName).sort()).toEqual([
      "Mateo",
      "Thiago",
      "Valentina",
    ]);
    for (const c of home!.children) expect(c.thisWeek.kind).toBe("en_camino");
  });

  it("the thread lists delivered windows newest first, filters, and shows only an approved pattern", async () => {
    const thread = await loadThread(g("rosa_torres"), SEED.students.valentina!, null, now());
    const numbers = thread!.items.map((i) => i.week.number);
    expect(numbers).toEqual([...numbers].sort((a, b) => b - a));
    expect(numbers).not.toContain(CURRENT_WEEK);
    expect(thread!.pattern?.statement).toMatch(/le explica algo a alguien/);
    const oficio = await loadThread(g("rosa_torres"), SEED.students.valentina!, "oficio", now());
    expect(oficio!.items.every((i) => i.pdp === "oficio")).toBe(true);
    expect(oficio!.total).toBe(thread!.total);
    const mateo = await loadThread(g("rosa_torres"), SEED.students.mateo!, null, now());
    expect(mateo!.pattern).toBeNull();
  });

  it("another family's thread is null, like a missing student", async () => {
    expect(
      await loadThread(g("milagros_huaman"), SEED.students.valentina!, null, now()),
    ).toBeNull();
    expect(await loadThread(g("milagros_huaman"), MISSING, null, now())).toBeNull();
  });
});

describe("replies and media paths", () => {
  const webm = () => {
    const bytes = new Uint8Array(4_000);
    bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
    return { bytes, type: "audio/webm;codecs=opus" };
  };

  it("a voice reply is stored, transcribed, and its audio is served only to its author", async () => {
    const res = await createReply(
      g("rosa_torres"),
      W("valentina", 11),
      { kind: "voz", seconds: 12, mapa: false },
      webm(),
    );
    expect(res).toMatchObject({ ok: true });
    const id = (res as { id: string }).id;
    const kind = `respuesta-${id}` as const;
    expect(await loadWindowMediaPath(g("rosa_torres"), W("valentina", 11), kind)).toMatch(
      /^respuestas\//,
    );
    expect(await loadWindowMediaPath(g("jorge_quispe"), W("valentina", 11), kind)).toBeNull();
    expect(await loadWindowMediaPath(g("milagros_huaman"), W("valentina", 11), kind)).toBeNull();
    expect(await loadWindowMediaPath(g("milagros_huaman"), W("valentina", 11), "foto")).toBeNull();
  });

  it("refuses bad audio, another family's window and drafts with the same 'no_encontrada'", async () => {
    const fake = { bytes: new Uint8Array(4_000), type: "audio/webm" };
    expect(
      await createReply(
        g("rosa_torres"),
        W("valentina", 11),
        { kind: "voz", seconds: 5, mapa: false },
        fake,
      ),
    ).toEqual({ ok: false, error: "audio_invalido" });
    const text = { kind: "texto", text: "Gracias por contarnos.", mapa: false } as const;
    expect(await createReply(g("milagros_huaman"), W("valentina", 11), text, null)).toEqual({
      ok: false,
      error: "no_encontrada",
    });
    expect(await createReply(g("milagros_huaman"), MISSING, text, null)).toEqual({
      ok: false,
      error: "no_encontrada",
    });
    expect(await createReply(g("rosa_torres"), W("valentina", CURRENT_WEEK), text, null)).toEqual({
      ok: false,
      error: "no_encontrada",
    });
    expect(await createReply(g("pedro_ramos"), W("camila", 12), text, null)).toEqual({
      ok: false,
      error: "no_encontrada",
    });
  });

  it("without voice consent only text is accepted, and the audio is never stored", async () => {
    await db.system((tx) =>
      tx.query(
        "update public.consents set revoked_at = greatest(now(), granted_at) where guardian_id = $1 and kind = 'voz' and revoked_at is null",
        [SEED.guardians.jorge_quispe],
      ),
    );
    const before = db.media.keys().length;
    expect(
      await createReply(
        g("jorge_quispe"),
        W("mateo", 12),
        { kind: "voz", seconds: 5, mapa: false },
        webm(),
      ),
    ).toEqual({ ok: false, error: "consentimiento_voz" });
    expect(db.media.keys().length).toBe(before);
    expect(
      await createReply(
        g("jorge_quispe"),
        W("mateo", 12),
        { kind: "texto", text: "La conversamos en la cena.", mapa: true },
        null,
      ),
    ).toMatchObject({ ok: true });
  });

  it("a conversation request is recorded once for the tutor inbox", async () => {
    expect(
      await createConversationRequest(g("rosa_torres"), W("valentina", 9), "conversacion"),
    ).toBe(true);
    expect(
      await createConversationRequest(g("rosa_torres"), W("valentina", 9), "conversacion"),
    ).toBe(true);
    expect(
      await createConversationRequest(g("milagros_huaman"), W("valentina", 9), "conversacion"),
    ).toBe(false);
    const rows = await db.as
      .staff("lucia")
      .query("select id from public.conversation_requests where window_id = $1", [
        W("valentina", 9),
      ]);
    expect(rows.length).toBe(1);
  });
});
