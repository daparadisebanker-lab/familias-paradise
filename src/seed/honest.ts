/**
 * Honest by Paradise in the fictional seed (docs/HONEST.md): a catalogue with recipes, five
 * days of menus around the demo's Thursday and orders in every state a screen shows. The
 * dishes are those of the project's document N.º 04; quantities, costs, prices, signature
 * dishes and people are invented.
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
  quinua: ["Quinua blanca", "g"],
  quinua_roja: ["Quinua roja", "g"],
  pasta: ["Pasta integral", "g", ["gluten"]],
  papa: ["Papa", "g"],
  camote: ["Camote", "g"],
  curcuma: ["Cúrcuma", "g"],
  pollo: ["Pechuga de pollo", "g"],
  res: ["Carne de res", "g"],
  pescado: ["Filete de pescado", "g", ["pescado"]],
  frijol_negro: ["Frijoles negros", "g"],
  frijol_canario: ["Frijoles canarios", "g"],
  lentejas: ["Lentejas", "g"],
  garbanzos: ["Garbanzos", "g"],
  pallares: ["Pallares", "g"],
  tofu: ["Tofu", "g", ["soya"]],
  huevo: ["Huevo", "unidad", ["huevo"]],
  brocoli: ["Brócoli", "g"],
  coliflor: ["Coliflor", "g"],
  zanahoria: ["Zanahoria", "g"],
  pepino: ["Pepino", "g"],
  tomate: ["Tomate", "g"],
  betarraga: ["Betarraga", "g"],
  lechuga: ["Lechuga", "g"],
  repollo: ["Repollo morado", "g"],
  zapallito: ["Zapallito italiano", "g"],
  pimiento: ["Pimiento", "g"],
  espinaca: ["Espinaca", "g"],
  cilantro: ["Cilantro", "g"],
  palta: ["Palta", "g"],
  choclo: ["Choclo", "g"],
  aceitunas: ["Aceitunas de Tacna", "g", ["sulfitos"]],
  queso: ["Queso fresco pasteurizado", "g", ["leche"]],
  almendras: ["Almendras", "g", ["frutos_secos"]],
  semillas: ["Semillas de girasol", "g"],
  tahini: ["Pasta de sésamo", "g", ["sesamo"]],
  sesamo: ["Sésamo", "g", ["sesamo"]],
  yogur: ["Yogur natural", "g", ["leche"]],
  soya: ["Salsa de soya reducida en sodio", "ml", ["soya", "gluten"]],
  aji: ["Ají amarillo sin picante", "g"],
  ajo: ["Ajo", "g"],
  jengibre: ["Jengibre", "g"],
  hierbas: ["Hierbas frescas", "g"],
  especias: ["Especias naturales", "g"],
  aceite: ["Aceite de oliva", "ml"],
  limon: ["Jugo de limón", "ml"],
  pan: ["Pan de molde integral", "unidad", ["gluten"]],
  pan_rallado: ["Pan rallado", "g", ["gluten"]],
  tortilla: ["Tortilla de trigo", "unidad", ["gluten"]],
  harina: ["Harina de trigo", "g", ["gluten"]],
  leche: ["Leche", "ml", ["leche"]],
  fruta: ["Fruta de estación", "g"],
};

/**
 * The dishes are the ones listed in the project's document N.º 04 (§4 to §7); snacks and
 * drinks are the proposal's examples. Every quantity is invented.
 */
const PRODUCTS: [
  key: string,
  kind: string,
  name: string,
  recipe: Record<string, number>,
  description?: string,
][] = [
  ["b_blanco", "base", "Arroz blanco tradicional", { arroz: 70 }],
  ["b_integral", "base", "Arroz integral", { arroz_int: 70 }],
  ["b_curcuma", "base", "Arroz con cúrcuma", { arroz: 70, curcuma: 1 }],
  [
    "b_verduras",
    "base",
    "Arroz con zanahoria y verduras",
    { arroz: 60, zanahoria: 20, choclo: 15 },
  ],
  ["b_cilantro", "base", "Arroz con cilantro", { arroz: 68, cilantro: 6 }],
  ["b_hierbas", "base", "Arroz con hierbas mediterráneas", { arroz: 68, hierbas: 3, aceite: 3 }],
  ["b_oriental", "base", "Arroz de inspiración oriental", { arroz: 65, soya: 5, jengibre: 1 }],
  ["b_espinaca", "base", "Arroz con espinaca", { arroz: 62, espinaca: 20 }],
  ["b_quinua", "base", "Quinua blanca", { quinua: 60 }],
  ["b_quinua_roja", "base", "Quinua roja", { quinua_roja: 60 }],
  ["b_quinua_mixta", "base", "Quinua mixta", { quinua: 30, quinua_roja: 30 }],
  ["b_quinua_verd", "base", "Quinua con verduras", { quinua: 50, zanahoria: 20, choclo: 15 }],
  ["b_camote", "base", "Camote al horno", { camote: 160, aceite: 3 }],
  ["b_papa", "base", "Papa al horno", { papa: 160, aceite: 3 }],
  ["b_pasta", "base", "Pasta integral", { pasta: 70, aceite: 3 }],

  ["p_pollo", "proteina", "Pollo a la plancha con hierbas", { pollo: 110, aceite: 5, hierbas: 2 }],
  ["p_pollo_limon", "proteina", "Pollo al limón", { pollo: 110, limon: 10 }],
  ["p_pollo_horno", "proteina", "Pollo al horno", { pollo: 110, especias: 1 }],
  ["p_pollo_medit", "proteina", "Pollo mediterráneo", { pollo: 110, tomate: 20, hierbas: 2 }],
  [
    "p_pollo_yogur",
    "proteina",
    "Pollo marinado con yogur y especias",
    { pollo: 110, yogur: 20, especias: 1 },
  ],
  [
    "p_pollo_oriental",
    "proteina",
    "Pollo de inspiración oriental",
    { pollo: 110, soya: 8, jengibre: 2 },
  ],
  ["p_res", "proteina", "Res a la plancha", { res: 110, aceite: 5 }],
  [
    "p_res_guisada",
    "proteina",
    "Res guisada con verduras",
    { res: 100, zanahoria: 25, tomate: 20 },
  ],
  [
    "p_res_pimientos",
    "proteina",
    "Res salteada con pimientos",
    { res: 100, pimiento: 30, aceite: 5 },
  ],
  [
    "p_albondigas",
    "proteina",
    "Albóndigas caseras al horno",
    { res: 95, pan_rallado: 10, huevo: 0.25 },
  ],
  ["p_res_tomate", "proteina", "Res con salsa de tomate casera", { res: 100, tomate: 40, ajo: 1 }],
  ["p_pescado_limon", "proteina", "Pescado al limón", { pescado: 120, limon: 10 }],
  ["p_pescado", "proteina", "Pescado al horno con hierbas", { pescado: 120, hierbas: 2 }],
  ["p_pescado_plancha", "proteina", "Pescado a la plancha", { pescado: 120, aceite: 5 }],
  ["p_pescado_espec", "proteina", "Pescado con especias naturales", { pescado: 120, especias: 1 }],
  [
    "p_pescado_medit",
    "proteina",
    "Pescado con salsa mediterránea",
    { pescado: 120, tomate: 25, aceite: 4 },
  ],
  ["p_frijol_negro", "proteina", "Frijoles negros", { frijol_negro: 70 }],
  ["p_frijol_canario", "proteina", "Frijoles canarios", { frijol_canario: 70 }],
  ["p_lentejas", "proteina", "Lentejas guisadas", { lentejas: 70, zanahoria: 15 }],
  ["p_garbanzos", "proteina", "Garbanzos con especias", { garbanzos: 70, tomate: 20, especias: 1 }],
  ["p_pallares", "proteina", "Pallares", { pallares: 70 }],
  [
    "p_hamb_lentejas",
    "proteina",
    "Hamburguesas caseras de lentejas",
    { lentejas: 65, pan_rallado: 12, huevo: 0.25 },
  ],
  ["p_tofu", "proteina", "Tofu marinado", { tofu: 110, soya: 6, jengibre: 1 }],
  ["p_huevo", "proteina", "Huevo completamente cocido", { huevo: 2 }],

  ["v_tomate", "verdura", "Ensalada de tomate y pepino", { tomate: 35, pepino: 35 }],
  ["v_lechuga", "verdura", "Ensalada de lechuga y zanahoria", { lechuga: 30, zanahoria: 20 }],
  ["v_repollo", "verdura", "Ensalada de repollo morado", { repollo: 45, limon: 3 }],
  ["v_medit", "verdura", "Ensalada mediterránea", { tomate: 30, pepino: 25, aceitunas: 8 }],
  ["v_betarraga", "verdura", "Ensalada de betarraga", { betarraga: 50 }],
  ["v_brocoli", "verdura", "Brócoli al vapor", { brocoli: 50 }],
  ["v_coliflor", "verdura", "Coliflor al horno", { coliflor: 55, aceite: 2 }],
  ["v_zanahoria", "verdura", "Zanahoria cocida", { zanahoria: 50 }],
  ["v_zapallito", "verdura", "Zapallito italiano", { zapallito: 55 }],
  ["v_pimientos", "verdura", "Pimientos asados", { pimiento: 45, aceite: 2 }],
  ["v_salteadas", "verdura", "Verduras salteadas", { brocoli: 25, zanahoria: 20, pimiento: 15 }],
  ["v_espinaca", "verdura", "Espinaca", { espinaca: 45 }],

  ["a_palta", "acompanamiento", "Palta fresca molida", { palta: 45, limon: 3 }],
  ["a_palta_cubos", "acompanamiento", "Palta en cubos", { palta: 45 }],
  ["a_hummus", "acompanamiento", "Hummus casero", { garbanzos: 30, tahini: 8, limon: 4 }],
  ["a_choclo", "acompanamiento", "Choclo", { choclo: 50 }],
  ["a_aceitunas", "acompanamiento", "Aceitunas de Tacna", { aceitunas: 25 }],
  ["a_queso", "acompanamiento", "Queso fresco pasteurizado", { queso: 30 }],
  ["a_camote", "acompanamiento", "Camote asado", { camote: 60 }],
  ["a_semillas", "acompanamiento", "Semillas y frutos secos", { semillas: 10, almendras: 10 }],

  ["s_green", "salsa", "Honest Green", { palta: 25, limon: 3, hierbas: 2 }, "Suave"],
  ["s_medit", "salsa", "Mediterranean", { aceite: 10, limon: 5, hierbas: 1 }, "Suave"],
  ["s_yogur", "salsa", "Yogurt & Herbs", { yogur: 30, pepino: 10, hierbas: 2 }, "Suave"],
  ["s_sesame", "salsa", "Sesame", { tahini: 15, limon: 5 }, "Suave"],
  ["s_yellow", "salsa", "Peruvian Yellow", { aji: 20, limon: 4 }, "Suave, sin picante intenso"],
  ["s_tomato", "salsa", "Tomato Fresh", { tomate: 35, ajo: 1, hierbas: 2 }, "Suave"],
  ["s_oriental", "salsa", "Oriental", { jengibre: 2, ajo: 1, sesamo: 2, soya: 10 }, "Suave"],

  ["d_limonada", "bebida", "Limonada", { limon: 30 }],
  ["d_fruta", "bebida", "Agua de fruta", { fruta: 40 }],
  ["r_sandwich", "refrigerio", "Sándwich de pollo", { pan: 2, pollo: 50, lechuga: 10 }],
  ["r_wrap", "refrigerio", "Wrap de verduras", { tortilla: 1, zanahoria: 30, lechuga: 15 }],
  ["r_yogur", "refrigerio", "Yogur con frutas", { yogur: 150, fruta: 60 }],
  ["r_muffin", "refrigerio", "Muffin casero", { harina: 40, huevo: 0.5, leche: 20 }],
];

/** Dishes still on their way to the menu: how many of the six sign-offs they have. */
const IN_DEVELOPMENT: Record<string, number> = { a_semillas: 1, p_tofu: 3, p_hamb_lentejas: 5 };
/** Fictional cost of a portion, in céntimos, by kind (step 3). */
const COST: Record<string, number> = {
  base: 90,
  proteina: 380,
  verdura: 70,
  acompanamiento: 110,
  salsa: 60,
  bebida: 50,
  refrigerio: 260,
};

/** Signature dishes: whole lunches chosen in advance. Fictional examples. */
const COMBOS: [key: string, name: string, description: string, dishes: string[]][] = [
  [
    "casa",
    "Plato Honest",
    "Quinua, pollo a la plancha y palta molida",
    ["b_quinua", "p_pollo", "v_brocoli", "v_zanahoria", "a_palta", "s_green", "d_limonada"],
  ],
  [
    "andino",
    "Plato andino",
    "Quinua con lentejas guisadas y choclo",
    ["b_quinua", "p_lentejas", "v_betarraga", "a_choclo", "a_palta", "s_green", "d_limonada"],
  ],
  [
    "costa",
    "Plato de la costa",
    "Pescado al limón con arroz al cilantro",
    ["b_cilantro", "p_pescado_limon", "v_tomate", "a_palta", "s_yellow", "d_limonada"],
  ],
  [
    "mediterraneo",
    "Plato mediterráneo",
    "Pollo, arroz con hierbas y hummus",
    ["b_hierbas", "p_pollo_medit", "v_medit", "a_hummus", "s_medit", "d_limonada"],
  ],
  [
    "oriental",
    "Plato oriental",
    "Pollo y verduras salteadas con jengibre",
    ["b_oriental", "p_pollo_oriental", "v_salteadas", "s_oriental", "d_limonada"],
  ],
];

const THURSDAY = "2027-05-27";
const FRIDAY = "2027-05-28";
/**
 * [day, the day its orders close, its dishes]. Each day has the document's offer (§2): 3–4
 * bases with quinua every day, 2 animal proteins and 1–2 others, 4–6 vegetables, 3–4 sides
 * with mashed avocado every day, 3 sauces, and the 2 drinks and 4 snacks of EVERY_DAY.
 */
const EVERY_DAY = "b_quinua a_palta d_limonada d_fruta r_sandwich r_wrap r_yogur r_muffin";
const MENUS: [day: string, closes: string, dishes: string][] = [
  [
    THURSDAY,
    "2027-05-26",
    "b_hierbas b_curcuma b_integral p_pollo_medit p_res_guisada p_lentejas p_garbanzos v_medit v_brocoli v_betarraga v_zanahoria v_lechuga a_hummus a_choclo a_aceitunas s_medit s_green s_yogur",
  ],
  [
    FRIDAY,
    THURSDAY,
    "b_cilantro b_integral b_camote p_pollo p_pescado_limon p_lentejas p_frijol_negro v_brocoli v_zanahoria v_betarraga v_tomate v_lechuga a_hummus a_choclo a_aceitunas s_green s_yogur s_yellow",
  ],
  [
    "2027-05-31",
    FRIDAY,
    "b_hierbas b_integral b_papa p_pollo_medit p_res p_lentejas v_medit v_betarraga v_brocoli v_espinaca v_coliflor a_hummus a_choclo a_queso s_medit s_green s_tomato",
  ],
  [
    "2027-06-01",
    "2027-05-31",
    "b_oriental b_verduras b_pasta p_pollo p_pollo_oriental p_frijol_canario v_brocoli v_zanahoria v_salteadas v_lechuga v_repollo a_choclo a_camote a_aceitunas s_green s_oriental s_sesame",
  ],
  [
    "2027-06-02",
    "2027-06-01",
    "b_cilantro b_curcuma b_integral p_pollo p_pescado_limon p_garbanzos p_huevo v_tomate v_brocoli v_zanahoria v_zapallito v_pimientos a_hummus a_choclo a_aceitunas s_green s_yellow s_yogur",
  ],
];
/** Fictional prices, in céntimos. */
const PRICES = { lunch: 1400, snack: 600 };

const RESTRICTIONS = [
  { student: "valentina", guardian: "rosa_torres", allergens: ["sesamo"], confirmed: true },
  { student: "samuel", guardian: "familia_samuel", allergens: ["gluten"], confirmed: false },
];

export const HONEST_SEED_CONTENT = {
  INGREDIENTS,
  PRODUCTS,
  IN_DEVELOPMENT,
  COST,
  COMBOS,
  EVERY_DAY,
  MENUS,
  PRICES,
  RESTRICTIONS,
};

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
      ["description", "text"],
      ["created_at", "timestamptz"],
    ],
    PRODUCTS.map(([key, kind, name, , description]) => ({
      id: pid(key),
      kind,
      name,
      description: description ?? null,
      created_at: created,
    })),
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

  // One sign-off at a time: the table takes them only in order.
  for (const step of [1, 2, 3, 4, 5, 6])
    await insertRows(
      tx,
      "honest_recipe_steps",
      [
        ["recipe_id", "uuid"],
        ["step", "integer"],
        ["cost_cents", "integer"],
        ["portions", "integer"],
        ["recorded_by", "uuid"],
        ["recorded_at", "timestamptz"],
      ],
      PRODUCTS.filter(([key]) => step <= (IN_DEVELOPMENT[key] ?? 6)).map(([key, kind]) => ({
        recipe_id: rid(key),
        step,
        cost_cents: step === 3 ? COST[kind] : null,
        portions: step === 3 ? 20 : null,
        recorded_by: manager,
        recorded_at: limaInstant("2027-05-20", 9 + step),
      })),
    );
  await insertRows(
    tx,
    "honest_combos",
    [
      ["id", "uuid"],
      ["name", "text"],
      ["description", "text"],
      ["reviewed", "boolean"],
      ["created_at", "timestamptz"],
    ],
    COMBOS.map(([key, name, description]) => ({
      id: seedId(`honest:combo:${key}`),
      name,
      description,
      reviewed: true,
      created_at: created,
    })),
  );
  await insertRows(
    tx,
    "honest_combo_items",
    [
      ["combo_id", "uuid"],
      ["product_id", "uuid"],
    ],
    COMBOS.flatMap(([key, , , dishes]) =>
      dishes.map((d) => ({ combo_id: seedId(`honest:combo:${key}`), product_id: pid(d) })),
    ),
  );

  const onMenu = (dishes: string) => {
    const keys = `${EVERY_DAY} ${dishes}`.split(" ");
    return PRODUCTS.filter(([key]) => keys.includes(key));
  };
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
    MENUS.flatMap(([day, , dishes]) =>
      onMenu(dishes).map(([key]) => ({ menu_id: mid(day), product_id: pid(key) })),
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

async function seedOrders(tx: Tx, onMenu: (dishes: string) => typeof PRODUCTS): Promise<void> {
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
  for (const [day, closes, dishes] of MENUS.slice(0, 2)) {
    const menu = onMenu(dishes);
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
