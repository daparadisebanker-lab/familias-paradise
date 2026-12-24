import Link from "next/link";

import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { StageScope } from "@/components/stage";
import { EmptyState, cn } from "@/components/ui";
import { ArrowCircle, Initials, Pill, PillSwitch } from "@/components/vivo";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { formatSection, limaParts } from "@/lib/format";
import { loadClass } from "@/lib/profile/store";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: staffTitle("Estudiantes") };

/** SW-09 · a section's students; each one opens their profile. */
export default async function ClassPage({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string | string[] }>;
}) {
  const actor = await requireStaff(AREA_ROLES.perfil);
  const asked = (await searchParams).seccion;
  const year = limaParts((await requestClock()).now()).year;
  const { sections, section, students } = await loadClass(
    actor,
    typeof asked === "string" ? asked : undefined,
    year,
  );
  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="seccion"
        eyebrow={section ? `Estudiantes · ${STAGE_LABEL[section.stage]}` : "Estudiantes"}
        title={section ? formatSection(section.name) : "Sus estudiantes"}
        titleClassName="tablet:text-60"
        lead="Elija a un estudiante para abrir su perfil: su familia, sus cursos y su vida en el colegio."
      />
      {section ? (
        <>
          {sections.length > 1 ? (
            <PillSwitch
              label="Secciones"
              items={sections.map((s) => ({
                href: `/perfil?seccion=${s.id}`,
                label: formatSection(s.name),
                current: s.id === section.id,
              }))}
            />
          ) : null}
          {students.length ? (
            <StageScope stage={section.stage} variant="personal">
              <ul
                className="m-0 grid list-none grid-cols-1 gap-2 p-0 tablet:grid-cols-2 lg:grid-cols-3"
                data-class
              >
                {students.map((s) => (
                  <li key={s.id} className="flex min-w-0">
                    <Link
                      href={`/perfil/${s.id}`}
                      prefetch={false}
                      className="flex min-h-[80px] w-full min-w-0 items-center gap-4 rounded-block surface-paper px-4 py-3 no-underline underline-offset-4 hover:underline"
                    >
                      <Initials name={s.name} />
                      <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                        <span className="font-voice text-24 leading-[1.1] font-semibold">
                          {s.name}
                        </span>
                        {s.nobodyToCall ? <Pill>Falta a quién llamar</Pill> : null}
                      </span>
                      <ArrowCircle />
                    </Link>
                  </li>
                ))}
              </ul>
            </StageScope>
          ) : (
            <EmptyState title="Esta sección no tiene estudiantes.">
              Aparecen cuando la oficina importa la nómina.
            </EmptyState>
          )}
        </>
      ) : (
        <EmptyState title="Todavía no tiene una sección.">
          La oficina asigna las secciones. Cuando lo haga, sus estudiantes aparecen aquí.
        </EmptyState>
      )}
    </main>
  );
}
