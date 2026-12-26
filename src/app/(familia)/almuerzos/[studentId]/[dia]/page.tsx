import { notFound } from "next/navigation";

import { Button, Record, TextLink } from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { formatDateTime, formatLongDate } from "@/lib/format";
import { loadLunchChildren, loadLunchDay, type FamilyOrder } from "@/lib/honest/family";
import {
  KIND_LABEL,
  MEALS,
  MEAL_LABEL,
  STATUS_LABEL,
  allergenList,
  formatSoles,
} from "@/lib/honest/rules";
import { requestClock } from "@/lib/request-clock";

import { ActionForm } from "../../ActionForm";
import { cancelOrderAction } from "../../actions";
import { LunchPage, Section } from "../../parts";
import { OrderForm } from "./OrderForm";

export const metadata = { title: "Menú del día" };

/** One day's menu: what is ordered, and a choice for each meal that is not. */
export default async function LunchDayPage({
  params,
}: {
  params: Promise<{ studentId: string; dia: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const { studentId, dia } = await params;
  const child = (await loadLunchChildren(actor)).find((c) => c.id === studentId);
  if (!child) notFound();
  const day = await loadLunchDay(actor, child.id, dia, (await requestClock()).now());
  if (!day) notFound();
  const { menu, orders } = day;
  const price = { almuerzo: menu.lunchCents, refrigerio: menu.snackCents };
  const free = MEALS.filter((m) => price[m] !== null && !orders.some((o) => o.meal === m));

  return (
    <LunchPage
      stage={child.stage}
      back={{ href: `/almuerzos/${child.id}`, label: `La comida de ${child.firstName}` }}
      eyebrow={
        menu.open
          ? `Pida hasta el ${formatDateTime(menu.closesAt).toLowerCase()}`
          : "Los pedidos ya cerraron"
      }
      title={sentence(formatLongDate(menu.day))}
      lead={
        day.avoid.length > 0
          ? `Los platos con ${allergenList(day.avoid).toLowerCase()} no se pueden elegir para ${child.firstName}.`
          : undefined
      }
    >
      {orders.map((o) => (
        <Ordered key={o.id} order={o} home={`/almuerzos/${child.id}`} />
      ))}
      {menu.open && free.length > 0 ? (
        <OrderForm
          studentId={child.id}
          menuId={menu.id}
          meals={free.map((m) => ({ meal: m, cents: price[m]! }))}
          products={day.products.map((p) => ({
            id: p.id,
            kind: p.kind,
            name: p.name,
            description: p.description,
            // A dish of one ingredient by the same name needs no list.
            ingredients: p.ingredients.join() === p.name ? "" : p.ingredients.join(", "),
            blocked: p.soldOut
              ? "Agotado"
              : p.allergens.some((a) => day.avoid.includes(a))
                ? `Contiene ${allergenList(p.allergens.filter((a) => day.avoid.includes(a))).toLowerCase()}`
                : null,
            contains: allergenList(p.allergens).toLowerCase(),
          }))}
        />
      ) : null}
      {!menu.open && orders.length === 0 ? (
        <p className="m-0 text-muted">No pidió comida para este día.</p>
      ) : null}
    </LunchPage>
  );
}

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Ordered({ order: o, home }: { order: FamilyOrder; home: string }) {
  return (
    <Section title={MEAL_LABEL[o.meal]}>
      <div className="flex flex-col gap-3 border-t border-line pt-4" data-order={o.number}>
        <Record>
          Pedido {o.number} · {STATUS_LABEL[o.status]} · {formatSoles(o.totalCents)}
        </Record>
        {o.conflict ? (
          <p className="m-0 text-danger">
            Este pedido tiene un alérgeno que su hijo o hija no debe comer. No se preparará así:
            cancélelo y elija otro plato.
          </p>
        ) : null}
        <dl className="m-0 flex flex-col gap-1">
          {o.lines.map((l) => (
            <div key={l.kind + l.name} className="flex gap-3">
              <dt className="w-[128px] shrink-0 text-14 leading-[24px] text-muted">
                {KIND_LABEL[l.kind]}
              </dt>
              <dd className="m-0">{l.name}</dd>
            </div>
          ))}
        </dl>
        {o.canPay ? (
          <TextLink
            href={`${home}#pagar`}
            prefetch={false}
            className="inline-flex min-h-[44px] items-center self-start"
          >
            Ir a pagar
          </TextLink>
        ) : null}
        {o.canCancel ? (
          <ActionForm action={cancelOrderAction} className="flex flex-col items-start gap-2">
            <input type="hidden" name="orderId" value={o.id} />
            <Button type="submit" variant="secondary">
              Cancelar este {MEAL_LABEL[o.meal].toLowerCase()}
            </Button>
            {o.status !== "pendiente_pago" ? (
              <p className="m-0 text-14 text-muted">
                El colegio le devolverá {formatSoles(o.totalCents)}.
              </p>
            ) : null}
          </ActionForm>
        ) : null}
      </div>
    </Section>
  );
}
