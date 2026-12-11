import Link from "next/link";

import { listRequests } from "@/lib/admin/requests";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

import { resolveRequestAction } from "../actions";
import {
  AdminPage,
  Empty,
  Flash,
  Heads,
  input,
  Line,
  Mono,
  one,
  smallButton,
  stamp,
  type SearchParams,
} from "../ui";

export const metadata = { title: "Solicitudes de datos" };

const COLS =
  "tablet:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,2fr)_280px]";
const KIND = { exportacion: "Descarga de datos", eliminacion: "Borrado de datos" } as const;
const STATUS = {
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  atendida: "Atendida",
  rechazada: "No procede",
} as const;

/**
 * E1-08: deletion requests and the record of data downloads. A deletion request is only a
 * record; the office carries it out by hand after checking what must be kept.
 */
export default async function RequestsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const params = await searchParams;
  const all = one(params.ver) === "todas";
  const requests = await listRequests(actor, { open: !all });

  return (
    <AdminPage
      icon="comunicacion"
      eyebrow="Solicitudes"
      title={all ? "Todas las solicitudes." : "Solicitudes abiertas."}
      lead="Un pedido de borrado no borra nada por sí solo. Revise qué datos deben conservarse, haga el borrado con el equipo técnico y luego márquelo como atendido. Si no procede, explique por qué."
      aside={
        <Link
          href={all ? "/admin/solicitudes" : "/admin/solicitudes?ver=todas"}
          className="min-h-[44px] py-3 font-medium underline underline-offset-4"
        >
          {all ? "Ver solo las abiertas" : "Ver todas, también las descargas"}
        </Link>
      }
    >
      <Flash ok={one(params.ok)} error={one(params.error)} />
      <section aria-label="Solicitudes" className="flex flex-col">
        <Heads labels={["Tipo", "Quién y qué", "Estado", ""]} cols={COLS} from="lg" />
        {requests.length === 0 ? (
          <Empty>{all ? "Aún no hay solicitudes." : "No hay solicitudes abiertas."}</Empty>
        ) : null}
        {requests.map((r) => {
          const open = r.status === "pendiente" || r.status === "en_proceso";
          return (
            <Line key={r.id} cols={COLS} from="lg" className="lg:items-start">
              <div className="flex flex-col gap-1">
                <span className="font-semibold">{KIND[r.kind]}</span>
                <Mono>{stamp(r.requestedAt)}</Mono>
              </div>
              <div className="flex flex-col gap-1">
                <span>{r.guardianName}</span>
                <span className="text-14 text-muted">
                  {r.studentName
                    ? `Solo los datos de ${r.studentName}`
                    : "Sus datos y los de todos sus hijos"}
                </span>
                {r.note ? <span className="text-14">«{r.note}»</span> : null}
              </div>
              <div className="flex flex-col gap-1">
                <span className={open ? "font-medium text-danger" : ""}>{STATUS[r.status]}</span>
                {r.resolvedAt ? (
                  <span className="text-14 text-muted">
                    {stamp(r.resolvedAt)}
                    {r.resolvedBy ? ` · ${r.resolvedBy}` : ""}
                  </span>
                ) : null}
                {r.resolutionNote ? <span className="text-14">{r.resolutionNote}</span> : null}
              </div>
              {open ? (
                <form action={resolveRequestAction} className="flex flex-col gap-2 lg:w-[280px]">
                  <input type="hidden" name="solicitud" value={r.id} />
                  <label className="flex flex-col gap-1 text-14">
                    Nuevo estado
                    <select name="estado" defaultValue="en_proceso" className={input}>
                      {r.status === "pendiente" ? (
                        <option value="en_proceso">En proceso</option>
                      ) : null}
                      <option value="atendida">Atendida</option>
                      <option value="rechazada">No procede</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-14">
                    Nota (obligatoria si no procede)
                    <input name="nota" maxLength={300} className={input} />
                  </label>
                  <button type="submit" className={smallButton}>
                    Guardar
                  </button>
                </form>
              ) : (
                <span />
              )}
            </Line>
          );
        })}
      </section>
    </AdminPage>
  );
}
