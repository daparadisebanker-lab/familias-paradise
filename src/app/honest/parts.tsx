import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/components/ui";
import type { StaffRole } from "@/lib/db";
import { formatShortDate, limaDateKey } from "@/lib/format";
import { honestErrorCopy } from "@/lib/honest/errors";
import { MEALS, MEAL_LABEL, isMeal, type Meal } from "@/lib/honest/rules";
import { loadDayOrders, loadMenus, pickMenu, type DayOrder, type Menu } from "@/lib/honest/staff";
import type { StaffActor } from "@/lib/auth/guards";

/** Honest uses the office's page parts (rows, headings, inputs): one staff look. */
export {
  AdminPage as HonestPage,
  Block,
  Empty,
  Line,
  Mono,
  darkButton,
  input,
  one,
  smallButton,
  stamp,
  type SearchParams,
} from "../admin/ui";

const OK: Record<string, string> = {
  preparado: "Pedidos preparados",
  listo: "Pedidos listos para entregar",
  entregado: "Pedidos entregados",
  no_entregado: "Pedidos no entregados",
  cancelado: "Pedido cancelado. Si estaba pagado, aparece en Pagos para devolverlo.",
  cambio: "Plato cambiado. Quedó en el historial del pedido.",
  pago: "Pago registrado. Los pedidos quedaron confirmados.",
  reembolso: "Devolución registrada.",
  menu: "Menú creado con los platos del último. Revíselos y publíquelo.",
  platos: "Platos guardados. El menú todavía no se ve.",
  publicado: "Menú publicado. Las familias ya pueden pedir.",
  agotado: "Marcado como agotado. Los pedidos ya hechos no cambian.",
  disponible: "Disponible otra vez.",
  producto: "Producto creado. Falta su receta y la aprobación.",
  receta: "Versión guardada. Entra a la carta cuando complete los seis pasos.",
  paso: "Paso registrado.",
  en_carta: "Receta aprobada. Ya puede estar en un menú.",
  autor: "Plato de autor guardado.",
  ingrediente: "Ingrediente guardado.",
  guardado: "Guardado.",
};

export function Notice({ q }: { q: Record<string, string | string[] | undefined> }) {
  const get = (k: string) => (typeof q[k] === "string" ? q[k] : undefined);
  const [ok, error, detail] = [get("ok"), get("error"), get("detalle") ?? ""];
  if (error)
    return (
      <p role="alert" className="m-0 rounded-block bg-alert-bg p-4 text-14 text-alert-ink">
        {error === "datos" ? "Revise los datos del formulario." : honestErrorCopy(error)}
      </p>
    );
  let text = ok && Object.hasOwn(OK, ok) ? OK[ok]! : null;
  if (text && /^\d+$/.test(detail)) text += `: ${detail}.`;
  if (ok === "produccion" && /^\d+-\d+-\d+$/.test(detail)) {
    const [started, held, unpaid] = detail.split("-");
    text = `En producción: ${started}. Detenidos por alérgenos: ${held}. Cancelados sin pago: ${unpaid}.`;
  }
  return text ? (
    <p role="status" className="m-0 border-t border-line py-3 text-14 text-ey-deep">
      {text}
    </p>
  ) : null;
}

export interface Shift {
  menus: Menu[];
  menu: Menu;
  meal: Meal;
  /** Every order of the day the person may read. */
  day: DayOrder[];
  /** The shift's: one meal. */
  orders: DayOrder[];
  now: Date;
}

/** The day and meal in the address (?dia=…&turno=…), else today's or the next menu. */
export async function loadShift(
  actor: StaffActor,
  q: Record<string, string | string[] | undefined>,
  now: Date,
): Promise<Shift | null> {
  const today = limaDateKey(now);
  const menus = await loadMenus(actor, today);
  const menu = pickMenu(menus, String(q.dia ?? ""), today);
  if (!menu) return null;
  const day = await loadDayOrders(actor, menu.id);
  const meal: Meal = isMeal(q.turno) ? q.turno : "almuerzo";
  return {
    menus: menus.filter((m) => m.published),
    menu,
    meal,
    day,
    orders: day.filter((o) => o.meal === meal),
    now,
  };
}

export const shiftHref = (path: string, s: Pick<Shift, "menu" | "meal">) =>
  `${path}?dia=${s.menu.day}&turno=${s.meal}`;

const pill = (on: boolean) =>
  cn(
    "inline-flex min-h-[44px] items-center rounded-pill border border-night px-4 text-14 font-medium no-underline",
    on ? "bg-night text-on-night" : "text-night hover:bg-paper",
  );

/** Which day and which meal: links, so a shift can be kept open in a tab. */
export function ShiftSwitch({ shift, path }: { shift: Shift; path: string }) {
  return (
    <div data-print="hide" className="flex flex-col gap-3">
      <nav aria-label="Día" className="flex flex-wrap gap-2">
        {shift.menus.map((m) => (
          <Link
            key={m.id}
            href={shiftHref(path, { menu: m, meal: shift.meal })}
            prefetch={false}
            aria-current={m.id === shift.menu.id ? "page" : undefined}
            className={pill(m.id === shift.menu.id)}
          >
            {formatShortDate(m.day)}
          </Link>
        ))}
      </nav>
      <nav aria-label="Turno" className="flex flex-wrap gap-2">
        {MEALS.map((m) => (
          <Link
            key={m}
            href={shiftHref(path, { menu: shift.menu, meal: m })}
            prefetch={false}
            aria-current={m === shift.meal ? "page" : undefined}
            className={pill(m === shift.meal)}
          >
            {MEAL_LABEL[m]}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Orders by section, in the order the database gives them (stage, section, name). */
export function bySection(orders: readonly DayOrder[]): [section: string, orders: DayOrder[]][] {
  const map = new Map<string, DayOrder[]>();
  for (const o of orders) map.set(o.section, [...(map.get(o.section) ?? []), o]);
  return [...map];
}

/** An order's number: the way to its page for the manager, plain text for the rest. */
export function OrderNumber({ order, role }: { order: DayOrder; role: StaffRole }) {
  return role === "honest_manager" ? (
    <Link
      href={`/honest/pedidos/${order.id}`}
      prefetch={false}
      className="-my-3 py-3 text-16 tabular-nums underline underline-offset-4"
    >
      {order.number}
    </Link>
  ) : (
    <span className="text-16 tabular-nums">{order.number}</span>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1 text-14", className)}>
      <span className="font-medium">{label}</span>
      {children}
      {hint ? <span className="text-muted">{hint}</span> : null}
    </label>
  );
}
