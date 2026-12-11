import Link from "next/link";

import { Record } from "@/components/ui";
import { Figure } from "@/components/viz";
import {
  AttendanceLegend,
  AttendanceMonth,
  DAY_MARK_LABEL,
} from "@/components/viz/academico/AttendanceMonth";
import type { AttendanceMonth as MonthData } from "@/lib/academics/attendance";
import { attendanceSentences, monthGrid } from "@/lib/academics/figures";
import { formatDateTime, formatShortDate } from "@/lib/format";

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** «mayo de 2027» */
export function monthName(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return `${MONTHS[m - 1]} de ${y}`;
}

/**
 * Bienestar · attendance (v2 §5): this month as one mark per school day, the counts in
 * words (no percentages), who recorded it last, and links to the other months of the year.
 * `hrefFor(month)` builds the link of another month on the page that hosts it.
 */
export function AttendanceSection({
  data,
  name,
  hrefFor,
}: {
  data: MonthData;
  name: string;
  hrefFor: (month: string) => string;
}) {
  const grid = monthGrid(data.days);
  const sentences = attendanceSentences(data.counts);
  return (
    <div className="flex flex-col gap-8">
      <Figure
        eyebrow={`Asistencia · ${monthName(data.month)}`}
        caption={`Cada marca es un día de clases de ${name} este mes, como lo registró su docente. No es una calificación.`}
        source={
          data.lastRecorded
            ? `Registro de asistencia · último: ${formatDateTime(data.lastRecorded.at)}${data.lastRecorded.by ? ` · ${data.lastRecorded.by}` : ""}`
            : "Registro de asistencia · sin registros este mes"
        }
        table={{
          caption: `Asistencia de ${name}, ${monthName(data.month)}`,
          columns: ["Día", "Registro", "Registrado por"],
          rows: data.days.map((d) => [
            formatShortDate(d.day),
            DAY_MARK_LABEL[d.mark],
            d.recordedBy ?? "—",
          ]),
        }}
        surface="paper"
      >
        <div className="flex flex-col gap-6">
          <AttendanceMonth grid={grid} />
          <AttendanceLegend days={data.days} />
        </div>
      </Figure>
      <div className="flex flex-col gap-2">
        {sentences.map((s) => (
          <p key={s} className="m-0 font-voice text-24 leading-[1.2] font-semibold">
            {s}
          </p>
        ))}
        <p className="m-0 pt-2 text-muted">
          Si algo no coincide con lo que usted sabe, avise a la tutoría de la sección.
        </p>
      </div>
      {data.months.length > 1 ? (
        <nav aria-label="Otros meses" className="flex flex-col gap-2">
          <Record>Otros meses</Record>
          <ul className="m-0 flex list-none flex-wrap gap-x-6 p-0">
            {data.months.map((m) => (
              <li key={m}>
                {m === data.month ? (
                  <span
                    aria-current="page"
                    className="flex min-h-[44px] items-center text-[15px] font-medium underline decoration-2 underline-offset-[6px]"
                  >
                    {monthName(m).replace(/ de \d+$/, "")}
                  </span>
                ) : (
                  <Link
                    href={hrefFor(m)}
                    prefetch={false}
                    className="flex min-h-[44px] items-center text-[15px] font-medium text-muted hover:text-night"
                  >
                    {monthName(m).replace(/ de \d+$/, "")}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  );
}
