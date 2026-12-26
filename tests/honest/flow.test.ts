import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  cancelOrder,
  declareRestriction,
  loadLunchChildren,
  loadLunchDay,
  loadLunchHome,
  placeOrders,
  settleDemoPayment,
  startPayment,
} from "@/lib/honest/family";
import {
  advanceOrders,
  confirmPayment,
  countDishes,
  createMenu,
  loadCatalogue,
  loadDayOrders,
  loadIngredientTotals,
  loadMenu,
  loadOrder,
  loadPayments,
  loadRestrictions,
  publishRecipe,
  refundOrder,
  reviewRestriction,
  saveIngredient,
  saveMenuItems,
  setSoldOut,
  startProduction,
  substituteLine,
} from "@/lib/honest/staff";

import { expectRefused, freshDb, SEED, type TestDb } from "../helpers/db";

/** The proposal's acceptance criteria (its §13), against the real database rules. */
const FRIDAY = "2027-05-28";
let db: TestDb;
const rosa = () => db.actors.guardian("rosa_torres");
const paola = () => db.actors.staff("paola");
const marco = () => db.actors.staff("marco");
const elena = () => db.actors.staff("elena");
const now = () => db.clock.now();
const S = SEED.students as Record<string, string>;

const LUNCH = ["Quinua", "Pollo a la plancha", "Brócoli"];

async function day(student: string, date = FRIDAY) {
  return (await loadLunchDay(rosa(), S[student]!, date, now()))!;
}
async function place(
  student: string,
  lunch: string[] = LUNCH,
  snack: string[] = [],
  date = FRIDAY,
) {
  const d = await day(student, date);
  const ids = (names: string[]) => names.map((n) => d.products.find((p) => p.name === n)!.id);
  await placeOrders(
    rosa(),
    { studentId: S[student]!, menuId: d.menu.id, lunch: ids(lunch), snack: ids(snack) },
    now(),
  );
  return day(student, date);
}
/** What a verified gateway notification does. */
const settle = (payment: string, amount: number, reference: string, approved = true) =>
  db.system((tx) =>
    tx
      .one<{ r: string }>("select app.honest_settle_payment($1, $2, $3, $4, $5) as r", [
        payment,
        approved,
        amount,
        reference,
        now().toISOString(),
      ])
      .then((x) => x.r),
  );
async function placeAndPay(student: string, ref: string, lunch = LUNCH) {
  const o = (await place(student, lunch)).orders[0]!;
  const p = await startPayment(rosa(), [o.id], now());
  await settle(p, o.totalCents, ref);
  return o;
}
const kitchen = async () => loadDayOrders(marco(), (await day("mateo")).menu.id);

describe("Honest", () => {
  beforeEach(async () => {
    db = await freshDb();
    return () => db.close();
  });

  it("a guardian sees only their own children", async () => {
    const kids = await loadLunchChildren(rosa());
    expect(kids.map((k) => k.firstName).sort()).toEqual(["Mateo", "Thiago", "Valentina"]);
    expect(await loadLunchChildren(db.actors.guardian("pedro_ramos"))).toEqual([]);
  });

  it("a snack and a lunch are two orders, priced by the server and paid together", async () => {
    const d = await place("mateo", LUNCH, ["Yogur con frutas"]);
    expect(d.orders.map((o) => [o.meal, o.totalCents, o.status])).toEqual([
      ["almuerzo", 1400, "pendiente_pago"],
      ["refrigerio", 600, "pendiente_pago"],
    ]);
    const home = await loadLunchHome(rosa(), await loadLunchChildren(rosa()), S.valentina!, now());
    expect(home.payable).toHaveLength(2); // Mateo's, also from Valentina's page
    const p = await startPayment(
      rosa(),
      home.payable.map((o) => o.id),
      now(),
    );
    expect(await settle(p, 2000, "OP-1")).toBe("aprobado");
    expect((await day("mateo")).orders.every((o) => o.status === "confirmado")).toBe(true);
  });

  it("refuses an incomplete lunch, a dish of another menu and a sold-out dish", async () => {
    await expectRefused(place("mateo", ["Quinua", "Brócoli"]), /honest_choice_invalid: proteina/);
    await expectRefused(place("mateo", [...LUNCH, "Lentejas"]), /honest_choice_invalid: proteina/);
    const d = await day("mateo");
    const res = (await loadCatalogue(paola())).products.find((p) => p.name === "Carne de res")!;
    await expectRefused(
      placeOrders(
        rosa(),
        { studentId: S.mateo!, menuId: d.menu.id, lunch: [res.id], snack: [] },
        now(),
      ),
      /honest_product_unavailable/,
    );
    await setSoldOut(paola(), d.menu.id, d.products.find((p) => p.name === "Quinua")!.id, true);
    await expectRefused(place("mateo"), /honest_product_unavailable/);
  });

  it("closes at the menu's time, for ordering, paying and cancelling", async () => {
    const o = (await place("mateo")).orders[0]!;
    db.clock.set("2027-05-27T17:00:00-05:00");
    await expectRefused(place("thiago"), /honest_orders_closed/);
    await expectRefused(startPayment(rosa(), [o.id], now()), /honest_order_not_payable/);
    await expectRefused(cancelOrder(rosa(), o.id, now()), /honest_changes_closed/);
  });

  it("a repeated payment notification changes nothing; one operation never pays twice", async () => {
    const o = (await place("mateo")).orders[0]!;
    const p = await startPayment(rosa(), [o.id], now());
    expect(await settle(p, 1400, "OP-1")).toBe("aprobado");
    expect(await settle(p, 1400, "OP-1")).toBe("sin_cambios");
    expect(await settle(p, 1400, "OP-1", false)).toBe("sin_cambios");
    expect((await loadOrder(paola(), o.id))!.events.map((e) => e.to)).toEqual([
      "pendiente_pago",
      "confirmado",
    ]);
    const other = (await place("thiago")).orders[0]!;
    const q = await startPayment(rosa(), [other.id], now());
    await expectRefused(settle(q, 1400, "OP-1"), /honest_reference_used/);
    await expectRefused(settle(q, 100, "OP-2"), /honest_amount_mismatch/);
  });

  it("a rejected payment does not reach the kitchen, and can be tried again", async () => {
    const o = (await place("mateo")).orders[0]!;
    const p = await startPayment(rosa(), [o.id], now());
    expect(await settle(p, 1400, "OP-1", false)).toBe("rechazado");
    expect((await day("mateo")).orders[0]!.status).toBe("pendiente_pago");
    expect((await kitchen()).some((k) => k.id === o.id)).toBe(false);
    const q = await startPayment(rosa(), [o.id], now());
    expect(await settle(q, 1400, "OP-2")).toBe("aprobado");
  });

  it("paying twice for one order leaves the second amount to refund", async () => {
    const o = (await place("mateo")).orders[0]!;
    const start = (provider: string) =>
      db.as
        .guardian("rosa_torres")
        .one<{ id: string }>("select app.honest_start_payment($1::uuid[], $2, $3) as id", [
          [o.id],
          provider,
          now().toISOString(),
        ]);
    const gateway = await start("demo");
    const counter = await start("manual"); // voids the first
    expect(await settle(counter.id, 1400, "OP-1")).toBe("aprobado");
    // The gateway had charged it anyway.
    expect(await settle(gateway.id, 1400, "OP-2")).toBe("aprobado");
    expect((await loadPayments(paola())).doubled.map((d) => d.refundDueCents)).toEqual([1400]);
    // At the counter a void payment is not charged.
    const other = (await place("thiago")).orders[0]!;
    const old = await startPayment(rosa(), [other.id], now());
    await startPayment(rosa(), [other.id], now());
    await expectRefused(settle(old, 1400, "OP-3"), /honest_payment_void/);
  });

  it("a paid order counts once in the day's portions, by the recipe it was ordered with", async () => {
    const before = await kitchen();
    const o = await placeAndPay("mateo", "OP-1");
    const cat = await loadCatalogue(paola());
    const quinua = cat.products.find((p) => p.name === "Quinua")!;
    // The recipe changes after the order.
    await publishRecipe(
      paola(),
      {
        product: quinua.id,
        items: [{ ingredient_id: quinua.recipe[0]!.ingredientId, quantity: 99 }],
      },
      now(),
    );
    const after = await kitchen();
    expect(after.filter((k) => k.id === o.id)).toHaveLength(1);
    const n = (list: typeof after) =>
      countDishes(list).find((d) => d.name === "Quinua")?.portions ?? 0;
    expect(n(after)).toBe(n(before) + 1);
    const totals = await loadIngredientTotals(marco(), [o.id]);
    expect(totals.find((t) => t.name === "Quinua")).toEqual({
      name: "Quinua",
      unit: "g",
      quantity: 60,
    });
  });

  it("production starts after the close, cancels what is unpaid and can run again", async () => {
    const paid = await placeAndPay("mateo", "OP-1");
    const unpaid = (await place("thiago")).orders[0]!;
    const { menu } = await day("mateo");
    await expectRefused(startProduction(marco(), menu.id, now()), /honest_orders_still_open/);
    db.clock.set("2027-05-27T17:05:00-05:00");
    const first = await startProduction(marco(), menu.id, now());
    expect(first.started).toBeGreaterThan(1);
    expect(first.unpaid).toBeGreaterThan(0);
    expect((await loadOrder(paola(), paid.id))!.status).toBe("en_produccion");
    expect((await loadOrder(paola(), unpaid.id))!.status).toBe("cancelado");
    expect(await startProduction(marco(), menu.id, now())).toEqual({
      started: 0,
      held: 0,
      unpaid: 0,
    });
  });

  it("the hand-over records who and when, and a missing child needs a reason", async () => {
    const o = await placeAndPay("mateo", "OP-1");
    db.clock.set("2027-05-28T08:00:00-05:00");
    const { menu } = await day("mateo");
    await startProduction(marco(), menu.id, now());
    const go = (
      who: ReturnType<typeof marco>,
      to: "preparado" | "listo" | "entregado" | "no_entregado",
      reason = "",
    ) => advanceOrders(who, { orders: [o.id], to, reason }, now());
    await expectRefused(go(elena(), "preparado"), /forbidden/);
    await expectRefused(go(marco(), "listo"), /honest_invalid_transition/);
    await go(marco(), "preparado");
    await go(marco(), "listo");
    await expectRefused(go(marco(), "entregado"), /forbidden/);
    await expectRefused(go(elena(), "no_entregado"), /honest_reason_required/);
    await go(elena(), "no_entregado", "Ausente");
    await go(elena(), "entregado");
    expect(await go(elena(), "entregado")).toBe(0); // scanned twice
    const last = (await loadOrder(paola(), o.id))!.events.at(-1)!;
    expect(last).toMatchObject({ to: "entregado", by: "Elena S.", at: now() });
  });

  it("distribution reads first name and initial, and no health data", async () => {
    const { menu } = await day("mateo", "2027-05-27");
    const rows = await loadDayOrders(elena(), menu.id);
    expect(rows.length).toBeGreaterThan(10);
    for (const r of rows) {
      expect(r.student).toMatch(/^\S+( \S+)* \p{Lu}\.$/u);
      expect([r.allergens, r.notes, r.conflict]).toEqual([null, null, null]);
    }
    await expectRefused(loadDayOrders(db.actors.staff("lucia"), menu.id), /forbidden/);
    await expectRefused(loadDayOrders(rosa(), menu.id), /forbidden/);
  });

  describe("allergens", () => {
    const declare = (student: string, allergens: ("sesamo" | "leche" | "gluten")[]) =>
      declareRestriction(
        rosa(),
        { studentId: S[student]!, allergens, note: "", accepted: true },
        now(),
      );

    it("a dish with a restricted allergen is refused", async () => {
      expect((await day("valentina")).avoid).toEqual(["sesamo"]);
      await expectRefused(place("valentina", [...LUNCH, "Hummus"]), /honest_allergen_conflict/);
      await place("valentina");
    });

    it("a new restriction protects at once; asking for fewer waits for the school", async () => {
      await declare("mateo", ["leche"]);
      await expectRefused(
        place("mateo", [...LUNCH, "Yogur y hierbas"]),
        /honest_allergen_conflict/,
      );
      await declare("valentina", []);
      expect((await day("valentina")).avoid).toEqual(["sesamo"]);
      const karen = db.actors.staff("karen");
      const mine = (await loadRestrictions(karen)).pending.find((r) =>
        r.student.startsWith("Valentina"),
      )!;
      await expectRefused(
        reviewRestriction(paola(), { id: mine.id, confirm: true, note: "" }, now()),
        /forbidden/,
      );
      await reviewRestriction(karen, { id: mine.id, confirm: true, note: "" }, now());
      expect((await day("valentina")).avoid).toEqual([]);
    });

    it("one declared after ordering stops the order until a dish is changed", async () => {
      const withYogurt = [...LUNCH, "Yogur y hierbas"];
      const paid = await placeAndPay("mateo", "OP-1", withYogurt);
      const unpaid = (await place("thiago", withYogurt)).orders[0]!;
      const p = await startPayment(rosa(), [unpaid.id], now());
      await declare("mateo", ["leche"]);
      await declare("thiago", ["leche"]);
      // Paid while in conflict: the money is kept, the kitchen does not get it.
      await settle(p, 1400, "OP-2");
      expect((await day("thiago")).orders[0]!.status).toBe("pagado");
      expect((await day("mateo")).orders[0]).toMatchObject({
        status: "confirmado",
        conflict: true,
      });

      db.clock.set("2027-05-28T07:00:00-05:00");
      const { menu, products } = await day("mateo");
      expect((await startProduction(marco(), menu.id, now())).held).toBe(2);

      const line = (await loadOrder(paola(), paid.id))!.lines.find((l) => l.kind === "salsa")!.id;
      const sauce = (n: string) => products.find((x) => x.name === n)!.id;
      const swap = { line, product: sauce("Salsa de palta"), reason: "Restricción" };
      await expectRefused(substituteLine(marco(), swap, now()), /forbidden/);
      await substituteLine(paola(), swap, now());
      expect((await startProduction(marco(), menu.id, now())).started).toBe(1);
      expect((await loadOrder(paola(), paid.id))!.status).toBe("en_produccion");
    });

    it("an ingredient that gains an allergen stops the orders that carry it", async () => {
      await place("valentina");
      const quinua = (await loadCatalogue(paola())).ingredients.find((i) => i.name === "Quinua")!;
      await saveIngredient(paola(), {
        id: quinua.id,
        name: "Quinua",
        unit: "g",
        allergens: ["sesamo"],
      });
      const o = (await day("valentina")).orders[0]!;
      expect(o).toMatchObject({ conflict: true, canPay: false });
      await expectRefused(startPayment(rosa(), [o.id], now()), /honest_allergen_conflict/);
    });
  });

  it("cancelling a paid order leaves a refund, closed with its operation number", async () => {
    const o = await placeAndPay("mateo", "OP-1");
    await cancelOrder(rosa(), o.id, now());
    expect((await loadPayments(paola())).refunds.map((r) => r.id)).toEqual([o.id]);
    await expectRefused(refundOrder(marco(), o.id, "D-1", now()), /forbidden/);
    await refundOrder(paola(), o.id, "D-1", now());
    expect((await loadPayments(paola())).refunds).toEqual([]);
    await place("mateo"); // the meal is free again
  });

  it("a payment at the counter is confirmed by the manager, once", async () => {
    const o = (await place("mateo")).orders[0]!;
    // Tests run outside demo mode, so the family pays at the counter.
    const p = await startPayment(rosa(), [o.id], now());
    await expectRefused(settleDemoPayment(rosa(), p, true, now()), /forbidden/);
    const pay = { payment: p, amountCents: 1400, reference: "CAJA-1" };
    await expectRefused(confirmPayment(elena(), pay, now()), /forbidden/);
    await confirmPayment(paola(), pay, now());
    expect((await day("mateo")).orders[0]!.status).toBe("confirmado");
  });

  it("the portion limit holds", async () => {
    const { menu } = await day("mateo");
    const taken = await db.system((tx) =>
      tx.one<{ n: number }>(
        "select count(*)::int as n from public.honest_orders where menu_id = $1 and meal = 'almuerzo' and status <> 'cancelado'",
        [menu.id],
      ),
    );
    await db.as
      .staff("paola")
      .query("update public.honest_menus set lunch_limit = $2 where id = $1", [
        menu.id,
        taken.n + 1,
      ]);
    await place("mateo");
    await place("mateo"); // replacing one's own unpaid order takes no extra portion
    await expectRefused(place("thiago"), /honest_menu_full/);
  });

  it("a menu is published only for a school day, complete and with recipes", async () => {
    const input = {
      day: "2027-06-03",
      closeDay: "2027-06-02",
      closeTime: "17:00",
      lunch: "14.50",
      snack: "",
      lunchLimit: "",
      snackLimit: "",
    };
    await expectRefused(
      createMenu(paola(), { ...input, day: "2027-06-05" }, now()),
      /honest_not_school_day/,
    );
    await expectRefused(
      createMenu(paola(), { ...input, closeDay: "2027-06-04" }, now()),
      /honest_menu_closes_late/,
    );
    const id = await createMenu(paola(), input, now());
    const { menu, items } = (await loadMenu(paola(), id))!;
    expect(menu).toMatchObject({ lunchCents: 1450, snackCents: null, published: false });
    expect(items.size).toBeGreaterThan(20); // the last menu's dishes
    await expectRefused(
      saveMenuItems(paola(), id, [[...items.keys()][0]!], true),
      /honest_menu_incomplete/,
    );
    await saveMenuItems(paola(), id, [...items.keys()], true);
    await expectRefused(saveMenuItems(paola(), id, [], false), /honest_menu_published/);
  });
});
