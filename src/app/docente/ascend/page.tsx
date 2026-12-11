import Link from "next/link";

import { AscendRouteCounts, AscendStepCounts } from "@/components/ascend/AscendCounts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { Figure } from "@/components/viz";
import { ascendListLine as listLine } from "@/lib/ascend/copy";
import { tallyPaths } from "@/lib/ascend/counts";
import { formatRecordDate, gradeWord } from "@/lib/ascend/model";
import { loadTutorSections } from "@/lib/ascend/queries";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { formatSection, numberWord } from "@/lib/format";

export const metadata = { title: "Paradise Ascend en la sección" };

const MAIN = cn("flex flex-col gap-12 pt-12 pb-16", STAFF_GUTTER);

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
    <main data-stage={STAGE_ATTR.global_secondary} className={MAIN}>
      <header className="flex flex-col gap-4">
        <Eyebrow>{name} · Global Secondary · Paradise Ascend</Eyebrow>
        <h1 className="m-0 max-w-[24ch] font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] xl:text-48">
          El camino de {numberWord(tally.total)} estudiantes hacia lo que viene después del colegio.
        </h1>
        <p className="m-0 max-w-[60ch] text-muted">
          Cuántos tienen algo registrado en cada paso y sobre cada ruta, y luego cada estudiante por
          nombre. Una lista, no un ranking: cada uno va a su ritmo.
        </p>
        {sections.length > 1 ? (
          <nav aria-label="Secciones" className="flex flex-wrap gap-x-6 text-[15px]">
            {sections.map((s) => (
              <Link
                key={s.id}
                href={`/docente/ascend?seccion=${s.id}`}
                aria-current={s.id === section.id ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] items-center underline-offset-4 transition-state hover:underline",
                  s.id === section.id ? "font-semibold underline" : "text-muted",
                )}
              >
                {formatSection(s.name)}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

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
    </main>
  );
}
