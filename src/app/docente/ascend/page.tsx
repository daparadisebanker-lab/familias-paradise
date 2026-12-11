import Link from "next/link";

import { AscendRouteCounts, AscendStepCounts } from "@/components/ascend/AscendCounts";
import { StaffPageHead } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { SectionSwitch } from "@/components/docente/SectionSwitch";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { Figure } from "@/components/viz";
import { ascendListLine as listLine } from "@/lib/ascend/copy";
import { tallyPaths } from "@/lib/ascend/counts";
import { formatRecordDate, gradeWord } from "@/lib/ascend/model";
import { loadTutorSections } from "@/lib/ascend/queries";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatSection, numberWord } from "@/lib/format";

export const metadata = { title: "Paradise Ascend en la sección" };

const MAIN = cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER);

/**
 * Paradise Ascend for a tutor's Global Secondary section: how many students have something
 * recorded on each step and about each route (whole numbers), then every student in
 * alphabetical order with what comes next. A list, not a ranking: nobody is ahead or behind.
 * Only for tutors of Global Secondary sections (the only staff who read Ascend records).
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const { seccion } = await searchParams;
  const sections = await loadTutorSections(actor);
  const section = sections.find((s) => s.id === seccion) ?? sections[0];

  if (!section) {
    return (
      <main className={STAFF_GUTTER}>
        <EmptyState page title="Paradise Ascend es parte de Global Secondary.">
          Lo ven los tutores de cada sección de Global Secondary. Usted no tiene una a su cargo.
        </EmptyState>
      </main>
    );
  }

  const paths = section.students.map((s) => s.path);
  const tally = tallyPaths(paths);
  const name = formatSection(section.name);

  return (
    <main className={MAIN}>
      <StaffPageHead
        icon="futuro"
        eyebrow={<>{name} · Global Secondary · Paradise Ascend</>}
        title={`El camino de ${numberWord(tally.total)} estudiantes hacia lo que viene después del colegio.`}
        titleClassName="max-w-[24ch]"
        lead="Cuántos tienen algo registrado en cada paso y sobre cada ruta, y luego cada estudiante por nombre. Una lista, no un ranking: cada uno va a su ritmo."
        meet={{
          icon: "futuro",
          words: "La familia lo ve en Futuro, con lo que puede hacer en casa",
          stage: "global_secondary",
        }}
      >
        <SectionSwitch
          sections={sections.map((s) => ({
            id: s.id,
            name: s.name,
            stage: "global_secondary" as const,
            role: "tutor" as const,
          }))}
          current={section.id}
          base="/docente/ascend"
        />
      </StaffPageHead>

      <SectionFrame
        stage="global_secondary"
        section={section.name}
        role="tutor"
        detail="Paradise Ascend"
        counts={[
          { icon: "estudiante", text: `${tally.total} estudiantes` },
          { icon: "ruta", text: `${tally.total - tally.undecided} con una decisión anotada` },
        ]}
      >
        <Figure
          eyebrow="Por paso"
          headingLevel={2}
          caption={`Estudiantes de ${name} con al menos un registro en cada paso del camino, de ${numberWord(tally.total)}. Cuenta lo registrado, no cómo le va a cada uno. Los pasos de años que vienen están vacíos.`}
        >
          <AscendStepCounts steps={section.steps} byStep={tally.byStep} of={tally.total} />
        </Figure>

        <Figure
          eyebrow="Por ruta"
          headingLevel={2}
          caption="Las tres rutas en el mismo orden, siempre. Ninguna vale más que otra."
        >
          <AscendRouteCounts
            explored={tally.explored}
            decided={tally.decided}
            undecided={tally.undecided}
            total={tally.total}
          />
        </Figure>

        <section aria-labelledby="lista" className="flex flex-col">
          <Eyebrow as="h2" className="pb-3">
            <span id="lista">Cada estudiante, por nombre</span>
          </Eyebrow>
          <ul className="m-0 list-none border-b border-line p-0">
            {section.students.map(({ student, path }) => {
              const last = path.columns.flatMap((c) => c.records).at(-1);
              return (
                <li
                  key={student.id}
                  className="grid grid-cols-1 gap-2 border-t border-line py-4 tablet:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] tablet:gap-8"
                >
                  <div className="flex flex-col gap-1">
                    <Link
                      href={`/docente/estudiante/${student.id}#ascend`}
                      prefetch={false}
                      className="inline-flex min-h-[44px] items-center self-start font-semibold underline-offset-4 transition-state hover:underline"
                    >
                      {student.shortName}
                    </Link>
                    <Record>
                      {last
                        ? `Último registro · ${formatRecordDate(last.on)}`
                        : "Sin registros todavía"}
                    </Record>
                  </div>
                  <div className="flex flex-col gap-1">
                    <p className="m-0">{listLine(path)}</p>
                    <p className="m-0 text-14 text-muted">
                      {path.next
                        ? `Lo que sigue: ${path.next.step.title} (${gradeWord(path.next.step.grade)}).`
                        : "Todos los pasos tienen algo registrado."}
                      {path.questions.length > 0
                        ? ` ${path.questions.length === 1 ? "Una pregunta abierta." : `${numberWord(path.questions.length, true)} preguntas abiertas.`}`
                        : null}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </SectionFrame>
    </main>
  );
}
