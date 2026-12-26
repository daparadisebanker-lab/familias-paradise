import Link from "next/link";

import { AUDIT_PAGE, auditFilterSchema, listAudit } from "@/lib/admin/audit";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";

import {
  AdminPage,
  CellLabel,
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

export const metadata = { title: "Registro de actividad" };

const COLS = "md:grid-cols-[200px_1fr_1fr_2fr]";
const WHO = {
  guardian: "Apoderado",
  staff: "Personal",
  student: "Estudiante",
  system: "Sistema",
  anonymous: "Sin sesión",
} as Record<string, string>;
const DETAIL = {
  fields: "campos",
  reason: "motivo",
  via: "vía",
  student_id: "estudiante",
  section_id: "sección",
  guardian_id: "apoderado",
  staff_id: "personal",
} as Record<string, string>;

/**
 * E1-09: the audit log viewer. Shows who did what to which record, and the names of the
 * fields changed; never the values, and never window or reply content.
 */
export default async function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const params = await searchParams;
  const parsed = auditFilterSchema.safeParse({
    action: one(params.accion) || undefined,
    actorKind: one(params.quien) || undefined,
    entity: one(params.registro) || undefined,
    from: one(params.desde) || undefined,
    to: one(params.hasta) || undefined,
    before: one(params.antes) || undefined,
  });
  const filter = parsed.success ? parsed.data : {};
  const rows = await listAudit(actor, filter);
  const next = new URLSearchParams();
  for (const k of ["accion", "quien", "registro", "desde", "hasta"])
    if (one(params[k])) next.set(k, one(params[k]));
  const last = rows.at(-1);
  if (last) next.set("antes", String(last.id));

  return (
    <AdminPage
      icon="hilo"
      eyebrow="Registro"
      title="Registro de actividad."
      lead="Quién hizo qué y cuándo. Se ven los nombres de los campos que cambiaron, nunca su contenido. El registro no se puede editar ni borrar."
    >
      {!parsed.success ? <Flash error="datos" /> : null}
      <form
        role="search"
        action="/admin/registro"
        className="grid grid-cols-1 gap-3 tablet:grid-cols-3 tablet:items-end lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]"
      >
        <label className="flex flex-col gap-1 text-14">
          Acción (empieza por)
          <input
            name="accion"
            defaultValue={one(params.accion)}
            placeholder="guardian_students"
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-14">
          Quién
          <select name="quien" defaultValue={one(params.quien)} className={input}>
            <option value="">Todos</option>
            {Object.entries(WHO).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-14">
          Registro
          <input name="registro" defaultValue={one(params.registro)} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-14">
          Desde
          <input type="date" name="desde" defaultValue={one(params.desde)} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-14">
          Hasta
          <input type="date" name="hasta" defaultValue={one(params.hasta)} className={input} />
        </label>
        <button type="submit" className={smallButton}>
          Filtrar
        </button>
      </form>

      <section aria-label="Actividad" className="flex flex-col">
        <Heads labels={["Cuándo (Lima)", "Quién", "Acción", "Detalle"]} cols={COLS} />
        {rows.length === 0 ? <Empty>No hay actividad con ese filtro.</Empty> : null}
        {rows.map((r) => (
          <Line key={r.id} cols={COLS} className="py-3 md:items-start">
            <Mono className="md:whitespace-nowrap">{stamp(r.at)}</Mono>
            <span className="text-14">
              <CellLabel>Quién</CellLabel>
              {r.actorName ?? WHO[r.actorKind] ?? r.actorKind}
              {r.actorName ? (
                <span className="text-muted"> · {WHO[r.actorKind] ?? r.actorKind}</span>
              ) : null}
            </span>
            <span className="type-record text-12 break-all">
              <CellLabel>Acción</CellLabel>
              {r.action}
            </span>
            <span className="text-14 break-all text-muted">
              <CellLabel>Detalle</CellLabel>
              {[
                r.entity ? `${r.entity}${r.entityId ? ` ${r.entityId.slice(0, 8)}` : ""}` : null,
                ...Object.entries(r.detail).map(([k, v]) => `${DETAIL[k] ?? k}: ${v}`),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </Line>
        ))}
      </section>
      {rows.length === AUDIT_PAGE ? (
        <Link
          href={`/admin/registro?${next.toString()}`}
          className="min-h-[44px] self-start py-3 font-medium underline underline-offset-4"
        >
          Ver más antiguos
        </Link>
      ) : null}
    </AdminPage>
  );
}
