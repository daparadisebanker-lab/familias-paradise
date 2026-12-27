import "server-only";

import { z } from "zod";

import { withActor, type Actor } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { limaInstant } from "@/lib/format";

import {
  ALLERGENS,
  LUNCH_KINDS,
  PRODUCT_KINDS,
  parseSoles,
  type Meal,
  type OrderStatus,
  type ProductKind,
} from "./rules";

/** Honest by Paradise for its own staff: the kitchen, the counter and the manager. */

type Raw = Record<string, unknown>;

export interface Menu {
  id: string;
  day: string;
  published: boolean;
  closesAt: Date;
  changesCloseAt: Date;
  lunchCents: number | null;
  snackCents: number | null;
  lunchLimit: number | null;
  snackLimit: number | null;
}

const MENU = `select id, day::text as day, status, orders_close_at, changes_close_at,
  lunch_price_cents, snack_price_cents, lunch_limit, snack_limit from public.honest_menus`;
interface MenuRow extends Raw {
  id: string;
  day: string;
  status: string;
  orders_close_at: Date | string;
  changes_close_at: Date | string;
  lunch_price_cents: number | null;
  snack_price_cents: number | null;
  lunch_limit: number | null;
  snack_limit: number | null;
}
const menuOf = (m: MenuRow): Menu => ({
  id: m.id,
  day: m.day,
  published: m.status === "publicado",
  closesAt: new Date(m.orders_close_at),
  changesCloseAt: new Date(m.changes_close_at),
  lunchCents: m.lunch_price_cents,
  snackCents: m.snack_price_cents,
  lunchLimit: m.lunch_limit,
  snackLimit: m.snack_limit,
});

/** Menus from a day on (and the last few before it, for the day switch). */
export async function loadMenus(actor: Actor, from: string): Promise<Menu[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<MenuRow>(
      `${MENU} where day >= $1::date - 7 order by day limit 40`,
      [from],
    );
    return rows.map(menuOf);
  });
}

/** The day asked for, else today's or the next published menu, else the last one. */
export function pickMenu(menus: Menu[], asked: string, today: string): Menu | null {
  const out = menus.filter((m) => m.published);
  return out.find((m) => m.day === asked) ?? out.find((m) => m.day >= today) ?? out.at(-1) ?? null;
}

export interface DayOrder {
  id: string;
  number: number;
  status: OrderStatus;
  student: string;
  section: string;
  stage: Stage;
  meal: Meal;
  lines: { kind: ProductKind; name: string }[];
  /** Null for distribution, which reads no health data. */
  allergens: string[] | null;
  notes: string[] | null;
  conflict: boolean | null;
}

export async function loadDayOrders(actor: Actor, menuId: string): Promise<DayOrder[]> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<{
      order_id: string;
      number: string | number;
      status: OrderStatus;
      student: string;
      section: string;
      stage: Stage;
      meal: Meal;
      lines: DayOrder["lines"] | null;
      allergens: string[] | null;
      notes: string[] | null;
      conflict: boolean | null;
    }>("select * from app.honest_day_orders($1)", [menuId]);
    return rows.map(({ order_id, ...r }) => ({
      ...r,
      id: order_id,
      number: Number(r.number),
      lines: r.lines ?? [],
    }));
  });
}

/** The orders the kitchen makes: paid, confirmed and free of conflicts, or further on. */
export const TO_MAKE: readonly OrderStatus[] = [
  "confirmado",
  "en_produccion",
  "preparado",
  "listo",
  "entregado",
  "no_entregado",
];
const held = (o: DayOrder) =>
  o.status === "pagado" || (o.status === "confirmado" && o.conflict === true);
export const isHeld = held;

export interface DishCount {
  kind: ProductKind;
  name: string;
  portions: number;
}

/** Portions per dish. Each order counts once: it is one row of `orders`. */
export function countDishes(orders: readonly DayOrder[]): DishCount[] {
  const by = new Map<string, DishCount>();
  for (const o of orders)
    for (const l of o.lines) {
      const key = `${l.kind}:${l.name}`;
      const c = by.get(key) ?? { ...l, portions: 0 };
      by.set(key, { ...c, portions: c.portions + 1 });
    }
  return [...by.values()].sort(
    (a, b) =>
      PRODUCT_KINDS.indexOf(a.kind) - PRODUCT_KINDS.indexOf(b.kind) ||
      b.portions - a.portions ||
      a.name.localeCompare(b.name, "es"),
  );
}

export interface IngredientTotal {
  name: string;
  unit: string;
  quantity: number;
}

/** Ingredients for these orders, from the recipe version each line was ordered with. */
export async function loadIngredientTotals(
  actor: Actor,
  orderIds: string[],
): Promise<IngredientTotal[]> {
  if (orderIds.length === 0) return [];
  return withActor(actor, async (tx) => {
    const rows = await tx.query<{ name: string; unit: string; quantity: string | number }>(
      `select g.name, g.unit, sum(i.quantity) as quantity
         from public.honest_order_lines l
         join public.honest_recipe_items i on i.recipe_id = l.recipe_id
         join public.honest_ingredients g on g.id = i.ingredient_id
        where l.order_id = any ($1::uuid[]) group by g.name, g.unit order by g.name`,
      [orderIds],
    );
    return rows.map((r) => ({ ...r, quantity: Number(r.quantity) }));
  });
}

export async function startProduction(actor: Actor, menuId: string, now: Date) {
  return withActor(actor, (tx) =>
    tx.one<{ started: number; held: number; unpaid: number }>(
      "select * from app.honest_start_production($1, $2)",
      [z.uuid().parse(menuId), now.toISOString()],
    ),
  );
}

export const STEPS = ["preparado", "listo", "entregado", "no_entregado"] as const;
export const advanceInput = z.object({
  orders: z.array(z.uuid()).min(1).max(600),
  to: z.enum(STEPS),
  reason: z.string().trim().max(200),
});
export async function advanceOrders(
  actor: Actor,
  input: z.infer<typeof advanceInput>,
  now: Date,
): Promise<number> {
  const d = advanceInput.parse(input);
  const row = await withActor(actor, (tx) =>
    tx.one<{ n: number }>("select app.honest_advance_orders($1::uuid[], $2, $3, $4) as n", [
      d.orders,
      d.to,
      d.reason,
      now.toISOString(),
    ]),
  );
  return row.n;
}

// ── One order (the manager) ─────────────────────────────────────────────────────────

export interface OrderDetail {
  id: string;
  number: number;
  menuId: string;
  day: string;
  meal: Meal;
  status: OrderStatus;
  totalCents: number;
  lines: { id: string; kind: ProductKind; name: string; productId: string }[];
  events: {
    from: OrderStatus | null;
    to: OrderStatus;
    reason: string | null;
    by: string;
    at: Date;
  }[];
}

export async function loadOrder(actor: Actor, id: string): Promise<OrderDetail | null> {
  if (!z.uuid().safeParse(id).success) return null;
  return withActor(actor, async (tx) => {
    const o = await tx.maybeOne<{
      id: string;
      number: string | number;
      menu_id: string;
      day: string;
      meal: Meal;
      status: OrderStatus;
      total_cents: number;
    }>(
      `select o.id, o.number, o.menu_id, m.day::text as day, o.meal, o.status, o.total_cents
         from public.honest_orders o join public.honest_menus m on m.id = o.menu_id where o.id = $1`,
      [id],
    );
    if (!o) return null;
    const lines = await tx.query<{
      id: string;
      kind: ProductKind;
      name: string;
      product_id: string;
    }>(
      "select id, kind, product_name as name, product_id from public.honest_order_lines where order_id = $1",
      [id],
    );
    const events = await tx.query<{
      from_status: OrderStatus | null;
      to_status: OrderStatus;
      reason: string | null;
      actor_kind: string;
      by: string | null;
      at: Date | string;
    }>(
      `select e.from_status, e.to_status, e.reason, e.actor_kind, s.display_name as by, e.at
         from public.honest_order_events e
         left join public.staff s on e.actor_kind = 'staff' and s.id = e.actor_id
        where e.order_id = $1 order by e.id`,
      [id],
    );
    const who = (kind: string, name: string | null) =>
      name ?? (kind === "guardian" ? "La familia" : kind === "staff" ? "Personal" : "Sistema");
    return {
      id: o.id,
      number: Number(o.number),
      menuId: o.menu_id,
      day: o.day,
      meal: o.meal,
      status: o.status,
      totalCents: o.total_cents,
      lines: lines
        .map((l) => ({ id: l.id, kind: l.kind, name: l.name, productId: l.product_id }))
        .sort((a, b) => PRODUCT_KINDS.indexOf(a.kind) - PRODUCT_KINDS.indexOf(b.kind)),
      events: events.map((e) => ({
        from: e.from_status,
        to: e.to_status,
        reason: e.reason,
        by: who(e.actor_kind, e.by),
        at: new Date(e.at),
      })),
    };
  });
}

export async function substituteLine(
  actor: Actor,
  input: { line: string; product: string; reason: string },
  now: Date,
) {
  await withActor(actor, (tx) =>
    tx.query("select app.honest_substitute_line($1, $2, $3, $4)", [
      z.uuid().parse(input.line),
      z.uuid().parse(input.product),
      input.reason,
      now.toISOString(),
    ]),
  );
}

// ── Payments (the manager) ──────────────────────────────────────────────────────────

export interface PaymentRow {
  id: string;
  number: number;
  amountCents: number;
  reference: string | null;
  refundDueCents: number;
  at: Date;
  orders: { number: number; day: string }[];
}
export interface PaymentsBoard {
  /** To be paid at the counter. */
  pending: PaymentRow[];
  /** Approved lately, newest first. */
  approved: PaymentRow[];
  /** Money received twice for the same order. */
  doubled: PaymentRow[];
  /** Orders cancelled after they were paid. */
  refunds: { id: string; number: number; day: string; cents: number; reason: string | null }[];
}

export async function loadPayments(actor: Actor): Promise<PaymentsBoard> {
  return withActor(actor, async (tx) => {
    const read = async (where: string) =>
      (
        await tx.query<{
          id: string;
          number: string | number;
          amount_cents: number;
          reference: string | null;
          refund_due_cents: number;
          at: Date | string;
          orders: PaymentRow["orders"] | null;
        }>(
          `select p.id, p.number, p.amount_cents, p.reference, p.refund_due_cents,
                  coalesce(p.settled_at, p.created_at) as at,
                  (select jsonb_agg(jsonb_build_object('number', o.number, 'day', m.day) order by o.number)
                     from public.honest_payment_orders po
                     join public.honest_orders o on o.id = po.order_id
                     join public.honest_menus m on m.id = o.menu_id
                    where po.payment_id = p.id) as orders
             from public.honest_payments p where ${where} limit 60`,
        )
      ).map((r) => ({
        id: r.id,
        number: Number(r.number),
        amountCents: r.amount_cents,
        reference: r.reference,
        refundDueCents: r.refund_due_cents,
        at: new Date(r.at),
        orders: r.orders ?? [],
      }));
    const refunds = await tx.query<{
      id: string;
      number: string | number;
      day: string;
      cents: number;
      reason: string | null;
    }>(
      `select o.id, o.number, m.day::text as day, o.total_cents as cents, o.status_reason as reason
         from public.honest_orders o join public.honest_menus m on m.id = o.menu_id
        where o.status = 'reembolso_pendiente' order by o.status_at`,
    );
    return {
      pending: await read("p.status = 'pendiente' and p.provider = 'manual' order by p.number"),
      approved: await read("p.status = 'aprobado' order by p.settled_at desc, p.number desc"),
      doubled: await read("p.status = 'aprobado' and p.refund_due_cents > 0 order by p.number"),
      refunds: refunds.map((r) => ({ ...r, number: Number(r.number) })),
    };
  });
}

export async function confirmPayment(
  actor: Actor,
  input: { payment: string; amountCents: number; reference: string },
  now: Date,
) {
  await withActor(actor, (tx) =>
    tx.query("select app.honest_settle_payment($1, true, $2, $3, $4)", [
      z.uuid().parse(input.payment),
      input.amountCents,
      input.reference,
      now.toISOString(),
    ]),
  );
}

export async function refundOrder(actor: Actor, order: string, reference: string, now: Date) {
  await withActor(actor, (tx) =>
    tx.query("select app.honest_refund_order($1, $2, $3)", [
      z.uuid().parse(order),
      reference,
      now.toISOString(),
    ]),
  );
}

// ── Catalogue (the manager writes, the kitchen reads) ───────────────────────────────

export interface Ingredient {
  id: string;
  name: string;
  unit: string;
  allergens: string[];
}
export interface Product {
  id: string;
  kind: ProductKind;
  name: string;
  description: string | null;
  active: boolean;
  /** The newest version written (0: none yet), its sign-offs and what they recorded. */
  version: number;
  recipeId: string | null;
  steps: RecipeStep[];
  /** What families are offered: the newest approved version. Null: not on any menu yet. */
  inForce: { version: number; allergens: string[] } | null;
  recipe: { ingredientId: string; name: string; unit: string; quantity: number }[];
  allergens: string[];
}

export interface RecipeStep {
  step: number;
  note: string | null;
  costCents: number | null;
  portions: number | null;
  by: string | null;
  at: Date;
}

export async function loadCatalogue(
  actor: Actor,
): Promise<{ ingredients: Ingredient[]; products: Product[] }> {
  return withActor(actor, async (tx) => {
    const ingredients = await tx.query<Ingredient & Raw>(
      "select id, name, unit, allergens from public.honest_ingredients order by name",
    );
    const products = await tx.query<{
      id: string;
      kind: ProductKind;
      name: string;
      description: string | null;
      active: boolean;
      version: number | null;
      recipe_id: string | null;
      items: { i: string; q: number }[] | null;
      steps:
        | {
            step: number;
            note: string | null;
            cost: number | null;
            portions: number | null;
            by: string | null;
            at: string;
          }[]
        | null;
      in_force: number | null;
      in_force_items: string[] | null;
    }>(
      `select p.id, p.kind, p.name, p.description, p.active, r.version, r.id as recipe_id,
              f.version as in_force,
              (select jsonb_agg(x.ingredient_id) from public.honest_recipe_items x
                where x.recipe_id = f.id) as in_force_items,
              (select jsonb_agg(jsonb_build_object('step', t.step, 'note', t.note,
                        'cost', t.cost_cents, 'portions', t.portions, 'by', s.display_name,
                        'at', t.recorded_at) order by t.step)
                 from public.honest_recipe_steps t left join public.staff s on s.id = t.recorded_by
                where t.recipe_id = r.id) as steps,
              (select jsonb_agg(jsonb_build_object('i', x.ingredient_id, 'q', x.quantity))
                 from public.honest_recipe_items x where x.recipe_id = r.id) as items
         from public.honest_products p
         left join lateral (select id, version from public.honest_recipes
                             where product_id = p.id order by version desc limit 1) r on true
         left join lateral (select v.id, v.version from public.honest_recipes v
                             join public.honest_recipe_steps t on t.recipe_id = v.id and t.step = 6
                            where v.product_id = p.id order by v.version desc limit 1) f on true
        order by p.name`,
    );
    const byId = new Map(ingredients.map((i) => [i.id, i]));
    return {
      ingredients,
      products: products.map((p) => {
        const recipe = (p.items ?? []).flatMap((x) => {
          const g = byId.get(x.i);
          return g
            ? [{ ingredientId: g.id, name: g.name, unit: g.unit, quantity: Number(x.q) }]
            : [];
        });
        return {
          id: p.id,
          kind: p.kind,
          name: p.name,
          description: p.description,
          active: p.active,
          version: p.version ?? 0,
          recipeId: p.recipe_id,
          steps: (p.steps ?? []).map((t) => ({
            step: t.step,
            note: t.note,
            costCents: t.cost,
            portions: t.portions,
            by: t.by,
            at: new Date(t.at),
          })),
          inForce: p.in_force
            ? {
                version: p.in_force,
                allergens: ALLERGENS.filter((a) =>
                  (p.in_force_items ?? []).some((i) => byId.get(i)?.allergens.includes(a)),
                ),
              }
            : null,
          recipe: recipe.sort((a, b) => a.name.localeCompare(b.name, "es")),
          allergens: ALLERGENS.filter((a) =>
            recipe.some((r) => byId.get(r.ingredientId)!.allergens.includes(a)),
          ),
        };
      }),
    };
  });
}

const name = z.string().trim().min(2).max(60);
const allergens = z.array(z.enum(ALLERGENS));
export const ingredientInput = z.object({
  id: z.uuid().optional(),
  name,
  unit: z.enum(["g", "ml", "unidad"]),
  allergens,
});
export async function saveIngredient(actor: Actor, input: z.infer<typeof ingredientInput>) {
  const d = ingredientInput.parse(input);
  await withActor(actor, async (tx) => {
    // The unit stays: recipes already count in it.
    if (d.id)
      await tx.query(
        "update public.honest_ingredients set name = $2, allergens = $3::text[] where id = $1",
        [d.id, d.name, d.allergens],
      );
    else
      await tx.query(
        "insert into public.honest_ingredients (name, unit, allergens) values ($1, $2, $3::text[])",
        [d.name, d.unit, d.allergens],
      );
  });
}

export const productInput = z.object({
  kind: z.enum(PRODUCT_KINDS),
  name,
  description: z.string().trim().max(160),
});
export async function createProduct(
  actor: Actor,
  input: z.infer<typeof productInput>,
): Promise<string> {
  const d = productInput.parse(input);
  const row = await withActor(actor, (tx) =>
    tx.one<{ id: string }>(
      "insert into public.honest_products (kind, name, description) values ($1, $2, nullif($3, '')) returning id",
      [d.kind, d.name, d.description],
    ),
  );
  return row.id;
}

export async function setProductActive(actor: Actor, id: string, active: boolean) {
  await withActor(actor, (tx) =>
    tx.query("update public.honest_products set active = $2 where id = $1", [
      z.uuid().parse(id),
      active,
    ]),
  );
}

export const recipeInput = z.object({
  product: z.uuid(),
  items: z
    .array(z.object({ ingredient_id: z.uuid(), quantity: z.number().positive().max(99_999) }))
    .max(60),
});
export async function publishRecipe(actor: Actor, input: z.infer<typeof recipeInput>, now: Date) {
  const d = recipeInput.parse(input);
  await withActor(actor, (tx) =>
    tx.query("select app.honest_publish_recipe($1, $2::jsonb, $3)", [
      d.product,
      JSON.stringify(d.items),
      now.toISOString(),
    ]),
  );
}

export const stepInput = z.object({
  recipe: z.uuid(),
  step: z.coerce.number().int().min(1).max(6),
  note: z.string().trim().max(200),
  cost: z.string().transform((v) => parseSoles(v)),
  portions: z.string().transform((v) => (/^\d{1,4}$/.test(v) ? Number(v) : null)),
});
/** One sign-off of the recipe's process; the sixth puts that version in force. */
export async function recordStep(actor: Actor, input: z.input<typeof stepInput>, now: Date) {
  const d = stepInput.parse(input);
  await withActor(actor, (tx) =>
    tx.query("select app.honest_record_step($1, $2, $3, $4, $5, $6)", [
      d.recipe,
      d.step,
      d.note,
      d.cost,
      d.portions,
      now.toISOString(),
    ]),
  );
}

// ── Signature dishes (the manager) ──────────────────────────────────────────────────

export interface StaffCombo {
  id: string;
  name: string;
  description: string | null;
  reviewed: boolean;
  products: string[];
}

export async function loadCombos(actor: Actor): Promise<StaffCombo[]> {
  return withActor(actor, (tx) =>
    tx.query<StaffCombo & Raw>(
      `select c.id, c.name, c.description, c.reviewed,
              (select array_agg(i.product_id) from public.honest_combo_items i
                where i.combo_id = c.id) as products
         from public.honest_combos c order by c.name`,
    ),
  );
}

export const comboInput = z.object({
  id: z.uuid().nullable(),
  name,
  description: z.string().trim().max(160),
  products: z.array(z.uuid()).max(12),
  reviewed: z.boolean(),
});
export async function saveCombo(actor: Actor, input: z.infer<typeof comboInput>, now: Date) {
  const d = comboInput.parse(input);
  await withActor(actor, (tx) =>
    tx.query("select app.honest_save_combo($1, $2, $3, $4::uuid[], $5, $6)", [
      d.id,
      d.name,
      d.description,
      d.products,
      d.reviewed,
      now.toISOString(),
    ]),
  );
}

// ── Menus (the manager) ─────────────────────────────────────────────────────────────

const soles = z.string().transform((v, ctx) => {
  if (v.trim() === "") return null;
  const cents = parseSoles(v);
  if (!cents) {
    ctx.addIssue({ code: "custom", message: "price" });
    return z.NEVER;
  }
  return cents;
});
const limit = z
  .string()
  .trim()
  .regex(/^\d{0,4}$/)
  .transform((v) => (Number(v) > 0 ? Number(v) : null));
export const menuInput = z.object({
  day: z.iso.date(),
  closeDay: z.iso.date(),
  closeTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  lunch: soles,
  snack: soles,
  lunchLimit: limit,
  snackLimit: limit,
});

/** A new draft menu, with the dishes of the last menu made so the week is quick to plan. */
export async function createMenu(
  actor: Actor,
  input: z.input<typeof menuInput>,
  now: Date,
): Promise<string> {
  const d = menuInput.parse(input);
  const [h, m] = d.closeTime.split(":").map(Number) as [number, number];
  const closes = limaInstant(d.closeDay, h, m).toISOString();
  return withActor(actor, async (tx) => {
    const last = await tx.maybeOne<{ id: string }>(
      "select id from public.honest_menus order by day desc limit 1",
    );
    const row = await tx.one<{ id: string }>(
      `insert into public.honest_menus (day, orders_close_at, changes_close_at, lunch_price_cents,
                                        snack_price_cents, lunch_limit, snack_limit, created_by, created_at)
       values ($1, $2, $2, $3, $4, $5, $6, auth.uid(), $7) returning id`,
      [d.day, closes, d.lunch, d.snack, d.lunchLimit, d.snackLimit, now.toISOString()],
    );
    if (last)
      await tx.query(
        `insert into public.honest_menu_items (menu_id, product_id)
         select $1, i.product_id from public.honest_menu_items i
           join public.honest_products p on p.id = i.product_id and p.active
          where i.menu_id = $2`,
        [row.id, last.id],
      );
    return row.id;
  });
}

export async function loadMenu(
  actor: Actor,
  id: string,
): Promise<{ menu: Menu; items: Map<string, { soldOut: boolean }> } | null> {
  if (!z.uuid().safeParse(id).success) return null;
  return withActor(actor, async (tx) => {
    const m = await tx.maybeOne<MenuRow>(`${MENU} where id = $1`, [id]);
    if (!m) return null;
    const items = await tx.query<{ product_id: string; sold_out: boolean }>(
      "select product_id, sold_out from public.honest_menu_items where menu_id = $1",
      [id],
    );
    return {
      menu: menuOf(m),
      items: new Map(items.map((i) => [i.product_id, { soldOut: i.sold_out }])),
    };
  });
}

/** The dishes of a draft menu; with `publish`, families see it from now on. */
export async function saveMenuItems(
  actor: Actor,
  menuId: string,
  products: string[],
  publish: boolean,
) {
  const id = z.uuid().parse(menuId);
  const ids = z.array(z.uuid()).max(200).parse(products);
  await withActor(actor, async (tx) => {
    await tx.query(
      "delete from public.honest_menu_items where menu_id = $1 and not (product_id = any ($2::uuid[]))",
      [id, ids],
    );
    await tx.query(
      `insert into public.honest_menu_items (menu_id, product_id)
       select $1, x from unnest($2::uuid[]) x on conflict do nothing`,
      [id, ids],
    );
    if (publish)
      await tx.query("update public.honest_menus set status = 'publicado' where id = $1", [id]);
  });
}

export async function setSoldOut(actor: Actor, menuId: string, product: string, soldOut: boolean) {
  await withActor(actor, (tx) =>
    tx.query(
      "update public.honest_menu_items set sold_out = $3 where menu_id = $1 and product_id = $2",
      [z.uuid().parse(menuId), z.uuid().parse(product), soldOut],
    ),
  );
}

export const kindsOf = (meal: Meal): readonly ProductKind[] =>
  meal === "almuerzo" ? LUNCH_KINDS : ["refrigerio"];

// ── Restrictions (the school's office) ──────────────────────────────────────────────

export interface RestrictionRow {
  id: string;
  student: string;
  section: string;
  guardian: string;
  allergens: string[];
  note: string | null;
  at: Date;
  /** What is confirmed today, to compare with. */
  confirmed: string[] | null;
}

export async function loadRestrictions(
  actor: Actor,
): Promise<{ pending: RestrictionRow[]; confirmed: RestrictionRow[] }> {
  return withActor(actor, async (tx) => {
    const rows = await tx.query<{
      id: string;
      status: string;
      student_id: string;
      student: string;
      section: string;
      guardian: string;
      allergens: string[];
      note: string | null;
      declared_at: Date | string;
    }>(
      `select r.id, r.status, r.student_id, st.first_name || ' ' || st.last_name as student,
              s.name as section, g.full_name as guardian, r.allergens, r.note, r.declared_at
         from public.honest_restrictions r
         join public.students st on st.id = r.student_id
         join public.sections s on s.id = st.section_id
         join public.guardians g on g.id = r.declared_by
        where r.status in ('pendiente', 'validada') order by r.declared_at`,
    );
    const now = new Map(
      rows.filter((r) => r.status === "validada").map((r) => [r.student_id, r.allergens]),
    );
    const out = (status: string) =>
      rows
        .filter((r) => r.status === status)
        .map((r) => ({
          id: r.id,
          student: r.student,
          section: r.section,
          guardian: r.guardian,
          allergens: r.allergens,
          note: r.note,
          at: new Date(r.declared_at),
          confirmed: now.get(r.student_id) ?? null,
        }));
    return { pending: out("pendiente"), confirmed: out("validada") };
  });
}

export async function reviewRestriction(
  actor: Actor,
  input: { id: string; confirm: boolean; note: string },
  now: Date,
) {
  await withActor(actor, (tx) =>
    tx.query("select app.honest_review_restriction($1, $2, $3, $4)", [
      z.uuid().parse(input.id),
      input.confirm,
      input.note,
      now.toISOString(),
    ]),
  );
}
