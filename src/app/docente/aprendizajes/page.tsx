import { StaffPageHead } from "@/components/docente/parts";
import { SectionFrame } from "@/components/docente/SectionFrame";
import { SectionSwitch, switchSections } from "@/components/docente/SectionSwitch";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { StageIcon } from "@/components/stage/icons/StageIcon";
import { Button, EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { mySections } from "@/lib/academics/attendance";
import { bimesterName } from "@/lib/academics/bimesters";
import { loadTeacherLearning } from "@/lib/academics/learning";
import { GRADING_SCALE } from "@/lib/academics/scale";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, formatSection, formatShortDate, limaDateKey } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { EvidenceForm, ResultForm } from "./LearningForms";

export const metadata = { title: "Aprendizajes" };

const field =
  "min-h-[44px] w-full rounded-block border border-edge bg-paper surface-well px-3 text-16 text-night focus-visible:outline-2 focus-visible:outline-offset-2";

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

/**
 * v2 §5 · the teacher records learning: choose a student and a course (a plain GET form,
 * so the choice is in the URL), then add an evidence entry or the bimester result. The
 * last records of that student and course sit beside the forms, so the teacher sees what
 * the family will read.
 */
export default async function TeacherLearningPage({
  searchParams,
}: {
  searchParams: Promise<{
    seccion?: string | string[];
    estudiante?: string | string[];
    curso?: string | string[];
  }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const params = await searchParams;
  const sections = await mySections(actor);
  const section = sections.find((s) => s.id === one(params.seccion)) ?? sections[0] ?? null;
  const ctx = section
    ? await loadTeacherLearning(actor, section.id, one(params.estudiante), one(params.curso), today)
    : null;
  const student = ctx?.students.find((s) => s.id === one(params.estudiante)) ?? null;
  const subject = ctx?.subjects.find((s) => s.id === one(params.curso)) ?? null;
  const scale = GRADING_SCALE.levels.map((l) => ({ value: l.value, name: l.name }));
  const current = subject
    ? (ctx?.results.find((r) => r.bimester === ctx.now.bimester)?.value ?? null)
    : null;

  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
      <StaffPageHead
        icon="evidencia"
        eyebrow={`Aprendizajes · ${ctx ? bimesterName(ctx.now.bimester) : formatShortDate(today)}`}
        title="Registrar lo que observó"
        lead="Una evidencia es algo que alguien pudo ver: qué hizo, cuándo. El resultado del bimestre usa la escala del colegio."
        meet={{
          icon: "aprendizajes",
          words: "La familia lo lee en Aprendizajes, con la fecha y su nombre",
          stage: section?.stage ?? "host",
        }}
      >
        <SectionSwitch
          sections={switchSections(sections)}
          current={section?.id ?? null}
          base="/docente/aprendizajes"
        />
      </StaffPageHead>

      {!section || !ctx ? (
        <EmptyState title="No tiene secciones asignadas.">
          Cuando coordinación le asigne una sección, podrá registrar aprendizajes aquí.
        </EmptyState>
      ) : (
        <SectionFrame
          stage={section.stage}
          section={section.name}
          role={section.tutor ? "tutor" : "teacher"}
          detail={bimesterName(ctx.now.bimester)}
          counts={[
            { icon: "estudiante", text: `${ctx.students.length} estudiantes` },
            { icon: "resultado", text: `${ctx.subjects.length} cursos` },
          ]}
        >
          <form
            method="get"
            action="/docente/aprendizajes"
            className="grid max-w-[880px] grid-cols-1 gap-3 tablet:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] tablet:items-end"
            data-learning-pick
          >
            <input type="hidden" name="seccion" value={section.id} />
            <label htmlFor="estudiante" className="flex flex-col gap-2">
              <span className="text-14 font-medium">
                Estudiante de {formatSection(section.name)}
              </span>
              <select
                id="estudiante"
                name="estudiante"
                defaultValue={student?.id ?? ""}
                required
                className={field}
              >
                <option value="" disabled>
                  Elija
                </option>
                {ctx.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="curso" className="flex flex-col gap-2">
              <span className="text-14 font-medium">Curso</span>
              <select
                id="curso"
                name="curso"
                defaultValue={subject?.id ?? ""}
                required
                className={field}
              >
                <option value="" disabled>
                  Elija
                </option>
                {ctx.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" variant="secondary">
              Abrir
            </Button>
          </form>

          {!student || !subject ? (
            <p className="m-0 max-w-[60ch] text-muted">
              Elija un estudiante y un curso para registrar una evidencia o el resultado del
              bimestre.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
              <section aria-labelledby="evidencia" className="flex min-w-0 flex-col gap-6">
                <h2
                  id="evidencia"
                  className="m-0 flex items-center gap-3 font-voice text-30 leading-[1.1] font-semibold tracking-[-0.01em]"
                >
                  <StageIcon name="evidencia" stage={section.stage} size={24} />
                  {student.firstName} · {subject.name}
                </h2>
                <EvidenceForm
                  key={`${student.id}:${subject.id}`}
                  studentId={student.id}
                  subjectId={subject.id}
                  bimester={ctx.now.bimester}
                  scale={scale}
                  scaleLabel={GRADING_SCALE.staffLabel}
                  today={today}
                  statements={ctx.statements}
                />
              </section>
              <div className="flex min-w-0 flex-col gap-12">
                <section aria-labelledby="resultado" className="flex flex-col gap-6">
                  <h2 id="resultado" className="m-0 flex items-center gap-3 text-20 font-semibold">
                    <StageIcon name="resultado" stage={section.stage} size={24} />
                    Resultado del bimestre
                  </h2>
                  <ResultForm
                    key={`r:${student.id}:${subject.id}`}
                    studentId={student.id}
                    subjectId={subject.id}
                    bimester={ctx.now.bimester}
                    scale={scale}
                    scaleLabel={GRADING_SCALE.staffLabel}
                    current={current}
                  />
                </section>
                <section aria-labelledby="recientes" className="flex flex-col gap-3">
                  <Eyebrow as="h2">
                    <span id="recientes">Lo último registrado</span>
                  </Eyebrow>
                  {ctx.recent.length === 0 && ctx.results.length === 0 ? (
                    <p className="m-0 text-muted">Todavía no hay registros en este curso.</p>
                  ) : (
                    <ul className="m-0 list-none border-b border-line p-0">
                      {ctx.recent.map((e) => (
                        <li key={e.id} className="flex flex-col gap-1 border-t border-line py-3">
                          <p className="m-0">{e.what}</p>
                          <Record>
                            {formatShortDate(e.observedOn)} · {bimesterName(e.bimester)}
                            {e.recordedBy ? ` · ${e.recordedBy}` : ""}
                            {e.scale ? ` · ${e.scale.value} ${e.scale.name}` : ""}
                          </Record>
                        </li>
                      ))}
                      {ctx.results.map((r) => (
                        <li
                          key={`r${r.bimester}`}
                          className="flex flex-col gap-1 border-t border-line py-3"
                        >
                          <p className="m-0">
                            Resultado del {bimesterName(r.bimester)}: {r.value} · {r.name}
                          </p>
                          <Record>
                            {formatDateTime(r.recordedAt)}
                            {r.recordedBy ? ` · ${r.recordedBy}` : ""}
                          </Record>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}
        </SectionFrame>
      )}
    </main>
  );
}
