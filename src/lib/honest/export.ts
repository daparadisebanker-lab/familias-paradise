import type { Tx } from "@/lib/db";

import { ALLERGEN_LABEL, STATUS_LABEL, type Allergen, type OrderStatus } from "./rules";

/** The Honest part of «Descargar mis datos»: every order and restriction the guardian may read. */
export interface HonestExport {
  orders: {
    day: string;
    meal: string;
    status: string;
    totalCents: number;
    dishes: string[];
  }[];
  restrictions: { declaredAt: string; allergens: string[]; note: string | null; status: string }[];
}

/** Runs inside the guardian's own transaction: row-level security bounds it. */
export async function exportHonest(tx: Tx): Promise<(studentId: string) => HonestExport> {
  const orders = await tx.query<{
    student_id: string;
    day: string;
    meal: string;
    status: OrderStatus;
    total_cents: number;
    dishes: string[];
  }>(
    `select o.student_id, m.day::text as day, o.meal, o.status, o.total_cents,
            array(select l.product_name from public.honest_order_lines l
                   where l.order_id = o.id order by l.product_name) as dishes
       from public.honest_orders o join public.honest_menus m on m.id = o.menu_id
      where o.student_id in (select app.my_student_ids()) order by m.day, o.number`,
  );
  const restrictions = await tx.query<{
    student_id: string;
    declared_at: Date | string;
    allergens: Allergen[];
    note: string | null;
    status: string;
  }>(
    `select student_id, declared_at, allergens, note, status from public.honest_restrictions
      where student_id in (select app.my_student_ids()) order by declared_at`,
  );
  return (studentId) => ({
    orders: orders
      .filter((o) => o.student_id === studentId)
      .map((o) => ({
        day: o.day,
        meal: o.meal,
        status: STATUS_LABEL[o.status],
        totalCents: o.total_cents,
        dishes: o.dishes,
      })),
    restrictions: restrictions
      .filter((r) => r.student_id === studentId)
      .map((r) => ({
        declaredAt: new Date(r.declared_at).toISOString(),
        allergens: r.allergens.map((a) => ALLERGEN_LABEL[a]),
        note: r.note,
        status: r.status,
      })),
  });
}
