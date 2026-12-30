import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatShortDate } from "@/lib/format";
import { formatSoles } from "@/lib/honest/rules";
import { loadPayments, type PaymentRow } from "@/lib/honest/staff";

import { confirmPaymentAction, refundAction } from "../../actions";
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
} from "../../parts";

export const metadata = { title: "Pagos" };

const COLS = "md:grid-cols-[1fr_1.4fr_2.4fr]";
const covers = (p: PaymentRow) =>
  p.orders.map((o) => `${o.number} (${formatShortDate(o.day).toLowerCase()})`).join(", ");

/**
 * Money: what is to be paid at the counter, what must be given back, what came in. The
 * manager types the amount received; the database compares it with the payment.
 */
export default async function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.honestManager);
  const [board, q] = await Promise.all([loadPayments(actor), searchParams]);
  return (
    <HonestPage
      icon="respuestas"
      eyebrow="Pagos"
      title="Pagos y devoluciones"
      lead="La familia dice su número de pago. Al registrarlo, sus pedidos quedan confirmados para la cocina."
    >
      <Notice q={q} />
      <Block title="Por cobrar en Caja" count={board.pending.length}>
        {board.pending.length === 0 ? <Empty>No hay pagos por registrar.</Empty> : null}
        {board.pending.map((p) => (
          <Line key={p.id} cols={COLS}>
            <span className="flex flex-col">
              <span className="font-semibold">Pago {p.number}</span>
              <span>{formatSoles(p.amountCents)}</span>
            </span>
            <span className="text-14 text-muted">Pedidos {covers(p)}</span>
            <form action={confirmPaymentAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="pago" value={p.id} />
              <Field label="Monto recibido (S/)" className="w-[150px]">
                <input name="monto" required inputMode="decimal" className={input} />
              </Field>
              <Field label="N.º de operación" className="w-[170px]">
                <input name="operacion" required maxLength={80} className={input} />
              </Field>
              <button className={smallButton}>
                Registrar<span className="sr-only"> el pago {p.number}</span>
              </button>
            </form>
          </Line>
        ))}
      </Block>
      <Block title="Por devolver" count={board.refunds.length + board.doubled.length}>
        {board.refunds.length + board.doubled.length === 0 ? (
          <Empty>No hay nada por devolver.</Empty>
        ) : null}
        {board.refunds.map((r) => (
          <Line key={r.id} cols={COLS}>
            <span className="flex flex-col">
              <span className="font-semibold">Pedido {r.number}</span>
              <span>{formatSoles(r.cents)}</span>
            </span>
            <span className="text-14 text-muted">
              Del {formatShortDate(r.day).toLowerCase()}. {r.reason}
            </span>
            <form action={refundAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="pedido" value={r.id} />
              <Field label="N.º de la devolución" className="w-[200px]">
                <input name="operacion" required maxLength={80} className={input} />
              </Field>
              <button className={smallButton}>
                Ya se devolvió<span className="sr-only"> el pedido {r.number}</span>
              </button>
            </form>
          </Line>
        ))}
        {board.doubled.map((p) => (
          <Line key={p.id} cols={COLS}>
            <span className="flex flex-col">
              <span className="font-semibold">Pago {p.number}</span>
              <span>{formatSoles(p.refundDueCents)}</span>
            </span>
            <span className="text-14 text-muted">
              Cobrado dos veces. Operación {p.reference}. Pedidos {covers(p)}
            </span>
          </Line>
        ))}
      </Block>
      <Block title="Últimos pagos">
        {board.approved.length === 0 ? <Empty>Todavía no hay pagos.</Empty> : null}
        <ul className="m-0 list-none p-0">
          {board.approved.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-baseline gap-x-6 border-t border-line py-2 text-14"
            >
              <span className="w-[72px] font-semibold">Pago {p.number}</span>
              <span className="w-[80px]">{formatSoles(p.amountCents)}</span>
              <span className="flex-1 text-muted">Pedidos {covers(p)}</span>
              <Mono>
                {p.reference} · {stamp(p.at)}
              </Mono>
            </li>
          ))}
        </ul>
      </Block>
    </HonestPage>
  );
}
