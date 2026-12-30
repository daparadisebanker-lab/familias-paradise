import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ADMISSION_CONSENT,
  familyPhase,
  inviteInput,
  inviteMessage,
  momentInput,
  schoolPath,
  teamStep,
} from "@/lib/admission/model";
import {
  answerInvitation,
  eraseInvitation,
  purgeInvitations,
  readInvitation,
  renewLink,
} from "@/lib/admission/store";
import { invitationToken, tokenId } from "@/lib/admission/token";
import { SEED } from "@/seed";
import { ADMISSION_VISITS, admissionId } from "@/seed/admission";

import { freshDb, type TestDb } from "../helpers/db";

const NOW = new Date("2027-05-27T15:00:00Z");
const token = (key: string, version = 1) => invitationToken(admissionId(key), version);

describe("the model", () => {
  it("draws the school from the child's first grade to the last", () => {
    const path = schoolPath("global_primary", 3, 2028);
    expect(path).toHaveLength(14);
    expect(path.find((s) => s.year === 2028)?.label).toBe("3.º de primaria");
    expect(path.at(-1)).toMatchObject({ label: "5.º de secundaria", year: 2036 });
    expect(path.filter((s) => s.year === null)).toHaveLength(5);
  });

  it("says where a family stands", () => {
    const visitAt = new Date("2027-05-27T14:00:00Z");
    const base = { visitAt, visitedAt: null, approved: false };
    expect(familyPhase(base, NOW)).toBe("antes");
    expect(familyPhase(base, new Date("2027-05-28T15:00:00Z"))).toBe("pasada");
    expect(familyPhase({ ...base, visitedAt: NOW }, NOW)).toBe("despues");
    expect(teamStep({ visitedAt: NOW, consentAt: null, moment: null })).toBe("sin_momento");
    expect(teamStep({ visitedAt: NOW, consentAt: NOW, moment: null })).toBe("por_escribir");
  });

  it("checks what people type and takes extra quotes away", () => {
    expect(inviteInput.safeParse({ grade: "global_primary:9" }).success).toBe(false);
    const m = momentInput.parse({
      id: admissionId("noa"),
      moment: "Miró la hoja durante un buen rato.",
      childWords: "«Se mueve»",
      behind: "Sabe esperar y mirar.",
      question: "«¿Qué viste?»",
      does: "guardar",
    });
    expect(m).toMatchObject({ childWords: "Se mueve", question: "¿Qué viste?" });
  });

  it("does not name the child in the message", () => {
    for (const v of ADMISSION_VISITS)
      expect(inviteMessage(v.family, NOW, "https://x.example")).not.toContain(v.child);
  });
});

describe("the family's link", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());

  it("opens only with its exact signature", async () => {
    const good = token("maia");
    expect(tokenId(good)).toBe(admissionId("maia"));
    expect((await readInvitation(good, NOW))?.childName).toBe("Maia");
    const mixed = good.slice(0, 22) + token("noa").slice(22);
    for (const bad of [mixed, token("maia", 2), good.slice(0, -1), "", "borrada"])
      expect(await readInvitation(bad, NOW)).toBeNull();
  });

  it("does not carry a Momento that nobody approved", async () => {
    expect((await readInvitation(token("simon"), NOW))?.moment).toBeNull();
    expect((await readInvitation(token("maia"), NOW))?.moment?.approvedBy).toBe("Dirección");
  });

  it("keeps a consent only when it was given, with the text's version", async () => {
    await answerInvitation(token("olivia"), { words: "Baila sola.", consent: false }, NOW);
    let i = await readInvitation(token("olivia"), NOW);
    expect(i).toMatchObject({ familyWords: "Baila sola.", consentAt: null });
    expect(i?.confirmedAt).toEqual(NOW);
    await answerInvitation(token("olivia"), { words: null, consent: true }, NOW);
    i = await readInvitation(token("olivia"), NOW);
    expect(i).toMatchObject({ familyWords: "Baila sola.", consentAt: NOW });
    const row = await db.system((tx) =>
      tx.one<{ v: string }>(
        "select consent_version as v from public.admission_invitations where id = $1",
        [admissionId("olivia")],
      ),
    );
    expect(row.v).toBe(ADMISSION_CONSENT.version);
  });

  it("stops the old link when the team changes it", async () => {
    await renewLink({ kind: "staff", id: SEED.staff.karen!, role: "admin" }, admissionId("noa"));
    expect(await readInvitation(token("noa"), NOW)).toBeNull();
    expect(await readInvitation(token("noa", 2), NOW)).not.toBeNull();
  });

  it("lets the family delete everything, and the job delete what expired", async () => {
    await eraseInvitation(token("maia"), NOW);
    expect(await readInvitation(token("maia"), NOW)).toBeNull();
    expect(await purgeInvitations(NOW)).toEqual({ deleted: 0 });
    expect(await purgeInvitations(new Date("2027-12-01T12:00:00Z"))).toEqual({ deleted: 4 });
  });
});
