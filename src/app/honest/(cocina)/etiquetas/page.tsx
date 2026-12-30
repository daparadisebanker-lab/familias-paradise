import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { encodeQr, qrSvgPath } from "@/lib/demo/qr";
import { env } from "@/lib/env";
import { formatSection, formatShortDate } from "@/lib/format";
import { MEAL_LABEL } from "@/lib/honest/rules";
import { isHeld, type DayOrder } from "@/lib/honest/staff";
import { requestClock } from "@/lib/request-clock";

import {
  Empty,
  HonestPage,
  Mono,
  Notice,
  ShiftSwitch,
  loadShift,
  type SearchParams,
} from "../../parts";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "Etiquetas" };

/**
 * Labels for one shift, in the order they are handed over (section, then name). First name
 * and initial, section, number and dishes; never the surname, never an allergen: the label
 * travels through the school. The code only opens the hand-over page, behind its sign-in.
 */
export default async function LabelsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.honestKitchen);
  const q = await searchParams;
  const shift = await loadShift(actor, q, (await requestClock()).now());
  // Only what is already in production: before that an order can still change.
  const orders = (shift?.orders ?? []).filter(
    (o) => ["en_produccion", "preparado", "listo"].includes(o.status) && !isHeld(o),
  );
  return (
    <HonestPage
      icon="evidencia"
      eyebrow="Etiquetas"
      title={
        shift
          ? `${orders.length} ${orders.length === 1 ? "etiqueta" : "etiquetas"} del ${formatShortDate(shift.menu.day).toLowerCase()}`
          : "Todavía no hay menús publicados."
      }
      lead="Una por pedido en producción. No llevan apellido ni datos de salud."
      aside={
        orders.length > 0 ? (
          <div data-print="hide" className="md:w-[240px]">
            <PrintButton>Imprimir</PrintButton>
          </div>
        ) : undefined
      }
    >
      {shift ? <ShiftSwitch shift={shift} path="/honest/etiquetas" /> : null}
      <Notice q={q} />
      {orders.length === 0 ? (
        <Empty>
          No hay pedidos en producción en este turno. Las etiquetas aparecen al iniciar la
          producción.
        </Empty>
      ) : (
        <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2 lg:grid-cols-3 print:grid-cols-2">
          {orders.map((o) => (
            <Label key={o.id} order={o} day={shift!.menu.day} />
          ))}
        </ul>
      )}
    </HonestPage>
  );
}

function Label({ order: o, day }: { order: DayOrder; day: string }) {
  const qr = qrSvgPath(
    encodeQr(`${env().APP_URL}/honest/entrega?dia=${day}&turno=${o.meal}&q=${o.number}`),
  );
  return (
    <li
      data-label={o.number}
      className="flex break-inside-avoid gap-3 rounded-block bg-paper p-4 print:rounded-none print:border print:border-night"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-20 leading-[1.2] font-semibold">{o.student}</span>
        <span className="font-medium">{formatSection(o.section)}</span>
        <span className="text-12">{o.lines.map((l) => l.name).join(" · ")}</span>
        <Mono className="mt-auto pt-1">
          Honest · {MEAL_LABEL[o.meal]} · {formatShortDate(day)}
        </Mono>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1">
        <svg
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          width={96}
          height={96}
          role="img"
          aria-label={`Código del pedido ${o.number}`}
          className="bg-paper text-night"
        >
          <path d={qr.d} fill="currentColor" />
        </svg>
        <span className="text-16 tabular-nums">{o.number}</span>
      </div>
    </li>
  );
}
