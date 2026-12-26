import { Button } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatSection, formatShortDate } from "@/lib/format";
import { MEAL_LABEL, STATUS_LABEL } from "@/lib/honest/rules";
import type { DayOrder } from "@/lib/honest/staff";
import { requestClock } from "@/lib/request-clock";

import { advanceAction } from "../../actions";
import {
  Block,
  Empty,
  Field,
  HonestPage,
  Mono,
  Notice,
  OrderNumber,
  ShiftSwitch,
  bySection,
  darkButton,
  input,
  loadShift,
  one,
  shiftHref,
  smallButton,
  type SearchParams,
} from "../../parts";

export const metadata = { title: "Entrega" };

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * The counter: find an order by its number (the label's code brings it), name or section,
 * and record the hand-over. Who and when are recorded by the database.
 */
export default async function HandOverPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.honestDelivery);
  const q = await searchParams;
  const shift = await loadShift(actor, q, (await requestClock()).now());
  if (!shift)
    return (
      <HonestPage icon="envio" eyebrow="Entrega" title="Todavía no hay menús publicados.">
        <Empty>Cuando haya pedidos listos, los verá aquí.</Empty>
      </HonestPage>
    );
  const search = one(q.q).trim();
  const back = shiftHref("/honest/entrega", shift);
  const found = shift.orders.filter(
    (o) =>
      ["en_produccion", "preparado", "listo", "entregado", "no_entregado"].includes(o.status) &&
      (search === "" ||
        (/^\d+$/.test(search)
          ? String(o.number) === search
          : plain(`${o.student} ${o.section}`).includes(plain(search)))),
  );
  const ready = found.filter((o) => o.status === "listo" || o.status === "no_entregado");
  const making = found.filter((o) => o.status === "en_produccion" || o.status === "preparado");
  const done = found.filter((o) => o.status === "entregado");
  // The whole shift, also while searching.
  const waiting = shift.orders.filter((o) => o.status === "listo").length;

  return (
    <HonestPage
      icon="envio"
      eyebrow={`Entrega · ${MEAL_LABEL[shift.meal]} · ${formatShortDate(shift.menu.day)}`}
      title={
        waiting === 0
          ? "No quedan pedidos listos."
          : `${waiting} ${waiting === 1 ? "pedido listo" : "pedidos listos"} para entregar`
      }
    >
      <ShiftSwitch shift={shift} path="/honest/entrega" />
      <Notice q={q} />
      <form role="search" className="flex max-w-[560px] items-end gap-2">
        <input type="hidden" name="dia" value={shift.menu.day} />
        <input type="hidden" name="turno" value={shift.meal} />
        <Field label="Número, nombre o sección" className="flex-1">
          <input name="q" defaultValue={search} autoComplete="off" className={input} />
        </Field>
        <button className={smallButton}>Buscar</button>
      </form>

      {search !== "" && found.length === 0 ? (
        <Empty>
          Ningún pedido de este turno coincide con «{search}». Revise el día y el turno.
        </Empty>
      ) : null}

      {/* One order found (a scanned label): its hand-over is the page's one action. */}
      {search !== "" && found.length === 1 && ready.length === 1 ? (
        <section
          aria-label={`Pedido ${ready[0]!.number}`}
          className="flex max-w-[560px] flex-col gap-4 rounded-panel bg-paper p-6"
        >
          <div className="flex flex-col gap-1">
            <Mono>
              Pedido {ready[0]!.number} · {STATUS_LABEL[ready[0]!.status]}
            </Mono>
            <span className="font-voice text-30 leading-[1.1] font-semibold">
              {ready[0]!.student}
            </span>
            <span className="font-medium">{formatSection(ready[0]!.section)}</span>
            <span className="text-muted">{ready[0]!.lines.map((l) => l.name).join(", ")}</span>
          </div>
          <form action={advanceAction}>
            <Target order={ready[0]!} to="entregado" back={back} />
            <Button type="submit">Entregar</Button>
          </form>
          {ready[0]!.status === "listo" ? <NotDelivered order={ready[0]!} back={back} /> : null}
        </section>
      ) : (
        bySection(ready).map(([section, list]) => {
          const now = list.filter((o) => o.status === "listo");
          return (
            <Block key={section} title={formatSection(section)} count={list.length}>
              <ul className="m-0 list-none p-0">
                {list.map((o) => (
                  <li
                    key={o.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line py-3"
                  >
                    <span className="flex min-w-[200px] flex-1 flex-col">
                      <span className="font-semibold">{o.student}</span>
                      <span className="text-14 text-muted">
                        <OrderNumber order={o} role={actor.role} /> ·{" "}
                        {o.lines.map((l) => l.name).join(", ")}
                        {o.status === "no_entregado" ? " · No entregado" : ""}
                      </span>
                    </span>
                    <form action={advanceAction}>
                      <Target order={o} to="entregado" back={back} />
                      <button className={darkButton}>
                        Entregar<span className="sr-only"> a {o.student}</span>
                      </button>
                    </form>
                    {o.status === "listo" ? <NotDelivered order={o} back={back} /> : null}
                  </li>
                ))}
              </ul>
              {now.length > 1 ? (
                <form action={advanceAction} className="border-t border-line pt-3">
                  {now.map((o) => (
                    <input key={o.id} type="hidden" name="pedido" value={o.id} />
                  ))}
                  <input type="hidden" name="paso" value="entregado" />
                  <input type="hidden" name="volver" value={back} />
                  <button className={smallButton}>
                    Entregar los {now.length} de {formatSection(section)}
                  </button>
                </form>
              ) : null}
            </Block>
          );
        })
      )}

      {making.length > 0 ? (
        <Block title="Todavía en cocina" count={making.length}>
          <Quiet orders={making} />
        </Block>
      ) : null}
      {done.length > 0 ? (
        <Block title="Entregados" count={done.length}>
          <Quiet orders={done} />
        </Block>
      ) : null}
    </HonestPage>
  );
}

function Target({ order, to, back }: { order: DayOrder; to: string; back: string }) {
  return (
    <>
      <input type="hidden" name="pedido" value={order.id} />
      <input type="hidden" name="paso" value={to} />
      <input type="hidden" name="volver" value={back} />
    </>
  );
}

function NotDelivered({ order, back }: { order: DayOrder; back: string }) {
  return (
    <details>
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center text-14 underline underline-offset-4">
        No se entregó<span className="sr-only"> a {order.student}</span>
      </summary>
      <form action={advanceAction} className="flex flex-wrap items-end gap-2 pt-2">
        <Target order={order} to="no_entregado" back={back} />
        <Field label="Motivo">
          <input name="motivo" required maxLength={200} className={input} />
        </Field>
        <button className={smallButton}>Registrar</button>
      </form>
    </details>
  );
}

function Quiet({ orders }: { orders: DayOrder[] }) {
  return (
    <ul className="m-0 list-none p-0">
      {orders.map((o) => (
        <li key={o.id} className="flex flex-wrap gap-x-4 border-t border-line py-2 text-14">
          <span className="tabular-nums">{o.number}</span>
          <span className="flex-1">
            {o.student}, {formatSection(o.section)}
          </span>
          <Mono>{STATUS_LABEL[o.status]}</Mono>
        </li>
      ))}
    </ul>
  );
}
