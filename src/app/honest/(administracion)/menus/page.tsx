import Link from "next/link";

import { Button } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { addDays, formatDateTime, formatShortDate, limaDateKey, limaParts } from "@/lib/format";
import { formatSoles } from "@/lib/honest/rules";
import { loadMenus } from "@/lib/honest/staff";
import { requestClock } from "@/lib/request-clock";

import { createMenuAction } from "../../actions";
import {
  Block,
  Empty,
  Field,
  HonestPage,
  Mono,
  Notice,
  input,
  type SearchParams,
} from "../../parts";

export const metadata = { title: "Menús" };

/** The published and draft menus, and a new one that starts from the last one's dishes. */
export default async function MenusPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const today = limaDateKey((await requestClock()).now());
  const [menus, q] = await Promise.all([loadMenus(actor, today), searchParams]);
  const last = menus.at(-1);
  // The next weekday after the last menu; orders close the weekday before it.
  let next = addDays(last && last.day > today ? last.day : today, 1);
  while ([0, 6].includes(limaParts(next).weekday)) next = addDays(next, 1);
  let close = addDays(next, -1);
  while ([0, 6].includes(limaParts(close).weekday)) close = addDays(close, -1);
  const price = (cents: number | null | undefined) => (cents ? (cents / 100).toFixed(2) : "");

  return (
    <HonestPage
      icon="calendario"
      eyebrow="Menús"
      title="Un menú por día de clases"
      lead="Las familias lo ven al publicarlo. Desde entonces el precio no cambia y un plato solo se marca como agotado."
    >
      <Notice q={q} />
      <Block title="Menús" count={menus.length}>
        {menus.length === 0 ? <Empty>Todavía no hay ninguno. Cree el primero abajo.</Empty> : null}
        <ul className="m-0 list-none p-0">
          {menus.map((m) => (
            <li key={m.id} className="border-t border-line">
              <Link
                href={`/honest/menus/${m.id}`}
                prefetch={false}
                className="flex min-h-[56px] flex-wrap items-center gap-x-6 gap-y-1 py-3 text-night no-underline hover:bg-paper"
              >
                <span className="w-[120px] font-semibold underline underline-offset-4">
                  {formatShortDate(m.day)}
                </span>
                <span className="flex-1">
                  {[
                    m.lunchCents && `Almuerzo ${formatSoles(m.lunchCents)}`,
                    m.snackCents && `Refrigerio ${formatSoles(m.snackCents)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <Mono>
                  {m.published ? "Publicado" : "Borrador"} · Cierra {formatDateTime(m.closesAt)}
                </Mono>
              </Link>
            </li>
          ))}
        </ul>
      </Block>
      <Block title="Nuevo menú">
        <form
          action={createMenuAction}
          className="grid max-w-[720px] grid-cols-1 gap-4 border-t border-line pt-4 md:grid-cols-3"
        >
          <Field label="Día">
            <input type="date" name="dia" required defaultValue={next} className={input} />
          </Field>
          <Field label="Los pedidos cierran el">
            <input type="date" name="cierre_dia" required defaultValue={close} className={input} />
          </Field>
          <Field label="A las">
            <input type="time" name="cierre_hora" required defaultValue="17:00" className={input} />
          </Field>
          <Field label="Precio del almuerzo (S/)" hint="Vacío: ese día no hay.">
            <input
              name="almuerzo"
              inputMode="decimal"
              defaultValue={price(last?.lunchCents)}
              className={input}
            />
          </Field>
          <Field label="Precio del refrigerio (S/)" hint="Vacío: ese día no hay.">
            <input
              name="refrigerio"
              inputMode="decimal"
              defaultValue={price(last?.snackCents)}
              className={input}
            />
          </Field>
          <span className="hidden md:block" />
          <Field label="Máximo de almuerzos" hint="Vacío: sin límite.">
            <input name="limite_almuerzo" inputMode="numeric" className={input} />
          </Field>
          <Field label="Máximo de refrigerios" hint="Vacío: sin límite.">
            <input name="limite_refrigerio" inputMode="numeric" className={input} />
          </Field>
          <span className="hidden md:block" />
          <Button type="submit">Crear menú</Button>
        </form>
      </Block>
    </HonestPage>
  );
}
