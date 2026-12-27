import { Button, ButtonLink } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { STAGES, STAGE_LABEL } from "@/lib/domain/enums";
import { formatDateTime, formatSection, formatShortDate } from "@/lib/format";
import {
  KIND_LABEL,
  MEAL_LABEL,
  STATUS_LABEL,
  allergenList,
  formatQuantity,
  type OrderStatus,
} from "@/lib/honest/rules";
import { TO_MAKE, countDishes, isHeld, loadIngredientTotals } from "@/lib/honest/staff";
import { requestClock } from "@/lib/request-clock";

import { advanceAction, startProductionAction } from "../actions";
import {
  Block,
  Empty,
  HonestPage,
  Mono,
  Notice,
  OrderNumber,
  ShiftSwitch,
  bySection,
  loadShift,
  shiftHref,
  smallButton,
  type SearchParams,
} from "../parts";

export const metadata = { title: "Producción" };

/**
 * The kitchen's day (docs/HONEST.md): what to cook, with how much, then each order by
 * section. Everything here is paid. Allergens stand beside the child's order; an order with
 * a conflict is apart and does not go in.
 */
export default async function ProductionPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.honestKitchen);
  const q = await searchParams;
  const shift = await loadShift(actor, q, (await requestClock()).now());
  if (!shift)
    return (
      <HonestPage icon="semana" eyebrow="Producción" title="Todavía no hay menús publicados.">
        <Notice q={q} />
        <Empty>Cuando la administración publique uno, aquí verá qué preparar.</Empty>
      </HonestPage>
    );
  const { menu, meal, now } = shift;
  const held = shift.day.filter(isHeld);
  const orders = shift.orders.filter((o) => TO_MAKE.includes(o.status) && !isHeld(o));
  const totals = await loadIngredientTotals(
    actor,
    orders.map((o) => o.id),
  );
  const closed = now >= menu.changesCloseAt && now >= menu.closesAt;
  const waiting = shift.day.filter((o) => o.status === "confirmado" && !isHeld(o)).length;
  const back = shiftHref("/honest", shift);
  const special = orders.filter((o) => o.allergens?.length || o.notes?.length);
  const count = (s: OrderStatus) => orders.filter((o) => o.status === s).length;

  return (
    <HonestPage
      icon="semana"
      eyebrow={`Producción · ${MEAL_LABEL[meal]}`}
      title={`${orders.length} ${orders.length === 1 ? "pedido" : "pedidos"} para el ${formatShortDate(menu.day).toLowerCase()}`}
      lead={
        closed
          ? "Solo cuenta lo pagado y sin conflicto de alérgenos."
          : `Los pedidos siguen abiertos hasta el ${formatDateTime(menu.closesAt).toLowerCase()} Estas cantidades pueden cambiar.`
      }
      aside={
        closed && waiting > 0 ? (
          <form action={startProductionAction} data-print="hide" className="md:w-[320px]">
            <input type="hidden" name="menu" value={menu.id} />
            <input type="hidden" name="volver" value={back} />
            <Button type="submit">Iniciar producción</Button>
          </form>
        ) : (
          <ButtonLink
            href={shiftHref("/honest/etiquetas", shift)}
            variant="secondary"
            data-print="hide"
          >
            Ver etiquetas
          </ButtonLink>
        )
      }
    >
      <ShiftSwitch shift={shift} path="/honest" />
      <Notice q={q} />

      {held.length > 0 ? (
        <section
          aria-label="Detenidos por alérgenos"
          className="flex flex-col gap-2 rounded-block bg-alert-bg p-4 text-alert-ink"
        >
          <h2 className="m-0 text-16 font-semibold">
            Detenidos por alérgenos: no los prepare todavía
          </h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {held.map((o) => (
              <li key={o.id}>
                <OrderNumber order={o} role={actor.role} /> · {o.student},{" "}
                {formatSection(o.section)}, {MEAL_LABEL[o.meal].toLowerCase()}. Evita:{" "}
                {allergenList(o.allergens ?? []).toLowerCase()}. Pidió{" "}
                {o.lines.map((l) => l.name).join(", ")}.
              </li>
            ))}
          </ul>
          <p className="m-0 text-14">
            {actor.role === "honest_manager"
              ? "Abra el pedido para cambiar el plato o cancelarlo."
              : "La administración cambia el plato o cancela el pedido."}
          </p>
        </section>
      ) : null}

      <p className="m-0" data-counts>
        <Mono>
          Confirmados {count("confirmado")} · En producción {count("en_produccion")} · Preparados{" "}
          {count("preparado")} · Listos {count("listo")} · Entregados {count("entregado")}
        </Mono>
      </p>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <Block title="Por nivel">
          <ul className="m-0 list-none p-0" data-levels>
            {STAGES.map((s) => (
              <li key={s} className="flex items-baseline gap-4 border-t border-line py-2">
                <span className="w-[56px] font-voice text-24 leading-none font-semibold">
                  {orders.filter((o) => o.stage === s).length}
                </span>
                <span>{STAGE_LABEL[s]}</span>
              </li>
            ))}
          </ul>
        </Block>
        <Block title="Pedidos especiales" count={special.length}>
          {special.length === 0 ? <Empty>Ninguno evita alérgenos en este turno.</Empty> : null}
          <ul className="m-0 list-none p-0" data-special>
            {special.map((o) => (
              <li key={o.id} className="border-t border-line py-2">
                <OrderNumber order={o} role={actor.role} /> · {o.student},{" "}
                {formatSection(o.section)}. Evita:{" "}
                {allergenList(o.allergens ?? []).toLowerCase() || "vea la nota de la familia"}.
              </li>
            ))}
          </ul>
        </Block>
      </div>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <Block title="Porciones por plato">
          {orders.length === 0 ? <Empty>No hay pedidos en este turno.</Empty> : null}
          <ul className="m-0 list-none p-0" data-dishes>
            {countDishes(orders).map((d) => (
              <li
                key={d.kind + d.name}
                className="flex items-baseline gap-4 border-t border-line py-2"
              >
                <span className="w-[56px] font-voice text-24 leading-none font-semibold">
                  {d.portions}
                </span>
                <span className="flex-1">{d.name}</span>
                <Mono>{KIND_LABEL[d.kind]}</Mono>
              </li>
            ))}
          </ul>
        </Block>
        <Block title="Ingredientes">
          {totals.length === 0 ? <Empty>Sin pedidos, no hay cantidades.</Empty> : null}
          <ul className="m-0 list-none p-0" data-ingredients>
            {totals.map((t) => (
              <li key={t.name} className="flex justify-between gap-4 border-t border-line py-2">
                <span>{t.name}</span>
                <span className="text-16 tabular-nums">{formatQuantity(t.quantity, t.unit)}</span>
              </li>
            ))}
          </ul>
        </Block>
      </div>

      {bySection(orders).map(([section, list]) => {
        const next = {
          en_produccion: list.filter((o) => o.status === "en_produccion"),
          preparado: list.filter((o) => o.status === "preparado"),
        };
        return (
          <Block key={section} title={formatSection(section)} count={list.length}>
            <ul className="m-0 list-none p-0">
              {list.map((o) => (
                <li
                  key={o.id}
                  className="grid gap-x-4 gap-y-1 border-t border-line py-3 md:grid-cols-[64px_1fr_3fr_140px]"
                >
                  <OrderNumber order={o} role={actor.role} />
                  <span className="font-semibold">{o.student}</span>
                  <span>
                    {o.lines.map((l) => l.name).join(", ")}
                    {o.allergens?.length ? (
                      <strong className="block text-14 text-danger">
                        Evita: {allergenList(o.allergens).toLowerCase()}
                      </strong>
                    ) : null}
                    {o.notes?.map((n) => (
                      <span key={n} className="block text-14 text-danger">
                        La familia escribe: «{n}»
                      </span>
                    ))}
                  </span>
                  <Mono>{STATUS_LABEL[o.status]}</Mono>
                </li>
              ))}
            </ul>
            <div data-print="hide" className="flex flex-wrap gap-2 border-t border-line pt-3">
              {next.en_produccion.length > 0 ? (
                <Move
                  orders={next.en_produccion.map((o) => o.id)}
                  to="preparado"
                  back={back}
                  label={`Marcar ${next.en_produccion.length} como preparados`}
                  section={section}
                />
              ) : null}
              {next.preparado.length > 0 ? (
                <Move
                  orders={next.preparado.map((o) => o.id)}
                  to="listo"
                  back={back}
                  label={`Marcar ${next.preparado.length} como listos`}
                  section={section}
                />
              ) : null}
            </div>
          </Block>
        );
      })}
    </HonestPage>
  );
}

function Move({
  orders,
  to,
  back,
  label,
  section,
}: {
  orders: string[];
  to: string;
  back: string;
  label: string;
  section: string;
}) {
  return (
    <form action={advanceAction}>
      {orders.map((id) => (
        <input key={id} type="hidden" name="pedido" value={id} />
      ))}
      <input type="hidden" name="paso" value={to} />
      <input type="hidden" name="volver" value={back} />
      <button className={smallButton}>
        {label}
        <span className="sr-only"> de {section}</span>
      </button>
    </form>
  );
}
