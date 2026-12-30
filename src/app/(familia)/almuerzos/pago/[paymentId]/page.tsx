import { notFound } from "next/navigation";

import { Button, ButtonLink } from "@/components/ui";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { formatDateTime, formatShortDate } from "@/lib/format";
import { loadPayment } from "@/lib/honest/family";
import { MEAL_LABEL, formatSoles } from "@/lib/honest/rules";

import { ActionForm } from "../../ActionForm";
import { demoPaymentAction } from "../../actions";
import { LunchPage, Section } from "../../parts";

export const metadata = { title: "Pago" };

const TITLE = {
  aprobado: "Su pago está confirmado.",
  rechazado: "El pago no se realizó.",
  anulado: "Este pago quedó sin efecto.",
  pendiente: "Falta completar el pago.",
};

/**
 * One payment. At the counter: its number and amount. In demo mode, the stand-in gateway's
 * two answers. The page only shows what the database settled.
 */
export default async function PaymentPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const actor = await requireConsentedGuardian();
  const p = await loadPayment(actor, (await params).paymentId);
  if (!p) notFound();
  return (
    <LunchPage
      back={{ href: "/almuerzos", label: "Almuerzos y refrigerios" }}
      eyebrow={`Pago ${p.number} · ${formatSoles(p.amountCents)}`}
      title={TITLE[p.status]}
      lead={
        p.status === "aprobado"
          ? `Registrado el ${formatDateTime(p.settledAt!).toLowerCase()} Con esto no tiene que hacer nada más.`
          : p.status === "rechazado"
            ? "No se cobró nada. Sus pedidos siguen guardados: puede intentar de nuevo."
            : p.status === "anulado"
              ? "Un pedido cambió o usted inició otro pago. Vuelva a la lista para pagar lo pendiente."
              : p.provider === "manual"
                ? `Acérquese a Caja y diga el número de pago ${p.number}. Sus pedidos se confirman cuando Caja registre el pago, antes del cierre de cada día.`
                : undefined
      }
    >
      {p.status === "pendiente" && p.provider === "demo" ? (
        <ActionForm action={demoPaymentAction} className="flex flex-col gap-3">
          <input type="hidden" name="paymentId" value={p.id} />
          <p className="m-0 text-muted">
            Demostración: aquí irá la pasarela de pagos que elija el colegio. No se cobra dinero.
          </p>
          <Button type="submit" name="resultado" value="aprobado">
            Simular pago aprobado
          </Button>
          <Button type="submit" name="resultado" value="rechazado" variant="secondary">
            Simular pago rechazado
          </Button>
        </ActionForm>
      ) : null}
      <Section title="Qué incluye">
        <ul className="m-0 list-none border-b border-line p-0">
          {p.orders.map((o) => (
            <li key={o.id} className="flex justify-between gap-4 border-t border-line py-3">
              <span>
                {o.student}, {MEAL_LABEL[o.meal].toLowerCase()} del{" "}
                {formatShortDate(o.day).toLowerCase()}
                <span className="text-muted"> · pedido {o.number}</span>
              </span>
              <span className="whitespace-nowrap">{formatSoles(o.cents)}</span>
            </li>
          ))}
        </ul>
      </Section>
      {p.status !== "pendiente" ? (
        <ButtonLink href="/almuerzos" prefetch={false}>
          {p.status === "aprobado" ? "Volver a los pedidos" : "Ver lo pendiente"}
        </ButtonLink>
      ) : null}
    </LunchPage>
  );
}
