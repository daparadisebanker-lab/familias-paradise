import { Record as RecordText } from "@/components/ui";
import { listSections, listStudents } from "@/lib/admin/people";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatSection, limaParts } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { setPronounAction, withdrawStudentAction } from "../actions";
import {
  AdminPage,
  CellLabel,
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

export const metadata = { title: "Nómina" };

const COLS =
  "tablet:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,2fr)_260px]";
const LINK_WORD = { verificado: "verificado", pendiente: "por verificar", retirado: "retirado" };

/** E1-09 roster and E1-10 withdrawal. */
export default async function RosterPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const params = await searchParams;
  const year = limaParts((await requestClock()).now()).year;
  const sectionId = one(params.seccion);
  const q = one(params.q).slice(0, 60);
  const withdrawn = one(params.retirados) === "si";
  const [sections, students] = await Promise.all([
    listSections(actor, year),
    listStudents(actor, {
      sectionId: sectionId || undefined,
      q: q || undefined,
      includeWithdrawn: withdrawn,
    }),
  ]);
  const back = `/admin/nomina?seccion=${encodeURIComponent(sectionId)}&q=${encodeURIComponent(q)}${withdrawn ? "&retirados=si" : ""}`;

  return (
    <AdminPage
      icon="estudiante"
      eyebrow={`Nómina ${year}`}
      title="Estudiantes y sus apoderados."
      lead="Los cambios de nómina llegan por la importación. Aquí puede buscar a un estudiante y registrar un retiro."
    >
      <Flash ok={one(params.ok)} error={one(params.error)} />
      <form
        role="search"
        className="grid grid-cols-1 gap-3 tablet:grid-cols-2 md:flex md:flex-row md:items-end"
        action="/admin/nomina"
      >
        <label className="flex flex-col gap-1 text-14 md:w-[240px]">
          Sección
          <select name="seccion" defaultValue={sectionId} className={input}>
            <option value="">Todas</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-14 md:w-[280px]">
          Nombre o código
          <input name="q" defaultValue={q} className={input} />
        </label>
        <label className="flex min-h-[44px] items-center gap-2 text-14">
          <input
            type="checkbox"
            name="retirados"
            value="si"
            defaultChecked={withdrawn}
            className="size-6 accent-night"
          />
          Incluir retirados
        </label>
        <button type="submit" className={smallButton}>
          Buscar
        </button>
      </form>

      <section aria-label="Estudiantes" className="flex flex-col">
        <Heads labels={["Estudiante", "Sección", "Apoderados", ""]} cols={COLS} from="lg" />
        {students.length === 0 ? <Empty>No hay estudiantes con ese filtro.</Empty> : null}
        {students.map((s) => (
          <Line key={s.id} cols={COLS} from="lg">
            <div className="flex flex-col gap-1 tablet:row-span-3 lg:row-span-1">
              <span className="font-semibold">
                {s.lastName}, {s.firstName}
              </span>
              <RecordText>{s.ref ?? "Sin código"}</RecordText>
              <form action={setPronounAction} className="flex flex-wrap items-end gap-2 pt-1">
                <input type="hidden" name="estudiante" value={s.id} />
                <input type="hidden" name="volver" value={back} />
                <label className="flex min-w-[10rem] flex-1 flex-col gap-1 text-14">
                  <span>En los textos a la familia</span>
                  <select name="pronombre" defaultValue={s.pronoun ?? ""} className={input}>
                    <option value="">Sin dato: texto neutro</option>
                    <option value="ella">ella</option>
                    <option value="el">él</option>
                  </select>
                </label>
                <button type="submit" className={smallButton}>
                  Guardar
                </button>
              </form>
            </div>
            <span>
              <CellLabel from="lg">Sección</CellLabel>
              {formatSection(s.sectionName)}
            </span>
            <div className="flex flex-col gap-1">
              <CellLabel from="lg">Apoderados</CellLabel>
              <ul className="m-0 flex list-none flex-col gap-1 p-0 text-14">
                {s.guardians.length === 0 ? <li className="text-muted">Sin apoderados</li> : null}
                {s.guardians.map((g, i) => (
                  <li key={i}>
                    {g.name} ({g.relationship}) ·{" "}
                    <span
                      className={
                        g.status === "pendiente" ? "font-medium text-danger" : "text-muted"
                      }
                    >
                      {LINK_WORD[g.status]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:w-[260px] lg:text-right">
              {s.withdrawnAt ? (
                <RecordText>Retirado el {day(s.withdrawnAt)}</RecordText>
              ) : (
                <details>
                  <summary className="min-h-[44px] cursor-pointer py-3 text-[15px] font-medium underline underline-offset-4">
                    Registrar retiro
                  </summary>
                  <form
                    action={withdrawStudentAction}
                    className="flex flex-col gap-2 pt-2 text-left"
                  >
                    <input type="hidden" name="estudiante" value={s.id} />
                    <input type="hidden" name="volver" value={back} />
                    <p className="m-0 text-14 text-muted">
                      Se terminan sus vínculos, su cuenta queda desactivada y empieza el plazo de
                      conservación. No se borra nada ahora.
                    </p>
                    <label className="flex min-h-[44px] items-center gap-2 text-14">
                      <input
                        type="checkbox"
                        name="confirmo"
                        value="si"
                        required
                        className="size-6 accent-night"
                      />
                      Confirmo el retiro de {s.firstName}
                    </label>
                    <button type="submit" className={smallButton}>
                      Retirar
                    </button>
                  </form>
                </details>
              )}
            </div>
          </Line>
        ))}
      </section>
    </AdminPage>
  );
}
