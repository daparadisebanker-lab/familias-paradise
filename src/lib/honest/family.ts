import "server-only";

import { z } from "zod";

import { asSystem, withActor, type Actor, type Tx } from "@/lib/db";
import type { Stage } from "@/lib/domain/enums";
import { isDemo } from "@/lib/env";
import { limaDateKey } from "@/lib/format";

import {
  ALLERGENS,
  RESTRICTION_NOTICE_VERSION,
  type Meal,
  type OrderStatus,
  type ProductKind,
} from "./rules";

/**
 * Honest by Paradise for a family (docs/HONEST.md). Every read runs as the guardian, so
 * row-level security decides which child it is about; every write is a database function
 * that checks it again.
 */

export interface LunchChild {
  id: string;
  firstName: string;
  section: string;
  stage: Stage;
}

/** The guardian's verified children, eldest family order as on Inicio. */
export async function loadLunchChildren(actor: Actor): Promise<LunchChild[]> {
  return withActor(actor, (tx) =>
    tx.query<
      { id: string; firstName: string; section: string; stage: Stage } & Record<string, unknown>
    >(
      `select st.id, st.first_name as "firstName", s.name as section, s.stage
         from public.students st join public.sections s on s.id = st.section_id
        where st.id in (select app.my_student_ids()) and st.active
        order by st.birth_date, st.first_name`,
    ),
  );
}

export interface FamilyOrder {
  id: string;
  number: number;
  studentId: string;
  menuId: string;
  day: string;
  meal: Meal;
  status: OrderStatus;
  reason: string | null;
  totalCents: number;
  lines: { kind: ProductKind; name: string }[];
  /** A restriction declared for the child touches what was ordered. */
  conflict: boolean;
  /** The family may still cancel it. */
  canCancel: boolean;
  /** It waits for its payment and can still be paid. */
  canPay: boolean;
}

export interface FamilyMenu {
  id: string;
  day: string;
  closesAt: Date;
  open: boolean;
  lunchCents: number | null;
  snackCents: number | null;
}

const LIVE = `o.status not in ('cancelado', 'reembolso_pendiente', 'reembolsado')`;

async function orders(tx: Tx, students: string[], now: Date, where: string, params: unknown[]) {
  if (students.length === 0) return [];
  const rows = await tx.query<{
    id: string;
    number: string | number;
    student_id: string;
    menu_id: string;
    day: string;
    meal: Meal;
    status: OrderStatus;
    status_reason: string | null;
    total_cents: number;
    orders_close_at: Date | string;
    changes_close_at: Date | string;
    lines: { kind: ProductKind; name: string }[] | null;
  }>(
    `select o.id, o.number, o.student_id, o.menu_id, m.day::text as day, o.meal, o.status,
            o.status_reason, o.total_cents, m.orders_close_at, m.changes_close_at,
            (select jsonb_agg(jsonb_build_object('kind', l.kind, 'name', l.product_name)
                              order by array_position(array['base', 'proteina', 'verdura',
                                'acompanamiento', 'salsa', 'bebida', 'refrigerio'], l.kind),
                                l.product_name)
               from public.honest_order_lines l where l.order_id = o.id) as lines
       from public.honest_orders o join public.honest_menus m on m.id = o.menu_id
      where o.student_id = any ($1::uuid[]) and ${where}
      order by m.day, o.meal, o.number`,
    [students, ...params],
  );
  const conflicts = new Set<string>();
  for (const id of new Set(rows.map((r) => r.student_id)))
    for (const c of await tx.query<{ id: string }>(
      "select c as id from app.honest_conflicting_orders($1) c",
      [id],
    ))
      conflicts.add(c.id);
  return rows.map((r): FamilyOrder => ({
    id: r.id,
    number: Number(r.number),
    studentId: r.student_id,
    menuId: r.menu_id,
    day: r.day,
    meal: r.meal,
    status: r.status,
    reason: r.status_reason,
    totalCents: r.total_cents,
    lines: r.lines ?? [],
    conflict: conflicts.has(r.id),
    canCancel:
      ["pendiente_pago", "pagado", "confirmado"].includes(r.status) &&
      now < new Date(r.changes_close_at),
    canPay:
      r.status === "pendiente_pago" && now < new Date(r.orders_close_at) && !conflicts.has(r.id),
  }));
}

const menuOf = (
  m: {
    id: string;
    day: string;
    orders_close_at: Date | string;
    lunch_price_cents: number | null;
    snack_price_cents: number | null;
  },
  now: Date,
): FamilyMenu => ({
  id: m.id,
  day: m.day,
  closesAt: new Date(m.orders_close_at),
  open: now < new Date(m.orders_close_at),
  lunchCents: m.lunch_price_cents,
  snackCents: m.snack_price_cents,
});

const MENU = `select id, day::text as day, orders_close_at, lunch_price_cents, snack_price_cents
                from public.honest_menus`;

export interface LunchHome {
  menus: FamilyMenu[];
  /** This child's live orders from today on. */
  orders: FamilyOrder[];
  /** Every child's order that can be paid now (one payment covers them all). */
  payable: FamilyOrder[];
  /** Cancelled and paid: money the school owes back. */
  refunds: FamilyOrder[];
  restriction: RestrictionState;
}

export async function loadLunchHome(
  actor: Actor,
  children: LunchChild[],
  studentId: string,
  now: Date,
): Promise<LunchHome> {
  const today = limaDateKey(now);
  return withActor(actor, async (tx) => {
    const menus = await tx.query<Parameters<typeof menuOf>[0] & Record<string, unknown>>(
      `${MENU} where status = 'publicado' and day >= $1::date order by day limit 20`,
      [today],
    );
    const all = await orders(
      tx,
      children.map((c) => c.id),
      now,
      `((m.day >= $2::date and ${LIVE}) or o.status = 'reembolso_pendiente')`,
      [today],
    );
    return {
      menus: menus.map((m) => menuOf(m, now)),
      orders: all.filter((o) => o.studentId === studentId && o.status !== "reembolso_pendiente"),
      payable: all.filter((o) => o.canPay),
      refunds: all.filter((o) => o.studentId === studentId && o.status === "reembolso_pendiente"),
      restriction: await restrictionState(tx, studentId),
    };
  });
}

export interface MenuProduct {
  id: string;
  kind: ProductKind;
  name: string;
  description: string | null;
  soldOut: boolean;
  allergens: string[];
  ingredients: string[];
}

/** A signature dish («plato de autor») that can be ordered whole from a menu. */
export interface Combo {
  id: string;
  name: string;
  description: string | null;
  products: string[];
}

async function menuOffer(
  tx: Tx,
  menuId: string,
): Promise<{ products: MenuProduct[]; combos: Combo[] }> {
  const products = await tx.query<{
    product_id: string;
    kind: ProductKind;
    name: string;
    description: string | null;
    sold_out: boolean;
    allergens: string[];
    ingredients: string[];
  }>("select * from app.honest_menu_products($1)", [menuId]);
  return {
    products: products.map((p) => ({
      id: p.product_id,
      kind: p.kind,
      name: p.name,
      description: p.description,
      soldOut: p.sold_out,
      allergens: p.allergens,
      ingredients: p.ingredients,
    })),
    combos: await tx.query<Combo & Record<string, unknown>>(
      "select combo_id as id, name, description, products from app.honest_menu_combos($1)",
      [menuId],
    ),
  };
}

export interface LunchDay {
  menu: FamilyMenu;
  products: MenuProduct[];
  combos: Combo[];
  /** Live orders for the day, at most one per meal. */
  orders: FamilyOrder[];
  /** What the child is protected from now. */
  avoid: string[];
}

export async function loadLunchDay(
  actor: Actor,
  studentId: string,
  day: string,
  now: Date,
): Promise<LunchDay | null> {
  if (!z.iso.date().safeParse(day).success) return null;
  return withActor(actor, async (tx) => {
    const menu = await tx.maybeOne<Parameters<typeof menuOf>[0] & Record<string, unknown>>(
      `${MENU} where status = 'publicado' and day = $1::date`,
      [day],
    );
    if (!menu) return null;
    return {
      menu: menuOf(menu, now),
      ...(await menuOffer(tx, menu.id)),
      orders: await orders(tx, [studentId], now, `o.menu_id = $2 and ${LIVE}`, [menu.id]),
      avoid: (await restrictionState(tx, studentId)).avoid,
    };
  });
}

/** The open days ahead, to order a whole week at once. */
export async function loadLunchWeek(
  actor: Actor,
  studentId: string,
  now: Date,
): Promise<LunchDay[]> {
  return withActor(actor, async (tx) => {
    const menus = await tx.query<Parameters<typeof menuOf>[0] & Record<string, unknown>>(
      `${MENU} where status = 'publicado' and orders_close_at > $1 order by day limit 5`,
      [now.toISOString()],
    );
    const avoid = (await restrictionState(tx, studentId)).avoid;
    const live = await orders(tx, [studentId], now, `o.menu_id = any ($2::uuid[]) and ${LIVE}`, [
      menus.map((m) => m.id),
    ]);
    const days: LunchDay[] = [];
    for (const m of menus)
      days.push({
        menu: menuOf(m, now),
        ...(await menuOffer(tx, m.id)),
        orders: live.filter((o) => o.menuId === m.id),
        avoid,
      });
    return days;
  });
}

// ── Restrictions ────────────────────────────────────────────────────────────────────

export interface RestrictionState {
  /** Confirmed plus everything still waiting for the school: what orders are checked against. */
  avoid: string[];
  /** The latest statement the family made that still counts (null: none). */
  latest: { allergens: string[]; note: string | null; at: Date; pending: boolean } | null;
  /** The last statement was refused by the school, with its reason. */
  refused: string | null;
}

async function restrictionState(tx: Tx, studentId: string): Promise<RestrictionState> {
  const rows = await tx.query<{
    allergens: string[];
    note: string | null;
    declared_at: Date | string;
    status: string;
    review_note: string | null;
  }>(
    `select allergens, note, declared_at, status, review_note from public.honest_restrictions
      where student_id = $1 and status <> 'reemplazada' order by declared_at desc, id`,
    [studentId],
  );
  const live = rows.filter((r) => r.status !== "rechazada");
  const top = live[0];
  return {
    avoid: ALLERGENS.filter((a) => live.some((r) => r.allergens.includes(a))),
    latest: top
      ? {
          allergens: top.allergens,
          note: top.note,
          at: new Date(top.declared_at),
          pending: top.status === "pendiente",
        }
      : null,
    refused: rows[0]?.status === "rechazada" ? rows[0].review_note : null,
  };
}

export const loadRestriction = (actor: Actor, studentId: string) =>
  withActor(actor, (tx) => restrictionState(tx, studentId));

export const restrictionInput = z.object({
  studentId: z.uuid(),
  allergens: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length),
  note: z.string().trim().max(200),
  accepted: z.literal(true),
});

export async function declareRestriction(
  actor: Actor,
  input: z.infer<typeof restrictionInput>,
  now: Date,
): Promise<void> {
  const d = restrictionInput.parse(input);
  await withActor(actor, (tx) =>
    tx.query("select app.honest_declare_restriction($1, $2::text[], $3, $4, $5)", [
      d.studentId,
      d.allergens,
      d.note,
      RESTRICTION_NOTICE_VERSION,
      now.toISOString(),
    ]),
  );
}

// ── Orders and payments ─────────────────────────────────────────────────────────────

export const orderInput = z.object({
  studentId: z.uuid(),
  menuId: z.uuid(),
  lunch: z.array(z.uuid()).max(12),
  snack: z.array(z.uuid()).max(3),
});

/** One order per meal chosen; both are placed or neither is. */
export async function placeOrders(
  actor: Actor,
  input: z.infer<typeof orderInput>,
  now: Date,
): Promise<void> {
  const d = orderInput.parse(input);
  const meals = [d.lunch, d.snack].filter((m) => m.length > 0);
  if (meals.length === 0) throw new Error("honest_choice_invalid: vacío");
  await withActor(actor, async (tx) => {
    for (const products of meals)
      await tx.query("select app.honest_place_order($1, $2, $3::uuid[], $4)", [
        d.studentId,
        d.menuId,
        products,
        now.toISOString(),
      ]);
  });
}

export const weekInput = z.object({
  studentId: z.uuid(),
  days: z
    .array(z.object({ menuId: z.uuid(), combo: z.uuid().nullable(), snack: z.uuid().nullable() }))
    .min(1)
    .max(5),
});

/** A signature dish, a snack or both for several days: every order is placed or none is. */
export async function placeWeek(
  actor: Actor,
  input: z.infer<typeof weekInput>,
  now: Date,
): Promise<void> {
  const d = weekInput.parse(input);
  await withActor(actor, async (tx) => {
    for (const day of d.days) {
      const meals: string[][] = [];
      if (day.combo) {
        // The dishes come from the menu, never from the form.
        const combo = await tx.maybeOne<{ products: string[] }>(
          "select products from app.honest_menu_combos($1) where combo_id = $2",
          [day.menuId, day.combo],
        );
        if (!combo) throw new Error("honest_product_unavailable");
        meals.push(combo.products);
      }
      if (day.snack) meals.push([day.snack]);
      for (const products of meals)
        await tx.query("select app.honest_place_order($1, $2, $3::uuid[], $4)", [
          d.studentId,
          day.menuId,
          products,
          now.toISOString(),
        ]);
    }
  });
}

export async function cancelOrder(actor: Actor, orderId: string, now: Date, reason = "") {
  await withActor(actor, (tx) =>
    tx.query("select app.honest_cancel_order($1, $2, $3)", [
      z.uuid().parse(orderId),
      reason,
      now.toISOString(),
    ]),
  );
}

/**
 * How families pay (docs/HONEST.md, open decision). Until the school signs with a gateway:
 * at the counter, with the payment's number. In demo mode a stand-in for the gateway, which
 * outside demo mode does not exist.
 */
export const paymentProvider = () => (isDemo() ? "demo" : "manual");

export async function startPayment(actor: Actor, orderIds: string[], now: Date): Promise<string> {
  const ids = z.array(z.uuid()).min(1).max(40).parse(orderIds);
  const row = await withActor(actor, (tx) =>
    tx.one<{ id: string }>("select app.honest_start_payment($1::uuid[], $2, $3) as id", [
      ids,
      paymentProvider(),
      now.toISOString(),
    ]),
  );
  return row.id;
}

export interface FamilyPayment {
  id: string;
  number: number;
  provider: "manual" | "demo";
  status: "pendiente" | "aprobado" | "rechazado" | "anulado";
  amountCents: number;
  settledAt: Date | null;
  orders: { id: string; number: number; day: string; meal: Meal; student: string; cents: number }[];
}

export async function loadPayment(actor: Actor, id: string): Promise<FamilyPayment | null> {
  if (!z.uuid().safeParse(id).success) return null;
  return withActor(actor, async (tx) => {
    const p = await tx.maybeOne<{
      id: string;
      number: string | number;
      provider: "manual" | "demo";
      status: FamilyPayment["status"];
      amount_cents: number;
      settled_at: Date | string | null;
    }>(
      "select id, number, provider, status, amount_cents, settled_at from public.honest_payments where id = $1",
      [id],
    );
    if (!p) return null;
    const rows = await tx.query<{
      id: string;
      number: string | number;
      day: string;
      meal: Meal;
      student: string;
      cents: number;
    }>(
      `select o.id, o.number, m.day::text as day, o.meal, st.first_name as student,
              po.amount_cents as cents
         from public.honest_payment_orders po
         join public.honest_orders o on o.id = po.order_id
         join public.honest_menus m on m.id = o.menu_id
         join public.students st on st.id = o.student_id
        where po.payment_id = $1 order by m.day, st.first_name, o.meal`,
      [id],
    );
    return {
      id: p.id,
      number: Number(p.number),
      provider: p.provider,
      status: p.status,
      amountCents: p.amount_cents,
      settledAt: p.settled_at ? new Date(p.settled_at) : null,
      orders: rows.map((r) => ({ ...r, number: Number(r.number) })),
    };
  });
}

/** The demo's stand-in gateway answers. Refused outside demo mode and for anyone else's payment. */
export async function settleDemoPayment(
  actor: Actor,
  paymentId: string,
  approved: boolean,
  now: Date,
): Promise<void> {
  if (!isDemo()) throw new Error("forbidden: demo payments exist only in demo mode");
  const payment = await loadPayment(actor, paymentId);
  if (!payment || payment.provider !== "demo") throw new Error("not_found: payment");
  await asSystem("honest.demo_gateway", (tx) =>
    tx.query("select app.honest_settle_payment($1, $2, $3, $4, $5)", [
      payment.id,
      approved,
      payment.amountCents,
      `DEMO-${payment.number}`,
      now.toISOString(),
    ]),
  );
}
