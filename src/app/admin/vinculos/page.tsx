import { Record as RecordText } from "@/components/ui";
import { listPendingLinks } from "@/lib/admin/links";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatSection } from "@/lib/format";

import { revokeLinkAction, verifyLinkAction } from "../actions";
import {
  AdminPage,
  darkButton,
  day,
  Empty,
  Flash,
  Heads,
  input,
  Line,
  one,
  smallButton,
  type SearchParams,
} from "../ui";

export const metadata = { title: "Vínculos por verificar" };

const COLS = "md:grid-cols-[2fr_2fr_1fr_280px]";

/** E1-06: the office confirms that each guardian really is the student's guardian. */
export default async function LinksPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const params = await searchParams;
  const links = await listPendingLinks(actor);

  return (
    <AdminPage
      icon="respuesta"
      eyebrow="Vínculos"
      title="Vínculos por verificar."
      lead="Compare con el expediente de matrícula antes de verificar. Al verificar, el apoderado ve los Momentos entregados de ese estudiante. Si no corresponde, retírelo con un motivo."
    >
      <Flash ok={one(params.ok)} error={one(params.error)} />
      <section aria-label="Vínculos pendientes" className="flex flex-col">
        <Heads labels={["Apoderado", "Estudiante", "Pedido", ""]} cols={COLS} />
        {links.length === 0 ? <Empty>No hay vínculos por verificar.</Empty> : null}
        {links.map((l) => (
          <Line key={`${l.guardianId}:${l.studentId}`} cols={COLS}>
            <div className="flex flex-col gap-1">
              <span className="font-semibold">{l.guardianName}</span>
              <span className="text-14 text-muted">
                {l.relationship} · hogar {l.household}
                {l.guardianRef ? ` · ${l.guardianRef}` : ""}
              </span>
              <span className="text-14 break-all text-muted">
                {[l.phone, l.email].filter(Boolean).join(" · ") || "Sin contacto registrado"}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span>{l.studentName}</span>
              <span className="text-14 text-muted">
                {formatSection(l.sectionName)}
                {l.studentRef ? ` · ${l.studentRef}` : ""}
              </span>
              <span className="text-14 text-muted">
                {l.otherVerified === 0
                  ? "Ningún otro apoderado verificado"
                  : `${l.otherVerified} apoderado${l.otherVerified > 1 ? "s" : ""} ya verificado${l.otherVerified > 1 ? "s" : ""}`}
              </span>
            </div>
            <RecordText>{day(l.createdAt)}</RecordText>
            <div className="flex flex-col gap-2 md:items-end">
              <form action={verifyLinkAction}>
                <input type="hidden" name="apoderado" value={l.guardianId} />
                <input type="hidden" name="estudiante" value={l.studentId} />
                <button type="submit" className={darkButton}>
                  Verificar
                </button>
              </form>
              <details className="w-full md:w-[280px]">
                <summary className="min-h-[44px] cursor-pointer py-3 text-[15px] font-medium underline underline-offset-4">
                  Retirar con motivo
                </summary>
                <form action={revokeLinkAction} className="flex flex-col gap-2 pt-2">
                  <input type="hidden" name="apoderado" value={l.guardianId} />
                  <input type="hidden" name="estudiante" value={l.studentId} />
                  <label className="flex flex-col gap-1 text-14">
                    Motivo (lo ve solo la oficina)
                    <input name="motivo" required minLength={5} maxLength={200} className={input} />
                  </label>
                  <button type="submit" className={smallButton}>
                    Retirar el vínculo
                  </button>
                </form>
              </details>
            </div>
          </Line>
        ))}
      </section>
    </AdminPage>
  );
}
