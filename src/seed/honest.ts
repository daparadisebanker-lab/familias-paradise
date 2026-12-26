/**
 * Honest by Paradise in the fictional seed (docs/HONEST.md): a catalogue with recipes, five
 * days of menus around the demo's Thursday and orders in every state a screen shows. The
 * dishes are the examples of the proposal; quantities, prices and people are invented.
 *
 * Thursday 27 May (the demo's today) is in the kitchen and at the counter; Friday closes
 * today at 5:00 p. m. and already has orders; Monday to Wednesday are open and empty.
 */
import type { Tx } from "@/lib/db";
import { limaInstant } from "@/lib/format";

import { insertRows, withRows } from "./batch";
import { seedId } from "./ids";
import { rng } from "./random";

type Unit = "g" | "ml" | "unidad";
const INGREDIENTS: Record<string, [name: string, unit: Unit, allergens?: string[]]> = {
  arroz: ["Arroz", "g"],
  arroz_int: ["Arroz integral", "g"],
  curcuma: ["Cúrcuma", "g"],
  quinua: ["Quinua", "g"],
  pollo: ["Pechuga de pollo", "g"],
  res: ["Carne de res", "g"],
  pescado: ["Filete de pescado", "g", ["pescado"]],
  lentejas: ["Lentejas", "g"],
  garbanzos: ["Garbanzos", "g"],
  brocoli: ["Brócoli", "g"],
  zanahoria: ["Zanahoria", "g"],
  pepino: ["Pepino", "g"],
  tomate: ["Tomate", "g"],
  betarraga: ["Betarraga", "g"],
  lechuga: ["Lechuga", "g"],
  palta: ["Palta", "g"],
  choclo: ["Choclo", "g"],
  aceitunas: ["Aceitunas", "g", ["sulfitos"]],
  tahini: ["Tahini", "g", ["sesamo"]],
  yogur: ["Yogur natural", "g", ["leche"]],
  hierbas: ["Hierbas frescas", "g"],
  aceite: ["Aceite de oliva", "ml"],
  limon: ["Jugo de limón", "ml"],
  pan: ["Pan de molde integral", "unidad", ["gluten"]],
  tortilla: ["Tortilla de trigo", "unidad", ["gluten"]],
  harina: ["Harina de trigo", "g", ["gluten"]],
  huevo: ["Huevo", "unidad", ["huevo"]],
  leche: ["Leche", "ml", ["leche"]],
  fruta: ["Fruta de estación", "g"],
};

const PRODUCTS: [key: string, kind: string, name: string, recipe: Record<string, number>][] = [
  ["b_integral", "base", "Arroz integral", { arroz_int: 70 }],
  ["b_verduras", "base", "Arroz con verduras", { arroz: 60, zanahoria: 20, choclo: 15 }],
  ["b_curcuma", "base", "Arroz con cúrcuma", { arroz: 70, curcuma: 1 }],
  ["b_quinua", "base", "Quinua", { quinua: 60 }],
  ["p_pollo", "proteina", "Pollo a la plancha", { pollo: 110, aceite: 5 }],
  ["p_res", "proteina", "Carne de res", { res: 110, aceite: 5 }],
  ["p_pescado", "proteina", "Pescado al horno", { pescado: 120, limon: 8 }],
  ["p_lentejas", "proteina", "Lentejas", { lentejas: 70, zanahoria: 15 }],
  ["p_garbanzos", "proteina", "Garbanzos", { garbanzos: 70, tomate: 20 }],
  ["v_brocoli", "verdura", "Brócoli", { brocoli: 50 }],
  ["v_zanahoria", "verdura", "Zanahoria", { zanahoria: 50 }],
  ["v_pepino", "verdura", "Pepino", { pepino: 50 }],
  ["v_tomate", "verdura", "Tomate", { tomate: 50 }],
  ["v_betarraga", "verdura", "Betarraga", { betarraga: 50 }],
  ["v_lechuga", "verdura", "Lechuga", { lechuga: 30 }],
  ["a_palta", "acompanamiento", "Palta molida", { palta: 45, limon: 3 }],
  ["a_choclo", "acompanamiento", "Choclo", { choclo: 50 }],
  ["a_aceitunas", "acompanamiento", "Aceitunas", { aceitunas: 25 }],
  ["a_hummus", "acompanamiento", "Hummus", { garbanzos: 30, tahini: 8, limon: 4 }],
  ["s_yogur", "salsa", "Yogur y hierbas", { yogur: 30, hierbas: 2 }],
  ["s_medit", "salsa", "Salsa mediterránea", { tomate: 25, aceite: 5, hierbas: 2 }],
  ["s_palta", "salsa", "Salsa de palta", { palta: 25, limon: 3 }],
  ["d_limonada", "bebida", "Limonada", { limon: 30 }],
  ["d_fruta", "bebida", "Agua de fruta", { fruta: 40 }],
  ["r_sandwich", "refrigerio", "Sándwich de pollo", { pan: 2, pollo: 50, lechuga: 10 }],
  ["r_wrap", "refrigerio", "Wrap de verduras", { tortilla: 1, zanahoria: 30, lechuga: 15 }],
  ["r_yogur", "refrigerio", "Yogur con frutas", { yogur: 150, fruta: 60 }],
  ["r_muffin", "refrigerio", "Muffin casero", { harina: 40, huevo: 0.5, leche: 20 }],
];

const THURSDAY = "2027-05-27";
const FRIDAY = "2027-05-28";
/** [day, the day its orders close, products left out]. */
const MENUS: [day: string, closes: string, without: string[]][] = [
  [THURSDAY, "2027-05-26", ["p_pescado", "b_verduras", "r_wrap"]],
  [FRIDAY, THURSDAY, ["p_res", "b_curcuma"]],
  ["2027-05-31", FRIDAY, ["p_garbanzos", "b_verduras"]],
  ["2027-06-01", "2027-05-31", ["p_pescado", "b_integral"]],
  ["2027-06-02", "2027-06-01", ["p_lentejas", "v_betarraga"]],
];
/** Fictional prices, in céntimos. */
const PRICES = { lunch: 1400, snack: 600 };

const RESTRICTIONS = [
  { student: "valentina", guardian: "rosa_torres", allergens: ["sesamo"], confirmed: true },
  { student: "samuel", guardian: "familia_samuel", allergens: ["gluten"], confirmed: false },
];

export const HONEST_SEED_CONTENT = { INGREDIENTS, PRODUCTS, MENUS, PRICES, RESTRICTIONS };

const NOTICE = "0.1";
const pid = (key: string) => seedId(`honest:product:${key}`);
const rid = (key: string) => seedId(`honest:recipe:${key}`);
const mid = (day: string) => seedId(`honest:menu:${day}`);

export async function seedHonest(tx: Tx): Promise<void> {
  const manager = seedId("staff:paola");
  const created = limaInstant("2027-05-20", 9);
  await insertRows(
    tx,
    "honest_ingredients",
    [
      ["id", "uuid"],
      ["name", "text"],
      ["unit", "text"],
      ["allergens", "text[]"],
      ["created_at", "timestamptz"],
    ],
    Object.entries(INGREDIENTS).map(([key, [name, unit, allergens]]) => ({
      id: seedId(`honest:ingredient:${key}`),
      name,
      unit,
      allergens: allergens ?? [],
      created_at: created,
    })),
  );
  await insertRows(
    tx,
    "honest_products",
    [
      ["id", "uuid"],
      ["kind", "text"],
      ["name", "text"],
      ["created_at", "timestamptz"],
    ],
    PRODUCTS.map(([key, kind, name]) => ({ id: pid(key), kind, name, created_at: created })),
  );
  await insertRows(
    tx,
    "honest_recipes",
    [
      ["id", "uuid"],
      ["product_id", "uuid"],
      ["version", "integer"],
      ["created_by", "uuid"],
      ["created_at", "timestamptz"],
    ],
    PRODUCTS.map(([key]) => ({
      id: rid(key),
      product_id: pid(key),
      version: 1,
      created_by: manager,
      created_at: created,
    })),
  );
  await insertRows(
    tx,
    "honest_recipe_items",
    [
      ["recipe_id", "uuid"],
      ["ingredient_id", "uuid"],
      ["quantity", "numeric"],
    ],
    PRODUCTS.flatMap(([key, , , recipe]) =>
      Object.entries(recipe).map(([ingredient, quantity]) => ({
        recipe_id: rid(key),
        ingredient_id: seedId(`honest:ingredient:${ingredient}`),
        quantity,
      })),
    ),
  );

  const onMenu = (without: string[]) => PRODUCTS.filter(([key]) => !without.includes(key));
  await insertRows(
    tx,
    "honest_menus",
    [
      ["id", "uuid"],
      ["day", "date"],
      ["orders_close_at", "timestamptz"],
      ["changes_close_at", "timestamptz"],
      ["lunch_price_cents", "integer"],
      ["snack_price_cents", "integer"],
      ["created_by", "uuid"],
      ["created_at", "timestamptz"],
    ],
    MENUS.map(([day, closes]) => ({
      id: mid(day),
      day,
      orders_close_at: limaInstant(closes, 17),
      changes_close_at: limaInstant(closes, 17),
      lunch_price_cents: PRICES.lunch,
      snack_price_cents: PRICES.snack,
      created_by: manager,
      created_at: created,
    })),
  );
  await insertRows(
    tx,
    "honest_menu_items",
    [
      ["menu_id", "uuid"],
      ["product_id", "uuid"],
    ],
    MENUS.flatMap(([day, , without]) =>
      onMenu(without).map(([key]) => ({ menu_id: mid(day), product_id: pid(key) })),
    ),
  );
  await tx.query("update public.honest_menus set status = 'publicado'");

  await insertRows(
    tx,
    "honest_restrictions",
    [
      ["id", "uuid"],
      ["student_id", "uuid"],
      ["allergens", "text[]"],
      ["notice_version", "text"],
      ["declared_by", "uuid"],
      ["declared_at", "timestamptz"],
      ["status", "text"],
      ["reviewed_by", "uuid"],
      ["reviewed_at", "timestamptz"],
    ],
    RESTRICTIONS.map((r) => ({
      id: seedId(`honest:restriction:${r.student}`),
      student_id: seedId(`student:${r.student}`),
      allergens: r.allergens,
      notice_version: NOTICE,
      declared_by: seedId(`guardian:${r.guardian}`),
      declared_at: r.confirmed ? limaInstant("2027-03-03", 10) : limaInstant("2027-05-26", 19),
      status: r.confirmed ? "validada" : "pendiente",
      reviewed_by: r.confirmed ? seedId("staff:karen") : null,
      reviewed_at: r.confirmed ? limaInstant("2027-03-04", 9) : null,
    })),
  );

  await seedOrders(tx, onMenu);
}

async function seedOrders(tx: Tx, onMenu: (without: string[]) => typeof PRODUCTS): Promise<void> {
  const students = await tx.query<{ id: string; stage: string; guardian: string }>(
    `select st.id, s.stage::text as stage,
            (select gs.guardian_id from public.guardian_students gs
              where gs.student_id = st.id and gs.verified_at is not null and gs.revoked_at is null
              order by gs.guardian_id limit 1) as guardian
       from public.students st join public.sections s on s.id = st.section_id
      where st.active order by s.name, st.last_name, st.id`,
  );
  // The demo family orders live, and a child with a restriction never gets a random dish.
  const skip = new Set(
    ["valentina", "mateo", "thiago", "samuel"].map((k) => seedId(`student:${k}`)),
  );
  const orders: Record<string, unknown>[] = [];
  const lines: Record<string, unknown>[] = [];
  for (const [day, closes, without] of MENUS.slice(0, 2)) {
    const menu = onMenu(without);
    for (const st of students) {
      const r = rng(`honest:${day}:${st.id}`);
      if (skip.has(st.id) || !st.guardian || !r.chance(day === THURSDAY ? 0.42 : 0.3)) continue;
      const pick = (kind: string) => {
        const list = menu.filter(([, k]) => k === kind);
        return list[r.int(0, list.length - 1)]!;
      };
      const lunch = r.chance(0.85);
      const snack = !lunch || r.chance(0.45);
      const meals: [meal: "almuerzo" | "refrigerio", chosen: typeof PRODUCTS][] = [];
      if (lunch) {
        const chosen = ["base", "proteina", "verdura", "verdura", "bebida"].map(pick);
        if (r.chance(0.6)) chosen.push(pick("acompanamiento"));
        if (r.chance(0.6)) chosen.push(pick("salsa"));
        meals.push(["almuerzo", [...new Set(chosen)]]);
      }
      if (snack) meals.push(["refrigerio", [pick("refrigerio")]]);
      const placed = limaInstant(closes, day === THURSDAY ? 12 : 8);
      const unpaid = day === FRIDAY && r.chance(0.12);
      for (const [meal, chosen] of meals) {
        const id = seedId(`honest:order:${day}:${meal}:${st.id}`);
        // Today: the snacks are handed over; Early Years' lunches too, the rest is on its way.
        const path =
          day === FRIDAY
            ? unpaid
              ? []
              : ["confirmado"]
            : ["confirmado", "en_produccion", "preparado", "listo", "entregado"].slice(
                0,
                meal === "refrigerio" || st.stage === "early_years"
                  ? 5
                  : st.stage === "global_primary"
                    ? 4
                    : 2,
              );
        orders.push({
          id,
          student_id: st.id,
          menu_id: mid(day),
          placed_by: st.guardian,
          placed_at: placed,
          status_at: placed,
          meal,
          total_cents: meal === "almuerzo" ? PRICES.lunch : PRICES.snack,
          path,
          day,
        });
        for (const [key, kind, name] of chosen)
          lines.push({
            id: seedId(`honest:line:${id}:${key}`),
            order_id: id,
            product_id: pid(key),
            recipe_id: rid(key),
            kind,
            product_name: name,
          });
      }
    }
  }
  await insertRows(
    tx,
    "honest_orders",
    [
      ["id", "uuid"],
      ["student_id", "uuid"],
      ["menu_id", "uuid"],
      ["placed_by", "uuid"],
      ["placed_at", "timestamptz"],
      ["status_at", "timestamptz"],
      ["meal", "text"],
      ["total_cents", "integer"],
    ],
    orders,
  );
  await insertRows(
    tx,
    "honest_order_lines",
    [
      ["id", "uuid"],
      ["order_id", "uuid"],
      ["product_id", "uuid"],
      ["recipe_id", "uuid"],
      ["kind", "text"],
      ["product_name", "text"],
    ],
    lines,
  );

  const payments = orders.map((o) => ({
    id: seedId(`honest:payment:${o.id as string}`),
    order_id: o.id,
    guardian_id: o.placed_by,
    amount_cents: o.total_cents,
    created_at: o.placed_at,
    paid: (o.path as string[]).length > 0,
  }));
  await insertRows(
    tx,
    "honest_payments",
    [
      ["id", "uuid"],
      ["guardian_id", "uuid"],
      ["amount_cents", "integer"],
      ["created_at", "timestamptz"],
      ["provider", "text", "'manual'"],
    ],
    payments,
  );
  await insertRows(
    tx,
    "honest_payment_orders",
    [
      ["payment_id", "uuid"],
      ["order_id", "uuid"],
      ["amount_cents", "integer"],
    ],
    payments.map((p) => ({ payment_id: p.id, order_id: p.order_id, amount_cents: p.amount_cents })),
  );
  await withRows(
    tx,
    [
      ["id", "uuid"],
      ["reference", "text"],
      ["at", "timestamptz"],
    ],
    payments
      .filter((p) => p.paid)
      .map((p, i) => ({ id: p.id, reference: `EJ-${1001 + i}`, at: p.created_at })),
    (rs) =>
      `update public.honest_payments p set status = 'aprobado', reference = r.reference, settled_at = r.at
         from ${rs} where p.id = r.id`,
  );

  // Walk each order through its real states, so the seed runs the transition guard too.
  const at: Record<string, Date> = {
    en_produccion: limaInstant("2027-05-27", 7),
    preparado: limaInstant("2027-05-27", 9),
    listo: limaInstant("2027-05-27", 9, 30),
    entregado: limaInstant("2027-05-27", 9, 50),
  };
  for (const [i, status] of ["confirmado", ...Object.keys(at)].entries())
    await withRows(
      tx,
      [
        ["id", "uuid"],
        ["at", "timestamptz"],
      ],
      orders
        .filter((o) => (o.path as string[])[i] === status)
        .map((o) => ({ id: o.id, at: at[status] ?? o.placed_at })),
      (rs) =>
        `update public.honest_orders o set status = '${status}', status_at = r.at from ${rs} where o.id = r.id`,
    );
}
