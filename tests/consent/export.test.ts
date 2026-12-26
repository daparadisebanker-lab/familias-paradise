import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { exportMyData, renderExportText } from "@/lib/consent/export";
import type { GuardianActor } from "@/lib/consent/service";
import { FAMILIES, SECTIONS } from "@/seed/data";

import { freshDb, SEED, type TestDb } from "../helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

const guardian = (key: string) => db.actors.guardian(key) as GuardianActor;

/** Every student name that is not one of the given keys, to look for leaks. */
function otherStudentNames(own: string[]): string[] {
  return SECTIONS.flatMap((s) => s.students)
    .filter((st) => !own.includes(st.key))
    .map((st) => `${st.first} ${st.last}`);
}

describe("download my data (E1-08)", () => {
  it("holds the guardian's own data and their children's delivered windows", async () => {
    const data = await exportMyData(guardian("rosa_torres"), db.clock.now());
    expect(data.guardian.fullName).toBe("Rosa Torres Mamani");
    expect(data.children.map((c) => c.firstName).sort()).toEqual(["Mateo", "Thiago", "Valentina"]);
    const valentina = data.children.find((c) => c.firstName === "Valentina")!;
    expect(valentina.windows.length).toBeGreaterThan(0);
    expect(valentina.windows.every((w) => w.deliveredAt !== null)).toBe(true);
    expect(data.consents.length).toBeGreaterThan(0);
    const text = renderExportText(data);
    expect(text).toContain("VALENTINA QUISPE TORRES");
    expect(text).not.toMatch(/!/);
  });

  it("holds what the children ordered and must not eat (Honest)", async () => {
    const data = await exportMyData(guardian("rosa_torres"), db.clock.now());
    const valentina = data.children.find((c) => c.firstName === "Valentina")!;
    expect(valentina.honest.restrictions.map((r) => r.allergens)).toEqual([["Sésamo"]]);
    const { n } = await db.as
      .guardian("rosa_torres")
      .one<{ n: number }>("select count(*)::int as n from public.honest_orders");
    expect(data.children.reduce((sum, c) => sum + c.honest.orders.length, 0)).toBe(n);
    expect(renderExportText(data)).toContain("Alergias y restricciones declaradas");
  });

  it("never contains another family's data: names, contacts, windows or replies", async () => {
    const data = await exportMyData(guardian("rosa_torres"), db.clock.now());
    const json = JSON.stringify(data);
    for (const name of otherStudentNames(["valentina", "mateo", "thiago"]))
      expect(json).not.toContain(name);
    for (const f of FAMILIES.filter((g) => !["rosa_torres", "jorge_quispe"].includes(g.key))) {
      expect(json).not.toContain(f.fullName);
      if (f.phone) expect(json).not.toContain(f.phone);
      if (f.email) expect(json).not.toContain(f.email);
    }
    // The co-guardian's contacts and replies are theirs, not hers.
    const jorge = FAMILIES.find((g) => g.key === "jorge_quispe")!;
    expect(json).not.toContain(jorge.phone!);
    const jorgeReplies = await db.system((tx) =>
      tx.query<{ text: string | null }>(
        "select text from public.replies where guardian_id = $1 and text is not null",
        [SEED.guardians.jorge_quispe],
      ),
    );
    for (const r of jorgeReplies) expect(json).not.toContain(r.text!);
  });

  it("two households: each guardian gets the child, but not the other household's details", async () => {
    const carmen = JSON.stringify(await exportMyData(guardian("carmen_paredes"), db.clock.now()));
    const luis = JSON.stringify(await exportMyData(guardian("luis_mendoza"), db.clock.now()));
    expect(carmen).toContain("Bruno");
    expect(luis).toContain("Bruno");
    expect(carmen).not.toContain("Luis Mendoza");
    expect(carmen).not.toContain("luis.mendoza@");
    expect(luis).not.toContain("Carmen Paredes");
    expect(luis).not.toContain("+51900000301");
  });

  it("an unverified guardian's export holds only their own record and the pending link", async () => {
    const data = await exportMyData(guardian("pedro_ramos"), db.clock.now());
    expect(data.children).toEqual([]);
    expect(data.pendingLinks).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain("Camila");
  });

  it("a revoked link drops the child from the export at once", async () => {
    await db.system((tx) =>
      tx.query(
        "update public.guardian_students set revoked_at = now() where guardian_id = $1 and student_id = $2",
        [SEED.guardians.jorge_quispe, SEED.students.thiago],
      ),
    );
    const data = await exportMyData(guardian("jorge_quispe"), db.clock.now());
    expect(data.children.map((c) => c.firstName).sort()).toEqual(["Mateo", "Valentina"]);
  });

  it("each download is recorded as an attended request", async () => {
    const rows = await db.as
      .guardian("rosa_torres")
      .query<{ kind: string; status: string }>("select kind, status from public.data_requests");
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.every((r) => r.kind === "exportacion" && r.status === "atendida")).toBe(true);
  });
});
