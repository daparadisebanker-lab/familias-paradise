import Link from "next/link";

import { Button, Record as RecordText } from "@/components/ui";
import { ROSTER_COLUMNS, ROSTER_FILES } from "@/lib/admin/roster/format";
import { listImports } from "@/lib/admin/roster/import";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { limaParts } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { dryRunImportAction } from "../actions";
import {
  AdminPage,
  Block,
  Empty,
  Flash,
  Heads,
  input,
  Line,
  Mono,
  one,
  stamp,
  type SearchParams,
} from "../ui";

export const metadata = { title: "Importar nómina" };

const STATUS = {
  simulado: "Simulación sin aplicar",
  aplicado: "Aplicada",
  descartado: "Descartada",
  fallido: "Falló",
} as Record<string, string>;
const HIST_COLS = "md:grid-cols-[2fr_1fr_2fr_120px]";

/** E1-03: upload the school's CSV files, see a dry run, then apply. */
export default async function ImportPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const params = await searchParams;
  const year = limaParts((await requestClock()).now()).year;
  const imports = await listImports(actor);

  return (
    <AdminPage
      icon="evidencia"
      eyebrow="Importar"
      title="Importar la nómina desde archivos CSV."
      lead="Primero se simula: verá qué se crea, qué cambia y qué choca con lo registrado. Nada se escribe hasta que usted aplique. Volver a importar los mismos archivos no cambia nada."
    >
      <Flash ok={one(params.ok)} error={one(params.error)} />
      <form action={dryRunImportAction} className="flex flex-col gap-4 md:max-w-[720px]">
        <label className="flex flex-col gap-1 text-14 md:w-[200px]">
          Año escolar
          <input
            name="anio"
            type="number"
            min={2026}
            max={2100}
            defaultValue={year}
            required
            className={input}
          />
        </label>
        <fieldset className="m-0 flex flex-col border-0 p-0">
          <legend className="pb-2 text-16 font-semibold">Archivos (todos opcionales)</legend>
          {ROSTER_FILES.map((f) => (
            <label
              key={f}
              className="grid grid-cols-1 gap-2 border-t border-line py-3 md:grid-cols-[200px_1fr] md:items-center"
            >
              <span className="font-medium">
                {ROSTER_COLUMNS[f].label}
                <Mono className="block">{f}.csv</Mono>
              </span>
              <input
                type="file"
                name={f}
                accept=".csv,text/csv"
                className="min-h-[44px] text-14 file:mr-3 file:min-h-[44px] file:rounded-pill file:border file:border-night file:bg-transparent file:px-4 file:font-medium"
              />
            </label>
          ))}
        </fieldset>
        <Button type="submit" className="md:w-[320px]">
          Simular la importación
        </Button>
      </form>

      <Block title="Formato de los archivos">
        <p className="m-0 pb-4 text-14 text-muted">
          CSV en UTF-8, separado por comas o por punto y coma, con la primera fila de títulos.
          Teléfonos en formato internacional (+51…). Fechas como AAAA-MM-DD. Puede descargar un
          ejemplo ficticio de cada archivo.
        </p>
        {ROSTER_FILES.map((f) => (
          <details key={f} className="border-t border-line">
            <summary className="flex min-h-[44px] cursor-pointer items-center justify-between gap-4 py-3 font-medium">
              {ROSTER_COLUMNS[f].label}
              <Mono>{f}.csv</Mono>
            </summary>
            <table className="mb-4 w-full border-collapse text-left text-14">
              <thead>
                <tr>
                  <th scope="col" className="py-2 pr-4 font-mono text-11 font-medium uppercase">
                    Columna
                  </th>
                  <th scope="col" className="py-2 pr-4 font-mono text-11 font-medium uppercase">
                    Uso
                  </th>
                  <th
                    scope="col"
                    className="hidden py-2 font-mono text-11 font-medium uppercase md:table-cell"
                  >
                    Ejemplo
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROSTER_COLUMNS[f].columns.map((c) => (
                  <tr key={c.name} className="border-t border-line align-top">
                    <th scope="row" className="py-2 pr-4 font-mono text-12 font-medium">
                      {c.name}
                      {c.required ? "" : " (opcional)"}
                    </th>
                    <td className="py-2 pr-4">{c.help}</td>
                    <td className="hidden py-2 break-all text-muted md:table-cell">{c.example}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <a
              href={`/admin/importar/ejemplo/${f}.csv`}
              className="mb-4 inline-flex min-h-[44px] items-center font-medium underline underline-offset-4"
            >
              Descargar ejemplo de {ROSTER_COLUMNS[f].label.toLowerCase()}
            </a>
          </details>
        ))}
      </Block>

      <Block title="Importaciones recientes" count={imports.length}>
        <Heads labels={["Fecha", "Año", "Resultado", ""]} cols={HIST_COLS} />
        {imports.length === 0 ? <Empty>Aún no hay importaciones.</Empty> : null}
        {imports.map((i) => (
          <Line key={i.id} cols={HIST_COLS}>
            <span>{stamp(i.created_at)}</span>
            <RecordText>{i.school_year}</RecordText>
            <span className="text-14">
              {STATUS[i.status] ?? i.status} · {i.changes ?? 0} cambios
              {i.issues > 0 ? ` · ${i.issues} observaciones` : ""}
            </span>
            <Link
              href={`/admin/importar/${i.id}`}
              className="min-h-[44px] py-3 font-medium underline underline-offset-4"
            >
              Ver informe
            </Link>
          </Line>
        ))}
      </Block>
    </AdminPage>
  );
}
