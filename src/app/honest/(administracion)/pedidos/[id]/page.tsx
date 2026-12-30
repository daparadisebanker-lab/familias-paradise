import { notFound } from "next/navigation";

import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatSection, formatShortDate } from "@/lib/format";
import {
  KIND_LABEL,
  MEAL_LABEL,
  STATUS_LABEL,
  allergenList,
  formatSoles,
} from "@/lib/honest/rules";
import { loadCatalogue, loadDayOrders, loadMenu, loadOrder } from "@/lib/honest/staff";

import { cancelOrderAction, substituteAction } from "../../../actions";
import {
  Block,
  Empty,
  Field,
  HonestPage,
  Line,
  Mono,
  Notice,
  input,
  smallButton,
  stamp,
  type SearchParams,
} from "../../../parts";

export const metadata = { title: "Pedido" };

/** One order: its dishes (each can be changed with a reason), its history, its cancellation. */
export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const order = await loadOrder(actor, (await params).id);
  if (!order) notFound();
  const [q, day, menu, catalogue] = await Promise.all([
    searchParams,
    loadDayOrders(actor, order.menuId),
    loadMenu(actor, order.menuId),
    loadCatalogue(actor),
  ]);
  // Absent once cancelled or refunded: then the page shows no name.
  const live = day.find((o) => o.id === order.id);
  const avoid = live?.allergens ?? [];
  const canChange = ["pagado", "confirmado", "en_produccion"].includes(order.status);
  const canCancel = [
    "pendiente_pago",
    "pagado",
    "confirmado",
    "en_produccion",
    "preparado",
    "no_entregado",
  ].includes(order.status);
  const optionsFor = (kind: string, current: string) =>
    catalogue.products.filter(
      (p) =>
        p.kind === kind &&
        p.id !== current &&
        p.active &&
        menu?.items.get(p.id)?.soldOut === false &&
        !p.allergens.some((a) => avoid.includes(a)),
    );

  return (
    <HonestPage
      icon="evidencia"
      eyebrow={`${MEAL_LABEL[order.meal]} · ${formatShortDate(order.day)}`}
      title={`Pedido ${order.number}`}
      lead={
        <>
          {live ? `${live.student}, ${formatSection(live.section)}. ` : ""}
          {STATUS_LABEL[order.status]}. {formatSoles(order.totalCents)}.
        </>
      }
    >
      <Notice q={q} />
      {avoid.length > 0 ? (
        <p className="m-0 rounded-block bg-alert-bg p-4 text-alert-ink">
          Evita: {allergenList(avoid).toLowerCase()}.
          {live?.conflict ? " Un plato de este pedido lo contiene: cámbielo o cancele." : ""}
        </p>
      ) : null}
      <Block title="Platos">
        {order.lines.map((l) => {
          const product = catalogue.products.find((p) => p.id === l.productId);
          const bad = product?.allergens.filter((a) => avoid.includes(a)) ?? [];
          const options = optionsFor(l.kind, l.productId);
          return (
            <Line key={l.id} cols="md:grid-cols-[1fr_2fr]">
              <span className="flex flex-col gap-1">
                <Mono>{KIND_LABEL[l.kind]}</Mono>
                <span className="font-semibold">{l.name}</span>
                {bad.length > 0 ? (
                  <span className="text-14 text-danger">
                    Contiene {allergenList(bad).toLowerCase()}
                  </span>
                ) : null}
              </span>
              {canChange && options.length > 0 ? (
                <form action={substituteAction} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="pedido" value={order.id} />
                  <input type="hidden" name="linea" value={l.id} />
                  <Field label="Cambiar por" className="w-[200px]">
                    <select name="producto" className={input}>
                      {options.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Motivo" className="w-[200px]">
                    <input name="motivo" required maxLength={120} className={input} />
                  </Field>
                  <button className={smallButton}>
                    Cambiar<span className="sr-only"> {l.name}</span>
                  </button>
                </form>
              ) : null}
            </Line>
          );
        })}
      </Block>
      <Block title="Historial">
        {order.events.length === 0 ? <Empty>Sin movimientos.</Empty> : null}
        <ol className="m-0 list-none p-0">
          {order.events.map((e, i) => (
            <li key={i} className="flex flex-wrap gap-x-6 border-t border-line py-3">
              <Mono className="w-[200px]">{stamp(e.at)}</Mono>
              <span className="flex-1">
                {e.from === e.to ? "Cambio de plato" : STATUS_LABEL[e.to]}
                {e.reason ? <span className="text-muted">. {e.reason}</span> : null}
              </span>
              <span className="text-14 text-muted">{e.by}</span>
            </li>
          ))}
        </ol>
      </Block>
      {canCancel ? (
        <Block title="Cancelar">
          <form
            action={cancelOrderAction}
            className="flex flex-wrap items-end gap-2 border-t border-line pt-4"
          >
            <input type="hidden" name="pedido" value={order.id} />
            <Field label="Motivo (la familia lo ve)" className="w-[320px] max-w-full">
              <input name="motivo" required maxLength={200} className={input} />
            </Field>
            <button className={smallButton}>Cancelar el pedido</button>
          </form>
        </Block>
      ) : null}
    </HonestPage>
  );
}
