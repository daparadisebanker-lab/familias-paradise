import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { Button } from "@/components/ui";
import { ISSUE_COPY, ROSTER_COLUMNS } from "@/lib/admin/roster/format";
import { getImport } from "@/lib/admin/roster/import";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

import { applyImportAction, discardImportAction } from "../../actions";
import {
  AdminPage,
  Block,
  Empty,
  Flash,
  Heads,
  Line,
  Mono,
  one,
  smallButton,
  stamp,
  type SearchParams,
} from "../../ui";

export const metadata = { title: "Informe de importación" };

const ENTITY = {
  seccion: "Secciones",
  personal: "Personal",
  asignacion: "Asignaciones",
  estudiante: "Estudiantes",
  apoderado: "Apoderados",
  vinculo: "Vínculos",
} as const;
const ACTION = { crear: "Crear", actualizar: "Actualizar", sin_cambios: "Sin cambios" } as const;
const COUNT_COLS =
  "grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))] tablet:grid-cols-[minmax(0,3fr)_repeat(3,minmax(0,1fr))]";
const ISSUE_COLS = "md:grid-cols-[1fr_96px_1fr_3fr]";
const CHANGE_COLS = "md:grid-cols-[1fr_1fr_2fr_2fr]";

/** E1-03: the dry-run report. Creates, updates and conflicts before anything is written. */
export default async function ImportReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const query = await searchParams;
  const imp = await getImport(actor, id.data);
  if (!imp) notFound();
  const { counts, issues } = imp.report;
  const errors = issues.filter((i) => i.level === "error");
  const conflicts = issues.filter((i) => i.level === "conflict");
  const pending = imp.status === "simulado";
  const blocked = issues.length > 0;

  return (
    <AdminPage
      icon="evidencia"
      eyebrow={`Importación ${imp.school_year} · ${stamp(imp.created_at)}`}
      title={
        imp.status === "aplicado"
          ? "Importación aplicada."
          : imp.status === "descartado"
            ? "Simulación descartada."
            : blocked
              ? "Hay que corregir los archivos."
              : "Simulación lista para aplicar."
      }
      lead={
        pending
          ? blocked
            ? `${errors.length} ${errors.length === 1 ? "error" : "errores"} y ${conflicts.length} ${conflicts.length === 1 ? "conflicto" : "conflictos"}. Corríjalos en los archivos y vuelva a simular; no se puede aplicar una parte.`
            : "Revise los cambios. Al aplicar, todo se escribe en una sola operación y queda registrado."
          : imp.applied_at
            ? `Aplicada el ${stamp(imp.applied_at)}.`
            : undefined
      }
    >
      <Flash ok={one(query.ok)} error={one(query.error)} />

      <Block title="Resumen">
        <div aria-hidden="true" className={`grid gap-2 pb-2 tablet:gap-4 ${COUNT_COLS}`}>
          <Mono>Registro</Mono>
          <Mono>Crear</Mono>
          <Mono>Actualizar</Mono>
          <Mono>Sin cambios</Mono>
        </div>
        {(Object.keys(ENTITY) as (keyof typeof ENTITY)[]).map((e) => (
          <div
            key={e}
            className={`grid gap-2 border-t border-line py-3 tablet:gap-4 ${COUNT_COLS}`}
          >
            <span className="min-w-0 text-14 font-medium tablet:text-16">{ENTITY[e]}</span>
            {(["crear", "actualizar", "sin_cambios"] as const).map((a) => (
              <span key={a} className={counts[e][a] === 0 ? "text-muted" : "font-semibold"}>
                <span className="sr-only">{ACTION[a]}: </span>
                {counts[e][a]}
              </span>
            ))}
          </div>
        ))}
      </Block>

      {issues.length > 0 ? (
        <Block title="Errores y conflictos" count={issues.length}>
          <Heads labels={["Archivo", "Fila", "Columna", "Qué pasa"]} cols={ISSUE_COLS} />
          {issues.map((i, n) => (
            <Line key={n} cols={ISSUE_COLS}>
              <span>{ROSTER_COLUMNS[i.file].label}</span>
              <Mono>Fila {i.line}</Mono>
              <Mono>{i.field ?? "—"}</Mono>
              <span>
                <span
                  className={i.level === "error" ? "font-semibold text-danger" : "font-semibold"}
                >
                  {i.level === "error" ? "Error" : "Conflicto"}.
                </span>{" "}
                {ISSUE_COPY[i.code]}
              </span>
            </Line>
          ))}
        </Block>
      ) : null}

      {pending ? (
        <Block title="Cambios que se escribirían" count={imp.changes.length}>
          <Heads labels={["Registro", "Acción", "Clave", "Campos"]} cols={CHANGE_COLS} />
          {imp.changes.length === 0 ? (
            <Empty>Nada cambia: la nómina ya coincide con los archivos.</Empty>
          ) : null}
          {imp.changes.map((c, n) => (
            <Line key={n} cols={CHANGE_COLS}>
              <span>{ENTITY[c.entity as keyof typeof ENTITY] ?? c.entity}</span>
              <span className="font-medium">
                {ACTION[c.action as keyof typeof ACTION] ?? c.action}
              </span>
              <Mono className="break-all">{c.key}</Mono>
              <span className="text-14 text-muted">{c.fields.join(", ") || "—"}</span>
            </Line>
          ))}
        </Block>
      ) : null}

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        {pending && !blocked && imp.changes.length > 0 ? (
          <form action={applyImportAction} className="md:w-[320px]">
            <input type="hidden" name="importacion" value={imp.id} />
            <Button type="submit">
              {imp.changes.length === 1
                ? "Aplicar 1 cambio"
                : `Aplicar ${imp.changes.length} cambios`}
            </Button>
          </form>
        ) : null}
        {pending ? (
          <form action={discardImportAction}>
            <input type="hidden" name="importacion" value={imp.id} />
            <button type="submit" className={smallButton}>
              Descartar la simulación
            </button>
          </form>
        ) : null}
        <Link
          href="/admin/importar"
          className="min-h-[44px] py-3 font-medium underline underline-offset-4"
        >
          Volver a Importar
        </Link>
      </div>
    </AdminPage>
  );
}
