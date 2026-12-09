import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  getAccountSummary,
  savePreferences,
  requestDeletion,
  AccountError,
} from "@/lib/consent/account";
import {
  getConsentOverview,
  hasCompletedConsent,
  recordConsentAnswers,
  revokeConsent,
  type GuardianActor,
} from "@/lib/consent/service";
import { cellState, pendingCells } from "@/lib/consent/state";
import { publishTextVersion } from "@/lib/admin/texts";

import { expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const guardian = (key: string) => db.actors.guardian(key) as GuardianActor;
const admin = () =>
  db.actors.staff("karen") as Extract<ReturnType<TestDb["actors"]["staff"]>, { kind: "staff" }>;
const now = () => db.clock.now();

describe("consent state (pure)", () => {
  const t = (iso: string) => new Date(iso);
  it("an active grant on the text in force is granted; on an older text it must be renewed", () => {
    const grants = [
      {
        student_id: "s",
        kind: "imagen" as const,
        version: "1.0",
        granted_at: t("2027-02-01"),
        revoked_at: null,
      },
    ];
    expect(
      cellState({ studentId: "s", kind: "imagen", currentVersion: "1.0", grants, decisions: [] })
        .state,
    ).toBe("otorgado");
    expect(
      cellState({ studentId: "s", kind: "imagen", currentVersion: "1.1", grants, decisions: [] })
        .state,
    ).toBe("por_renovar");
  });
  it("a decline stands for its text, and is asked again when the text changes", () => {
    const decisions = [
      {
        student_id: "s",
        kind: "voz" as const,
        version: "1.0",
        decision: "denegado" as const,
        decided_at: t("2027-02-01"),
      },
    ];
    expect(
      cellState({ studentId: "s", kind: "voz", currentVersion: "1.0", grants: [], decisions })
        .state,
    ).toBe("denegado");
    expect(
      cellState({ studentId: "s", kind: "voz", currentVersion: "2.0", grants: [], decisions })
        .state,
    ).toBe("sin_respuesta");
  });
  it("the data consent is required; others only need an answer", () => {
    const cells = [
      {
        studentId: "s",
        kind: "datos" as const,
        currentVersion: "1.0",
        state: "retirado" as const,
        grantedVersion: null,
        since: null,
      },
      {
        studentId: "s",
        kind: "voz" as const,
        currentVersion: "1.0",
        state: "denegado" as const,
        grantedVersion: null,
        since: null,
      },
    ];
    expect(pendingCells(cells).map((c) => c.kind)).toEqual(["datos"]);
  });
});

describe("consent capture and history (E1-07)", () => {
  it("seed families have answered everything; WhatsApp is not asked without a phone", async () => {
    expect(await hasCompletedConsent(guardian("rosa_torres"), now())).toBe(true);
    const luis = await getConsentOverview(guardian("luis_mendoza"), now());
    expect(luis.cells.some((c) => c.kind === "whatsapp")).toBe(false);
  });

  it("an unverified guardian has no children and cannot pass the gate", async () => {
    expect(await hasCompletedConsent(guardian("pedro_ramos"), now())).toBe(false);
  });

  it("revoking image consent hides existing photos from the family at once, not from staff", async () => {
    const win = await db.system((tx) =>
      tx.one<{ id: string }>(
        `select w.id from public.windows w where w.student_id = $1 and w.photo_path is not null
            and w.status in ('entregado', 'abierto', 'respondido') limit 1`,
        [SEED.students.valentina],
      ),
    );
    const allowed = (who: ReturnType<TestDb["as"]["guardian"]>) =>
      who.one<{ ok: boolean }>("select app.window_media_allowed($1, 'foto') as ok", [win.id]);
    expect((await allowed(db.as.guardian("rosa_torres"))).ok).toBe(true);
    await revokeConsent(guardian("jorge_quispe"), SEED.students.valentina!, "imagen", now());
    expect((await allowed(db.as.guardian("rosa_torres"))).ok).toBe(false);
    expect((await allowed(db.as.guardian("jorge_quispe"))).ok).toBe(false);
    expect(
      (
        await db.as
          .staff("lucia")
          .one<{ ok: boolean }>("select app.window_media_allowed($1, 'foto') as ok", [win.id])
      ).ok,
    ).toBe(true);
    // Another family never gets a yes, whatever the consents.
    expect((await allowed(db.as.guardian("milagros_huaman"))).ok).toBe(false);
    // New photos are refused by the capture invariant.
    await expectRefused(
      db.as.staff("lucia").query(
        `insert into public.captures (student_id, staff_id, week_id, client_capture_id, photo_path, photo_only_this_student, observed_on)
         values ($1, $2, $3, 'test-capture-0001', 'captures/x/photo.webp', true, '2027-05-26')`,
        [SEED.students.valentina, SEED.staff.lucia, SEED.week(13)],
      ),
      /consent_required: imagen/,
    );
    // Granting again restores it; the history keeps every step.
    db.clock.advance(60_000);
    await recordConsentAnswers(
      guardian("jorge_quispe"),
      [{ studentId: SEED.students.valentina!, kind: "imagen", grant: true }],
      now(),
    );
    expect((await allowed(db.as.guardian("rosa_torres"))).ok).toBe(true);
    const history = await getConsentOverview(guardian("jorge_quispe"), now());
    const steps = history.history.filter(
      (h) => h.student_id === SEED.students.valentina && h.kind === "imagen",
    );
    expect(steps.map((s) => s.decision).slice(0, 2)).toEqual(["otorgado", "retirado"]);
  });

  it("withdrawing the data consent closes the gate and blocks new deliveries", async () => {
    const carmen = guardian("carmen_paredes");
    await revokeConsent(carmen, SEED.students.bruno!, "datos", now());
    const overview = await getConsentOverview(carmen, now());
    expect(overview.pending.map((p) => p.kind)).toEqual(["datos"]);
    expect(await hasCompletedConsent(carmen, now())).toBe(false);
    const w = await db
      .system((tx) =>
        tx.one<{ id: string }>(
          "select id from public.windows where student_id = $1 and status = 'entregado' limit 1",
          [SEED.students.bruno],
        ),
      )
      .catch(() => null);
    if (w) {
      await expectRefused(
        db.system((tx) =>
          tx.query(
            "insert into public.deliveries (window_id, guardian_id, channel) values ($1, $2, 'email')",
            [w.id, SEED.guardians.carmen_paredes],
          ),
        ),
        /consent_required: datos|delivery_not_scheduled/,
      );
    }
    await recordConsentAnswers(
      carmen,
      [{ studentId: SEED.students.bruno!, kind: "datos", grant: true }],
      now(),
    );
    expect(await hasCompletedConsent(carmen, now())).toBe(true);
  });

  it("a new text version asks again; granting renews on the new version", async () => {
    await publishTextVersion(admin(), {
      kind: "voz",
      version: "1.1",
      title: "Borrador de prueba · voz, segunda versión",
      body: "Texto provisional de prueba, pendiente de revisión legal. No es el texto real.",
      effectiveFrom: "2027-05-01",
    });
    const rosa = guardian("rosa_torres");
    const before = await getConsentOverview(rosa, now());
    expect(before.pending.filter((p) => p.kind === "voz")).toHaveLength(3);
    expect(before.texts.voz?.legalStatus).toBe("pendiente_revision_legal");
    // The old grant stays in effect until she answers.
    expect(before.cells.find((c) => c.kind === "voz")?.state).toBe("por_renovar");
    await recordConsentAnswers(
      rosa,
      before.children.map((c) => ({
        studentId: c.id,
        kind: "voz" as const,
        grant: c.firstName !== "Mateo",
      })),
      now(),
    );
    const after = await getConsentOverview(rosa, now());
    expect(after.pending).toEqual([]);
    const mateo = after.cells.find((c) => c.kind === "voz" && c.studentId === SEED.students.mateo);
    expect(mateo?.state).toBe("denegado");
    const valentina = after.cells.find(
      (c) => c.kind === "voz" && c.studentId === SEED.students.valentina,
    );
    expect(valentina).toMatchObject({ state: "otorgado", grantedVersion: "1.1" });
  });

  it("a text dated in the future is not yet in force", async () => {
    await publishTextVersion(admin(), {
      kind: "whatsapp",
      version: "2.0",
      title: "Borrador de prueba · WhatsApp",
      body: "Texto provisional de prueba, pendiente de revisión legal. No es el texto real.",
      effectiveFrom: "2028-01-01",
    });
    const o = await getConsentOverview(guardian("rosa_torres"), now());
    expect(o.texts.whatsapp?.version).toBe("1.0");
  });

  it("a guardian cannot answer for a child that is not theirs", async () => {
    await expect(
      recordConsentAnswers(
        guardian("rosa_torres"),
        [{ studentId: SEED.students.camila!, kind: "imagen", grant: true }],
        now(),
      ),
    ).rejects.toThrow(/child_not_found/);
  });
});

describe("account (E1-08, E5-07)", () => {
  it("shows children, teachers and the household, never another household's names", async () => {
    const carmen = await getAccountSummary(guardian("carmen_paredes"));
    expect(carmen.children.map((c) => c.firstName)).toEqual(["Bruno"]);
    expect(carmen.children[0]?.otherHouseholds).toBe(1);
    expect(JSON.stringify(carmen)).not.toContain("Luis Mendoza");
    const rosa = await getAccountSummary(guardian("rosa_torres"));
    expect(rosa.children).toHaveLength(3);
    expect(rosa.children[0]?.tutor).toBeTruthy();
    expect(
      rosa.children.find((c) => c.firstName === "Valentina")?.household.map((h) => h.name),
    ).toContain("Jorge Quispe Ramos");
  });

  it("saves channel and quiet hours; WhatsApp needs a phone and the consent", async () => {
    const before = await getAccountSummary(guardian("rosa_torres"));
    expect(before.preferences).toMatchObject({
      quietStart: "21:00",
      quietEnd: "07:00",
      quietIsDefault: true,
      saved: false,
    });
    await savePreferences(guardian("rosa_torres"), {
      channel: "whatsapp",
      quietStart: "21:00",
      quietEnd: "06:00",
    });
    const s = await getAccountSummary(guardian("rosa_torres"));
    expect(s.preferences).toMatchObject({
      channel: "whatsapp",
      quietStart: "21:00",
      quietEnd: "06:00",
      quietIsDefault: false,
      saved: true,
    });
    await expect(
      savePreferences(guardian("luis_mendoza"), {
        channel: "whatsapp",
        quietStart: "21:00",
        quietEnd: "07:00",
      }),
    ).rejects.toBeInstanceOf(AccountError);
    await expect(
      savePreferences(guardian("rosa_torres"), {
        channel: "email",
        quietStart: "21:00",
        quietEnd: "21:00",
      }),
    ).rejects.toThrow();
  });

  it("a deletion request is a record for the office, one open at a time", async () => {
    await requestDeletion(guardian("jorge_quispe"), { studentId: null, note: "Prueba" }, now());
    await expect(
      requestDeletion(guardian("jorge_quispe"), { studentId: null }, now()),
    ).rejects.toThrow(/deletion_already_open/);
    const s = await getAccountSummary(guardian("jorge_quispe"));
    expect(s.requests[0]).toMatchObject({ kind: "eliminacion", status: "pendiente" });
    // Nothing was deleted.
    expect((await getAccountSummary(guardian("jorge_quispe"))).children).toHaveLength(3);
  });
});
