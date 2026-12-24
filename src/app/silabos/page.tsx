import Link from "next/link";

import { StaffPageHead } from "@/components/docente/parts";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { CourseTile, StateSquare } from "@/components/silabos/CourseCover";
import { SubjectIcon } from "@/components/silabos/SubjectArt";
import { EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { ArrowCircle, PillSwitch } from "@/components/vivo";
import { bimesterName } from "@/lib/academics/bimesters";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { staffTitle } from "@/lib/brand";
import { STAGE_LABEL } from "@/lib/domain/enums";
import { numberWord } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { courseSlug, gradeWords } from "@/lib/syllabus/model";
import { loadCourses, stateOf, type CourseCard } from "@/lib/syllabus/store";

export const metadata = { title: staffTitle("Sílabos") };

const gradeKey = (c: Pick<CourseCard, "stage" | "grade">) => `${c.stage}-${c.grade}`;

/**
 * SW-08 · the syllabi: first what waits for this person's review, then the courses they
 * write, then every course of a grade, each with its own cover.
 */
export default async function SyllabiPage({
  searchParams,
}: {
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>;
}) {
  const actor = await requireStaff(AREA_ROLES.silabos);
  const { courses, now } = await loadCourses(actor, (await requestClock()).now());
  const asked = (await searchParams).grado;
  const mine = courses.filter((c) => c.writes);
  const review = courses.flatMap((c) =>
    c.reviews
      ? c.bimesters.filter((b) => b.making === "en_revision").map((b) => ({ c, b: b.bimester }))
      : [],
  );
  const grades = [...new Map(courses.map((c) => [gradeKey(c), c])).values()];
  const grade =
    grades.find((g) => gradeKey(g) === asked) ??
    grades.find((g) => gradeKey(g) === (mine[0] && gradeKey(mine[0]))) ??
    grades[0];
  // The person's own courses are already above.
  const shown = courses.filter((c) => !c.writes && grade && gradeKey(c) === gradeKey(grade));
  const toWrite = mine.filter((c) => {
    const s = stateOf(c.bimesters[now.bimester - 1]!);
    return s === "vacio" || s === "borrador";
  }).length;
  const title = review.length
    ? review.length === 1
      ? "Un sílabo espera su revisión."
      : `${numberWord(review.length, true, "m")} sílabos esperan su revisión.`
    : mine.length === 0
      ? "Lo que cada curso trabaja este año."
      : toWrite === 0
        ? "Sus cursos de este bimestre están escritos."
        : toWrite === 1
          ? "Le falta un curso de este bimestre."
          : `Le faltan ${numberWord(toWrite, false, "m")} cursos de este bimestre.`;
  return (
    <main
      className={cn("flex flex-col gap-12 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}
      data-live-kinds="silabo"
    >
      <StaffPageHead
        icon="silabo"
        eyebrow={`Sílabos · ${bimesterName(now.bimester)}`}
        title={title}
        lead="Un sílabo por curso y grado, compartido por sus secciones. Se escribe aquí o se pega como texto, y coordinación lo publica."
        meet={{ icon: "aprendizajes", words: "La familia lee la versión corta en Aprendizajes" }}
      />
      {review.length ? (
        <section className="flex flex-col gap-3" data-review-queue>
          <Eyebrow as="h2">Esperan su revisión</Eyebrow>
          <ul className="m-0 list-none rounded-panel surface-paper px-4 py-1 tablet:px-6">
            {review.map(({ c, b }) => (
              <li key={`${c.id}:${b}`} className="border-t border-line first:border-0">
                <Link
                  href={`/silabos/${courseSlug(c.id)}?b=${b}`}
                  prefetch={false}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 py-4 text-night no-underline"
                >
                  <SubjectIcon area={c.key} size={28} />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-voice text-24 leading-[1.1] font-semibold">{c.name}</span>
                    <Record>
                      {gradeWords(c.stage, c.grade)} · {bimesterName(b)}
                    </Record>
                  </span>
                  <ArrowCircle />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {mine.length ? (
        <Tiles id="mios" title="Los cursos que usted escribe" courses={mine} grades />
      ) : null}
      {grade ? (
        <section className="flex flex-col gap-4">
          <h2 className="m-0 font-voice text-30 leading-[1.1] font-semibold">
            {mine.length ? "Los cursos de sus colegas" : "Todo el colegio"}
          </h2>
          <PillSwitch
            label="Grado"
            items={grades.map((g) => ({
              href: `/silabos?grado=${gradeKey(g)}#colegio`,
              label: gradeWords(g.stage, g.grade),
              current: gradeKey(g) === gradeKey(grade),
            }))}
          />
          {shown.length ? (
            <Tiles
              id="colegio"
              title={`${gradeWords(grade.stage, grade.grade)} · ${STAGE_LABEL[grade.stage]}`}
              courses={shown}
            />
          ) : (
            <p id="colegio" className="m-0 text-muted">
              Usted escribe todos los cursos de este grado.
            </p>
          )}
        </section>
      ) : (
        <EmptyState title="Todavía no hay cursos.">
          Aparecen cuando la oficina abre las secciones del año.
        </EmptyState>
      )}
      <p className="m-0 flex flex-wrap gap-x-6 gap-y-2 text-14" data-legend>
        {(["vacio", "borrador", "en_revision", "publicado"] as const).map((s) => (
          <span key={s} className="flex items-center gap-2">
            <StateSquare state={s} />
            {
              {
                vacio: "Sin empezar",
                borrador: "Borrador",
                en_revision: "En revisión",
                publicado: "Publicado",
              }[s]
            }
          </span>
        ))}
      </p>
    </main>
  );
}

function Tiles({
  id,
  title,
  courses,
  grades = false,
}: {
  id: string;
  title: string;
  courses: CourseCard[];
  /** Several grades together: name each one. */
  grades?: boolean;
}) {
  const groups = grades
    ? [...new Set(courses.map(gradeKey))].map((k) => courses.filter((c) => gradeKey(c) === k))
    : [courses];
  return (
    <section aria-labelledby={id} className="flex scroll-mt-6 flex-col gap-4">
      <h2
        id={id}
        className={cn(
          "m-0",
          grades ? "font-voice text-30 leading-[1.1] font-semibold" : "text-16 font-semibold",
        )}
      >
        {title}
      </h2>
      {groups.map((g) => (
        <div key={gradeKey(g[0]!)} className="flex flex-col gap-3">
          {grades && groups.length > 1 ? (
            <p className="m-0 text-14 font-semibold">{gradeWords(g[0]!.stage, g[0]!.grade)}</p>
          ) : null}
          <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 tablet:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {g.map((c) => (
              <CourseTile key={c.id} course={c} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
