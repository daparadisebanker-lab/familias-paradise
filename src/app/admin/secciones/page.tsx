import { Record as RecordText } from "@/components/ui";
import { listSections, listStaff } from "@/lib/admin/people";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { STAFF_ROLES, type StaffRole } from "@/lib/db";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { formatSection, limaParts } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import {
  addAssignmentAction,
  endAssignmentAction,
  setTutorAction,
  updateStaffAction,
} from "../actions";
import {
  AdminPage,
  Block,
  CellLabel,
  Empty,
  Flash,
  Heads,
  input,
  Line,
  one,
  smallButton,
  type SearchParams,
} from "../ui";

export const metadata = { title: "Secciones y personal" };

const ROLE: Record<StaffRole, string> = {
  teacher: "Docente",
  tutor: "Tutora o tutor",
  coordinator: "Coordinación",
  psychology: "Psicología",
  leadership: "Dirección",
  admin: "Oficina (administración)",
  honest_manager: "Honest · administración",
  kitchen: "Honest · cocina",
  distribution: "Honest · distribución",
};
const SEC_COLS =
  "tablet:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,2fr)] lg:items-start";
const STAFF_COLS = "md:grid-cols-[2fr_2fr_120px]";

/** E1-09: who tutors and who teaches each section; staff roles. */
export default async function SectionsPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const params = await searchParams;
  const year = limaParts((await requestClock()).now()).year;
  const [sections, staff] = await Promise.all([listSections(actor, year), listStaff(actor)]);
  const active = staff.filter((s) => s.active);

  return (
    <AdminPage
      icon="seccion"
      eyebrow={`Secciones ${year}`}
      title="Secciones, tutorías y asignaciones."
      lead="La tutora aprueba los Momentos de su sección. Los docentes asignados escriben en ella. Un cambio rige desde la próxima solicitud de esa persona."
    >
      <Flash ok={one(params.ok)} error={one(params.error)} />
      <Block title="Secciones" count={sections.length}>
        <Heads labels={["Sección", "Tutoría", "Docentes"]} cols={SEC_COLS} from="lg" />
        {sections.length === 0 ? (
          <Empty>Este año aún no tiene secciones. Créelas con la importación.</Empty>
        ) : null}
        {sections.map((s) => (
          <Line key={s.id} cols={SEC_COLS} from="lg">
            <div className="flex flex-col gap-1 tablet:col-span-2 lg:col-span-1">
              <span className="font-semibold">{formatSection(s.name)}</span>
              <RecordText>
                {STAGE_LABEL[s.stage]} · {s.students} estudiantes
              </RecordText>
            </div>
            <div className="@container min-w-0">
              <CellLabel from="lg">Tutoría</CellLabel>
              <form
                action={setTutorAction}
                className="flex flex-col gap-2 pt-1 lg:pt-0 @min-[400px]:flex-row"
              >
                <input type="hidden" name="seccion" value={s.id} />
                <label className="flex flex-1 flex-col gap-1 text-14">
                  <span className="sr-only">Tutoría de {s.name}</span>
                  <select name="tutor" defaultValue={s.tutorId ?? ""} className={input}>
                    <option value="">Sin tutoría</option>
                    {active.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.displayName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-1 flex-col gap-1 text-14">
                  <span className="sr-only">Cómo la nombran las familias</span>
                  <select name="titulo" defaultValue={s.tutorTitle ?? ""} className={input}>
                    <option value="">Para las familias: «su tutoría»</option>
                    <option value="tutora">«su tutora»</option>
                    <option value="tutor">«su tutor»</option>
                    <option value="maestra">«su maestra»</option>
                    <option value="maestro">«su maestro»</option>
                  </select>
                </label>
                <button
                  type="submit"
                  className={`${smallButton} self-start @min-[400px]:self-auto`}
                >
                  Guardar
                </button>
              </form>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <CellLabel from="lg">Docentes</CellLabel>
              <ul className="m-0 flex list-none flex-col p-0">
                {s.teachers.length === 0 ? (
                  <li className="text-14 text-muted">Sin docentes asignados</li>
                ) : null}
                {s.teachers.map((t) => (
                  <li key={t.staffId} className="flex items-center justify-between gap-2">
                    <span>
                      {t.name}
                      {t.area ? <span className="text-muted"> · {t.area}</span> : null}
                    </span>
                    <form action={endAssignmentAction}>
                      <input type="hidden" name="seccion" value={s.id} />
                      <input type="hidden" name="personal" value={t.staffId} />
                      <button
                        type="submit"
                        className="min-h-[44px] px-2 text-14 underline underline-offset-4"
                      >
                        Terminar<span className="sr-only"> asignación de {t.name}</span>
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
              <details>
                <summary className="min-h-[44px] cursor-pointer py-3 text-[15px] font-medium underline underline-offset-4">
                  Asignar docente
                </summary>
                <form action={addAssignmentAction} className="flex flex-col gap-2 pt-2">
                  <input type="hidden" name="seccion" value={s.id} />
                  <label className="flex flex-col gap-1 text-14">
                    Persona
                    <select name="personal" required className={input}>
                      {active.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-14">
                    Curso (opcional)
                    <input name="area" maxLength={60} className={input} />
                  </label>
                  <button type="submit" className={smallButton}>
                    Asignar a {s.name}
                  </button>
                </form>
              </details>
            </div>
          </Line>
        ))}
      </Block>

      <Block title="Personal" count={staff.length} id="personal">
        <Heads labels={["Persona", "Rol", ""]} cols={STAFF_COLS} />
        {staff.map((p) => (
          <Line key={p.id} cols={STAFF_COLS}>
            <div className="flex flex-col gap-1">
              <span className={p.active ? "font-semibold" : "font-semibold text-muted"}>
                {p.displayName}
              </span>
              <span className="text-14 break-all text-muted">
                {p.fullName} · {p.email}
              </span>
            </div>
            <form
              action={updateStaffAction}
              className="flex flex-col gap-2 sm:flex-row sm:items-center"
              id={`staff-${p.id}`}
            >
              <input type="hidden" name="personal" value={p.id} />
              <label className="flex flex-1 flex-col text-14">
                <span className="sr-only">Rol de {p.displayName}</span>
                <select name="rol" defaultValue={p.role} className={input}>
                  {STAFF_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE[r]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-h-[44px] items-center gap-2 text-14">
                <input
                  type="checkbox"
                  name="activo"
                  value="si"
                  defaultChecked={p.active}
                  className="size-6 accent-night"
                />
                Con acceso
              </label>
            </form>
            <button type="submit" form={`staff-${p.id}`} className={smallButton}>
              Guardar<span className="sr-only"> {p.displayName}</span>
            </button>
          </Line>
        ))}
      </Block>
    </AdminPage>
  );
}
