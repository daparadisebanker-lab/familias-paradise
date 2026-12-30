/**
 * Honest by Paradise: names and rules shared by the server and the browser. The database
 * decides (supabase/migrations/1101–1103); this file only names things and lets a form say
 * what is missing before it is sent. tests/honest/rules.test.ts compares the two.
 */
export const PRODUCT_KINDS = [
  "base",
  "proteina",
  "verdura",
  "acompanamiento",
  "salsa",
  "bebida",
  "refrigerio",
] as const;
export type ProductKind = (typeof PRODUCT_KINDS)[number];
export const isKind = (v: unknown): v is ProductKind =>
  (PRODUCT_KINDS as readonly unknown[]).includes(v);

export const KIND_LABEL: Record<ProductKind, string> = {
  base: "Base",
  proteina: "Proteína",
  verdura: "Verduras",
  acompanamiento: "Acompañamientos",
  salsa: "Salsa",
  bebida: "Bebida",
  refrigerio: "Refrigerio",
};

/** How many of each kind an order takes (the lunch's kinds, then the snack's). */
export const CHOICES: Record<ProductKind, { min: number; max: number }> = {
  base: { min: 1, max: 1 },
  proteina: { min: 1, max: 1 },
  verdura: { min: 1, max: 3 },
  acompanamiento: { min: 0, max: 2 },
  salsa: { min: 0, max: 1 },
  bebida: { min: 0, max: 1 },
  refrigerio: { min: 1, max: 1 },
};

/** How many dishes of each kind a day offers (project document N.º 04, §2): a guide, not a rule. */
export const DAILY_OFFER: Record<ProductKind, string> = {
  base: "3 a 4",
  proteina: "2 de origen animal y 1 a 2 vegetales u otras",
  verdura: "4 a 6",
  acompanamiento: "3 a 4",
  salsa: "3",
  bebida: "2",
  refrigerio: "4 a 6",
};

/**
 * A recipe's way to the menu: six sign-offs in this order (app.honest_record_step), then the
 * kitchen makes it. Only a version with all six is offered.
 */
export const RECIPE_STEPS = [
  { who: "Nutricionista", what: "Establece los criterios nutricionales" },
  { who: "Chef", what: "Desarrolla la receta, el sabor y la presentación" },
  { who: "Administración", what: "Calcula el costo y el rendimiento" },
  { who: "Equipo gastronómico", what: "Realiza pruebas y degustaciones" },
  { who: "Nutricionista", what: "Valida la composición final" },
  { who: "Gerencia", what: "Aprueba la incorporación a la carta" },
] as const;
export const COST_STEP = 3;

export const MEALS = ["almuerzo", "refrigerio"] as const;
/** One order is one meal of one day. */
export type Meal = (typeof MEALS)[number];
export const isMeal = (v: unknown): v is Meal => (MEALS as readonly unknown[]).includes(v);
export const MEAL_LABEL: Record<Meal, string> = { almuerzo: "Almuerzo", refrigerio: "Refrigerio" };
export const LUNCH_KINDS = PRODUCT_KINDS.filter((k) => k !== "refrigerio");

export const ALLERGENS = [
  "gluten",
  "leche",
  "huevo",
  "mani",
  "frutos_secos",
  "soya",
  "pescado",
  "crustaceos",
  "moluscos",
  "sesamo",
  "mostaza",
  "apio",
  "sulfitos",
] as const;
export type Allergen = (typeof ALLERGENS)[number];
export const ALLERGEN_LABEL: Record<Allergen, string> = {
  gluten: "Gluten",
  leche: "Leche",
  huevo: "Huevo",
  mani: "Maní",
  frutos_secos: "Frutos secos",
  soya: "Soya",
  pescado: "Pescado",
  crustaceos: "Crustáceos",
  moluscos: "Moluscos",
  sesamo: "Sésamo",
  mostaza: "Mostaza",
  apio: "Apio",
  sulfitos: "Sulfitos",
};
export const allergenList = (codes: readonly string[]) =>
  codes.map((c) => ALLERGEN_LABEL[c as Allergen] ?? c).join(", ");

/** The notice a guardian accepts with a restriction. A draft until counsel approves it (L-09). */
export const RESTRICTION_NOTICE_VERSION = "0.1";

/** Same as app.honest_next_statuses. */
export const ORDER_TRANSITIONS = {
  pendiente_pago: ["pagado", "confirmado", "cancelado"],
  pagado: ["confirmado", "reembolso_pendiente"],
  confirmado: ["en_produccion", "reembolso_pendiente"],
  en_produccion: ["preparado", "reembolso_pendiente"],
  preparado: ["listo", "reembolso_pendiente"],
  listo: ["entregado", "no_entregado"],
  entregado: [],
  no_entregado: ["entregado", "reembolso_pendiente"],
  cancelado: ["reembolso_pendiente"],
  reembolso_pendiente: ["reembolsado"],
  reembolsado: [],
} as const satisfies Record<string, readonly string[]>;
export type OrderStatus = keyof typeof ORDER_TRANSITIONS;

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pendiente_pago: "Falta pagar",
  pagado: "Pagado, en revisión",
  confirmado: "Confirmado",
  en_produccion: "En producción",
  preparado: "Preparado",
  listo: "Listo para entregar",
  entregado: "Entregado",
  no_entregado: "No entregado",
  cancelado: "Cancelado",
  reembolso_pendiente: "Reembolso pendiente",
  reembolsado: "Reembolsado",
};

/** «S/ 14.00» from whole céntimos. */
export const formatSoles = (cents: number) =>
  `S/\u00a0${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

/** «14», «14.5» or «14.50» soles to céntimos; null when it is not a price. */
export function parseSoles(text: string): number | null {
  const m = /^(\d{1,4})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0) : null;
}

/** 1250 g → «1.25 kg»; 30 ml → «30 ml»; 12 unidad → «12 unidades». */
export function formatQuantity(quantity: number, unit: string): string {
  const n = (v: number) => String(Math.round(v * 100) / 100);
  if (unit === "g" && quantity >= 1000) return `${n(quantity / 1000)}\u00a0kg`;
  if (unit === "ml" && quantity >= 1000) return `${n(quantity / 1000)}\u00a0l`;
  if (unit === "unidad") return `${n(quantity)}\u00a0${quantity === 1 ? "unidad" : "unidades"}`;
  return `${n(quantity)}\u00a0${unit}`;
}

const ARTICLE: Partial<Record<ProductKind, string>> = {
  base: "una base",
  proteina: "una proteína",
  verdura: "al menos una verdura",
  refrigerio: "un refrigerio",
};

/** What is still missing in a meal's choice, in Spanish; null when it can be ordered. */
export function missingChoice(meal: Meal, chosen: readonly ProductKind[]): string | null {
  const kinds: readonly ProductKind[] = meal === "almuerzo" ? LUNCH_KINDS : ["refrigerio"];
  for (const k of kinds) {
    const n = chosen.filter((c) => c === k).length;
    if (n < CHOICES[k].min) return `Elija ${ARTICLE[k]}.`;
    if (n > CHOICES[k].max)
      return k === "verdura"
        ? "Elija hasta tres verduras."
        : k === "acompanamiento"
          ? "Elija hasta dos acompañamientos."
          : `Elija una sola opción de ${KIND_LABEL[k].toLowerCase()}.`;
  }
  return null;
}
