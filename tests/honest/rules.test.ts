import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { honestErrorCode, honestErrorCopy } from "@/lib/honest/errors";
import {
  ALLERGENS,
  formatQuantity,
  formatSoles,
  missingChoice,
  ORDER_TRANSITIONS,
  parseSoles,
} from "@/lib/honest/rules";

import { freshDb, type TestDb } from "../helpers/db";

describe("Honest rules", () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb();
  });
  afterAll(() => db.close());

  it("the database and the interface know the same steps and allergens", async () => {
    for (const [from, to] of Object.entries(ORDER_TRANSITIONS)) {
      const row = await db.system((tx) =>
        tx.one<{ next: string[] }>("select app.honest_next_statuses($1) as next", [from]),
      );
      expect(row.next, from).toEqual([...to]);
    }
    const row = await db.system((tx) =>
      tx.one<{ a: string[] }>("select app.honest_known_allergens() as a"),
    );
    expect(row.a).toEqual([...ALLERGENS]);
  });

  it("says what a choice is missing", () => {
    expect(missingChoice("almuerzo", ["base"])).toBe("Elija una proteína.");
    expect(missingChoice("almuerzo", ["base", "proteina"])).toBe("Elija al menos una verdura.");
    expect(missingChoice("almuerzo", ["base", "proteina", "verdura", "salsa"])).toBeNull();
    const side = "acompanamiento" as const;
    const lunch = ["base", "proteina", "verdura", side, side] as const;
    expect(missingChoice("almuerzo", lunch)).toBeNull();
    expect(missingChoice("almuerzo", [...lunch, side])).toBe("Elija hasta dos acompañamientos.");
    expect(missingChoice("refrigerio", ["refrigerio"])).toBeNull();
  });

  it("money and quantities", () => {
    expect(formatSoles(1405)).toBe("S/\u00a014.05");
    expect([parseSoles("14"), parseSoles("14,5"), parseSoles("14.05"), parseSoles("-1")]).toEqual([
      1400,
      1450,
      1405,
      null,
    ]);
    expect(formatQuantity(1250, "g")).toBe("1.25\u00a0kg");
    expect(formatQuantity(1, "unidad")).toBe("1\u00a0unidad");
  });

  it("reads the code of a refusal and never shows a raw message", () => {
    expect(honestErrorCode(new Error("honest_choice_invalid: base"))).toBe("honest_choice_invalid");
    expect(honestErrorCode(new Error("honest_menu_full"))).toBe("honest_menu_full");
    expect(honestErrorCopy("connection terminated")).toBe(
      "No pudimos guardarlo. Intente de nuevo.",
    );
    expect(honestErrorCopy(undefined)).toBeNull();
  });
});
