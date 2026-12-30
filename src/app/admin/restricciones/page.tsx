import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatSection } from "@/lib/format";
import { allergenList } from "@/lib/honest/rules";
import { loadRestrictions, type RestrictionRow } from "@/lib/honest/staff";

import { reviewRestrictionAction } from "../actions";
import {
  AdminPage,
  Block,
  Empty,
  Flash,
  Line,
  Mono,
  darkButton,
  day,
  input,
  one,
  smallButton,
  type SearchParams,
} from "../ui";

export const metadata = { title: "Restricciones alimentarias" };

/**
 * Honest (docs/HONEST.md) · the office confirms what families declare about allergens. A
 * declaration already protects while it waits here; confirming it is what lets a family
 * remove an allergen.
 */
export default async function RestrictionsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const [{ pending, confirmed }, q] = await Promise.all([loadRestrictions(actor), searchParams]);
  return (
    <AdminPage
      icon="bienestar"
      eyebrow="Honest by Paradise"
      title="Restricciones alimentarias"
      lead="Lo que declara la familia protege los pedidos desde ese momento. Aquí se confirma con ella, y solo así se retira un alérgeno."
    >
      <Flash ok={one(q.ok)} error={one(q.error)} />
      <Block title="Por confirmar" count={pending.length}>
        {pending.length === 0 ? <Empty>No hay declaraciones por confirmar.</Empty> : null}
        {pending.map((r) => (
          <Line key={r.id} cols="md:grid-cols-[1fr_1fr_1fr]">
            <Who row={r} />
            <div className="flex flex-col gap-1">
              <span className="font-semibold">{allergenList(r.allergens) || "Ninguno"}</span>
              {r.note ? <span className="text-muted">«{r.note}»</span> : null}
              {r.confirmed ? (
                <span className="text-14 text-muted">
                  Confirmado hoy: {allergenList(r.confirmed) || "ninguno"}
                </span>
              ) : null}
            </div>
            <form action={reviewRestrictionAction} className="flex flex-col gap-2">
              <input type="hidden" name="id" value={r.id} />
              <label className="flex flex-col gap-1 text-14">
                Motivo, si la rechaza
                <input name="motivo" maxLength={200} className={input} />
              </label>
              <div className="flex flex-wrap gap-2">
                <button name="decision" value="confirmar" className={darkButton}>
                  Confirmar
                  <span className="sr-only"> la de {r.student}</span>
                </button>
                <button name="decision" value="rechazar" className={smallButton}>
                  Rechazar
                  <span className="sr-only"> la de {r.student}</span>
                </button>
              </div>
            </form>
          </Line>
        ))}
      </Block>
      <Block title="Confirmadas" count={confirmed.length}>
        {confirmed.length === 0 ? <Empty>Todavía no hay ninguna.</Empty> : null}
        {confirmed.map((r) => (
          <Line key={r.id} cols="md:grid-cols-[1fr_2fr]">
            <Who row={r} />
            <div className="flex flex-col gap-1">
              <span className="font-semibold">{allergenList(r.allergens) || "Ninguno"}</span>
              {r.note ? <span className="text-muted">«{r.note}»</span> : null}
            </div>
          </Line>
        ))}
      </Block>
    </AdminPage>
  );
}

function Who({ row }: { row: RestrictionRow }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-semibold">{row.student}</span>
      <Mono>
        {formatSection(row.section)} · {day(row.at)}
      </Mono>
      <span className="text-14 text-muted">Declaró {row.guardian}</span>
    </div>
  );
}
