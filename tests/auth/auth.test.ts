import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { exchangeAccessLink, issueAccessLink } from "@/lib/auth/links";
import {
  issueSignInCode,
  identifierSchema,
  maskDestination,
  verifySignInCode,
} from "@/lib/auth/codes";
import { AuthError, AUTH_ERROR_COPY } from "@/lib/auth/errors";
import {
  createSession,
  resolveSession,
  revokeAllSessions,
  revokeSession,
} from "@/lib/auth/sessions";
import { signSessionToken, verifySessionToken } from "@/lib/auth/tokens";
import { createFixtureMessenger } from "@/lib/ports/messenger";

import { freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const messenger = createFixtureMessenger();
const deps = () => ({ clock: db.clock, messenger });

/** The code the fixture messenger "sent" for a challenge. */
async function sentCode(challengeId: string): Promise<string | null> {
  const row = await db.system((tx) =>
    tx.maybeOne<{ code: string }>(
      "select payload ->> 'code' as code from public.outbox where idempotency_key = $1",
      [`auth-code:${challengeId}`],
    ),
  );
  return row?.code ?? null;
}

async function expectAuthError(p: Promise<unknown>, code: string) {
  await expect(p).rejects.toSatisfy((e) => e instanceof AuthError && e.code === code);
}

describe("identifiers", () => {
  it("normalises Peruvian mobiles and e-mail", () => {
    expect(identifierSchema.parse("900 000 101")).toEqual({
      channel: "whatsapp",
      value: "+51900000101",
    });
    expect(identifierSchema.parse("+51 900-000-101")).toEqual({
      channel: "whatsapp",
      value: "+51900000101",
    });
    expect(identifierSchema.parse("  Rosa.Torres@Familias.Example.com ")).toEqual({
      channel: "email",
      value: "rosa.torres@familias.example.com",
    });
    expect(identifierSchema.safeParse("12345").success).toBe(false);
    expect(identifierSchema.safeParse("no-es-correo@").success).toBe(false);
  });
  it("masks the destination for the confirmation copy", () => {
    expect(maskDestination({ channel: "whatsapp", value: "+51900000101" })).toBe("+51 9•• ••• •01");
    expect(maskDestination({ channel: "email", value: "rosa.torres@familias.example.com" })).toBe(
      "r•••@familias.example.com",
    );
  });
  it("every error has Spanish copy without exclamation marks", () => {
    for (const copy of Object.values(AUTH_ERROR_COPY)) {
      expect(copy).not.toMatch(/[!¡]/);
      expect(copy.length).toBeGreaterThan(10);
    }
  });
});

describe("sign-in codes", () => {
  beforeEach(() => db.clock.set("2027-05-27T10:00:00-05:00"));

  it("issues a code by WhatsApp and signs the guardian in once", async () => {
    const { challengeId, destinationHint } = await issueSignInCode("900000101", deps());
    expect(destinationHint).toBe("+51 9•• ••• •01");
    const code = await sentCode(challengeId);
    expect(code).toMatch(/^\d{6}$/);
    const subject = await verifySignInCode({ challengeId, code: code! }, deps());
    expect(subject).toEqual({ kind: "guardian", id: SEED.guardians.rosa_torres });
    await expectAuthError(verifySignInCode({ challengeId, code: code! }, deps()), "code_used");
  });
  it("stores only a digest of the code", async () => {
    const { challengeId } = await issueSignInCode("jorge.quispe@familias.example.com", deps());
    const code = await sentCode(challengeId);
    const row = await db.system((tx) =>
      tx.one<{ code_hash: string }>("select code_hash from public.auth_codes where id = $1", [
        challengeId,
      ]),
    );
    expect(row.code_hash).not.toContain(code!);
    expect(row.code_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it("signs staff and students in by e-mail", async () => {
    const staff = await issueSignInCode("lucia.medina@docentes.example.com", deps());
    expect(
      await verifySignInCode(
        { challengeId: staff.challengeId, code: (await sentCode(staff.challengeId))! },
        deps(),
      ),
    ).toEqual({ kind: "staff", id: SEED.staff.lucia });
    const student = await issueSignInCode("mateo.quispe@estudiantes.example.com", deps());
    expect(
      await verifySignInCode(
        { challengeId: student.challengeId, code: (await sentCode(student.challengeId))! },
        deps(),
      ),
    ).toEqual({ kind: "student", id: SEED.students.mateo });
  });
  it("an expired code is refused", async () => {
    const { challengeId } = await issueSignInCode("carmen.paredes@familias.example.com", deps());
    const code = await sentCode(challengeId);
    db.clock.advance(11 * 60_000);
    await expectAuthError(verifySignInCode({ challengeId, code: code! }, deps()), "code_expired");
  });
  it("five wrong codes lock the challenge, even for the right code afterwards", async () => {
    const { challengeId } = await issueSignInCode("milagros.huaman@familias.example.com", deps());
    const code = (await sentCode(challengeId))!;
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++)
      await expectAuthError(verifySignInCode({ challengeId, code: wrong }, deps()), "code_invalid");
    await expectAuthError(verifySignInCode({ challengeId, code: wrong }, deps()), "code_locked");
    await expectAuthError(verifySignInCode({ challengeId, code }, deps()), "code_locked");
  });
  it("an unknown destination looks exactly like a known one, and nothing is sent", async () => {
    const r = await issueSignInCode("nadie@familias.example.com", deps());
    expect(r.challengeId).toMatch(/^[0-9a-f-]{36}$/);
    expect(await sentCode(r.challengeId)).toBeNull();
    await expectAuthError(
      verifySignInCode({ challengeId: r.challengeId, code: "123456" }, deps()),
      "code_invalid",
    );
  });
  it("rate-limits by destination, known or unknown, and recovers after the window", async () => {
    for (const who of ["luis.mendoza@familias.example.com", "otra.persona@familias.example.com"]) {
      for (let i = 0; i < 3; i++) await issueSignInCode(who, deps());
      await expectAuthError(issueSignInCode(who, deps()), "rate_limited");
    }
    db.clock.advance(16 * 60_000);
    await expect(
      issueSignInCode("luis.mendoza@familias.example.com", deps()),
    ).resolves.toBeTruthy();
  });
  it("malformed input is refused before touching the database", async () => {
    await expectAuthError(
      verifySignInCode({ challengeId: "x", code: "123456" }, deps()),
      "code_invalid",
    );
    await expectAuthError(
      verifySignInCode({ challengeId: crypto.randomUUID(), code: "12ab56" }, deps()),
      "code_invalid",
    );
  });
});

describe("access links", () => {
  beforeEach(() => db.clock.set("2027-05-28T16:00:00-05:00"));

  it("exchanges once for the guardian it was issued to and lands on their window", async () => {
    const link = await issueAccessLink(
      { guardianId: SEED.guardians.rosa_torres!, windowId: SEED.window("valentina", 12) },
      { clock: db.clock },
    );
    expect(link.path).toBe(`/e/${link.token}`);
    expect(await exchangeAccessLink(link.token, { clock: db.clock })).toEqual({
      guardianId: SEED.guardians.rosa_torres,
      windowId: SEED.window("valentina", 12),
    });
    await expectAuthError(exchangeAccessLink(link.token, { clock: db.clock }), "link_used");
  });
  it("stores only a digest of the token", async () => {
    const link = await issueAccessLink(
      { guardianId: SEED.guardians.jorge_quispe! },
      { clock: db.clock },
    );
    const rows = await db.system((tx) =>
      tx.query<{ token_hash: string }>("select token_hash from public.access_links"),
    );
    expect(rows.some((r) => r.token_hash === link.token)).toBe(false);
  });
  it("expires", async () => {
    const link = await issueAccessLink(
      { guardianId: SEED.guardians.rosa_torres! },
      { clock: db.clock },
    );
    db.clock.advance(7 * 86_400_000 + 1);
    await expectAuthError(exchangeAccessLink(link.token, { clock: db.clock }), "link_expired");
  });
  it("an unverified guardian cannot get in", async () => {
    const link = await issueAccessLink(
      { guardianId: SEED.guardians.pedro_ramos! },
      { clock: db.clock },
    );
    await expectAuthError(exchangeAccessLink(link.token, { clock: db.clock }), "not_verified");
  });
  it("a link pointing at another family's window lands on the guardian's home instead", async () => {
    const link = await issueAccessLink(
      { guardianId: SEED.guardians.milagros_huaman!, windowId: SEED.window("valentina", 12) },
      { clock: db.clock },
    );
    expect((await exchangeAccessLink(link.token, { clock: db.clock })).windowId).toBeNull();
  });
  it("garbage and unknown tokens are invalid", async () => {
    await expectAuthError(
      exchangeAccessLink("../../etc/passwd", { clock: db.clock }),
      "link_invalid",
    );
    await expectAuthError(exchangeAccessLink("A".repeat(43), { clock: db.clock }), "link_invalid");
  });
});

describe("sessions", () => {
  beforeEach(() => db.clock.set("2027-05-27T10:00:00-05:00"));

  it("creates, resolves and revokes a guardian session", async () => {
    const s = await createSession(
      { kind: "guardian", id: SEED.guardians.rosa_torres! },
      "code",
      db.clock,
    );
    const actor = await resolveSession(s.token, db.clock);
    expect(actor).toMatchObject({ kind: "guardian", id: SEED.guardians.rosa_torres });
    await revokeSession((actor as { sessionId: string }).sessionId, db.clock);
    expect(await resolveSession(s.token, db.clock)).toBeNull();
  });
  it("expires with the policy", async () => {
    const s = await createSession({ kind: "staff", id: SEED.staff.lucia! }, "code", db.clock);
    expect(await resolveSession(s.token, db.clock)).toMatchObject({ kind: "staff", role: "tutor" });
    db.clock.advance(15 * 86_400_000);
    expect(await resolveSession(s.token, db.clock)).toBeNull();
  });
  it("a role change ends the staff session", async () => {
    const s = await createSession({ kind: "staff", id: SEED.staff.andres! }, "code", db.clock);
    await db.system((tx) =>
      tx.query("update public.staff set role = 'tutor' where id = $1", [SEED.staff.andres]),
    );
    expect(await resolveSession(s.token, db.clock)).toBeNull();
    await db.system((tx) =>
      tx.query("update public.staff set role = 'teacher' where id = $1", [SEED.staff.andres]),
    );
  });
  it("refuses an unverified guardian", async () => {
    await expectAuthError(
      createSession({ kind: "guardian", id: SEED.guardians.pedro_ramos! }, "demo", db.clock),
      "not_verified",
    );
  });
  it("sign out everywhere", async () => {
    const a = await createSession(
      { kind: "guardian", id: SEED.guardians.jorge_quispe! },
      "code",
      db.clock,
    );
    const b = await createSession(
      { kind: "guardian", id: SEED.guardians.jorge_quispe! },
      "link",
      db.clock,
    );
    expect(
      await revokeAllSessions({ kind: "guardian", id: SEED.guardians.jorge_quispe! }, db.clock),
    ).toBeGreaterThanOrEqual(2);
    expect(await resolveSession(a.token, db.clock)).toBeNull();
    expect(await resolveSession(b.token, db.clock)).toBeNull();
  });
  it("a tampered or foreign token resolves to nobody", async () => {
    const s = await createSession(
      { kind: "guardian", id: SEED.guardians.rosa_torres! },
      "code",
      db.clock,
    );
    const [h, p, sig] = s.token.split(".");
    const claims = JSON.parse(Buffer.from(p!, "base64url").toString());
    const forged = `${h}.${Buffer.from(JSON.stringify({ ...claims, kind: "staff", role: "admin" })).toString("base64url")}.${sig}`;
    expect(await resolveSession(forged, db.clock)).toBeNull();
    expect(await resolveSession("not-a-token", db.clock)).toBeNull();
    expect(await resolveSession(undefined, db.clock)).toBeNull();
  });
  it("a validly signed token for a session that does not exist resolves to nobody", async () => {
    const token = await signSessionToken(
      { sid: crypto.randomUUID(), sub: SEED.staff.karen!, kind: "staff", role: "admin" },
      new Date(db.clock.now().getTime() + 86_400_000),
    );
    expect(await verifySessionToken(token, db.clock.now())).toBeTruthy();
    expect(await resolveSession(token, db.clock)).toBeNull();
  });
});
