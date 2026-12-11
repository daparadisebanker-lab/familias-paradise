import Link from "next/link";

import { Record as RecordText } from "@/components/ui";
import { instantToLimaLocal, listSchoolYears, listWeeks } from "@/lib/admin/calendar";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, formatDayRange, limaParts } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { updateWeekAction } from "../actions";
import {
  AdminPage,
  Empty,
  Flash,
  Heads,
  input,
  Line,
  one,
  smallButton,
  type SearchParams,
} from "../ui";

export const metadata = { title: "Calendario" };

const COLS = "md:grid-cols-[96px_2fr_2fr_2fr_280px]";

/** E1-09: the weeks, their closing and send times (America/Lima) and the holidays. */
export default async function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const params = await searchParams;
  const now = (await requestClock()).now();
  const years = await listSchoolYears(actor);
  const asked = Number(one(params.anio));
  const year = years.includes(asked)
    ? asked
    : (years.find((y) => y === limaParts(now).year) ?? years[0]);
  const weeks = year ? await listWeeks(actor, year) : [];

  return (
    <AdminPage
      icon="calendario"
      eyebrow={year ? `Calendario ${year}` : "Calendario"}
      title="Semanas, cierres y envíos."
      lead="Todas las horas son de Lima. La captura se cierra a la hora indicada y los Momentos aprobados salen a la hora de envío. En una semana de feriado no se pide Momento."
      aside={
        years.length > 1 ? (
          <nav aria-label="Año escolar" className="flex gap-4">
            {years.map((y) => (
              <Link
                key={y}
                href={`/admin/calendario?anio=${y}`}
                aria-current={y === year ? "page" : undefined}
                className="min-h-[44px] py-3 font-medium underline-offset-4 hover:underline aria-[current=page]:underline"
              >
                {y}
              </Link>
            ))}
          </nav>
        ) : null
      }
    >
      <Flash ok={one(params.ok)} error={one(params.error)} />
      <section aria-label="Semanas" className="flex flex-col">
        <Heads labels={["Semana", "Días", "Cierre de captura", "Envío", ""]} cols={COLS} />
        {weeks.length === 0 ? (
          <Empty>
            No hay semanas registradas. Créelas en{" "}
            <Link href="/admin/anio" className="underline underline-offset-4">
              Año escolar
            </Link>
            .
          </Empty>
        ) : null}
        {weeks.map((w) => (
          <Line key={w.id} cols={COLS} className={w.isHoliday ? "bg-paper md:px-2" : undefined}>
            <RecordText>Semana {w.number}</RecordText>
            <span>
              {formatDayRange(w.startsOn, w.endsOn)}
              {w.isHoliday ? (
                <span className="block text-14 font-medium">Sin Momento · {w.holidayLabel}</span>
              ) : null}
            </span>
            <span className="text-14">
              <span className="md:sr-only">Cierre: </span>
              {formatDateTime(w.captureClosesAt)}
            </span>
            <span className="text-14">
              <span className="md:sr-only">Envío: </span>
              {formatDateTime(w.sendAt)}
            </span>
            <details className="md:w-[280px]">
              <summary className="min-h-[44px] cursor-pointer py-3 text-[15px] font-medium underline underline-offset-4">
                Cambiar<span className="sr-only"> semana {w.number}</span>
              </summary>
              <form action={updateWeekAction} className="flex flex-col gap-2 pt-2">
                <input type="hidden" name="semana" value={w.id} />
                <input type="hidden" name="volver" value={`/admin/calendario?anio=${year}`} />
                <label className="flex flex-col gap-1 text-14">
                  Cierre de captura (Lima)
                  <input
                    type="datetime-local"
                    name="cierre"
                    required
                    defaultValue={instantToLimaLocal(w.captureClosesAt)}
                    className={input}
                  />
                </label>
                <label className="flex flex-col gap-1 text-14">
                  Envío a las familias (Lima)
                  <input
                    type="datetime-local"
                    name="envio"
                    required
                    defaultValue={instantToLimaLocal(w.sendAt)}
                    className={input}
                  />
                </label>
                <label className="flex min-h-[44px] items-center gap-2 text-14">
                  <input
                    type="checkbox"
                    name="feriado"
                    value="si"
                    defaultChecked={w.isHoliday}
                    className="size-6 accent-night"
                  />
                  Feriado o pausa: no se pide Momento
                </label>
                <label className="flex flex-col gap-1 text-14">
                  Nombre del feriado
                  <input
                    name="motivo"
                    maxLength={60}
                    defaultValue={w.holidayLabel ?? ""}
                    className={input}
                  />
                </label>
                <button type="submit" className={smallButton}>
                  Guardar semana {w.number}
                </button>
              </form>
            </details>
          </Line>
        ))}
      </section>
    </AdminPage>
  );
}
