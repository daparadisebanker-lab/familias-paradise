import Link from "next/link";

import { WorldSection } from "@/components/espacios";
import { Eyebrow, Record } from "@/components/ui";
import { LiveRefresh } from "@/components/live/LiveRefresh";
import type { AttendanceMonth } from "@/lib/academics/attendance";
import { BIMESTER_CALENDAR, bimesterName } from "@/lib/academics/bimesters";
import { attendanceSentences } from "@/lib/academics/figures";
import type { LearningView } from "@/lib/academics/learning";
import { GRADING_SCALE } from "@/lib/academics/scale";
import { formatDateTime, formatSection } from "@/lib/format";
import type { Stage } from "@/lib/domain/enums";

import { AttendanceSection } from "./AttendanceSection";
import { LearningSubjects } from "./LearningSubjects";

/**
 * The body of Aprendizajes, shared by the family page and the student's: a title, the
 * labels that say what is an example, «Bienestar» (this month's attendance) and the
 * subjects. The page around it supplies the frame (the family page its own header, the
 * student area its layout). `who` is how the page names the student: the family reads
 * «Valentina», the student reads «usted».
 */
export function LearningPage({
  view,
  month,
  who,
  title,
  monthHref,
  offsetMs,
  bienestarHref,
  headless = false,
  world,
}: {
  view: LearningView;
  month: AttendanceMonth | null;
  who: string;
  title: string;
  monthHref: (month: string) => string;
  offsetMs: number;
  /**
   * The family page: «Bienestar» has its own space now, so this page keeps a compact
   * reading (the month in words) and links there. Without it (the student's page), the
   * month's figure stays here.
   */
  bienestarHref?: string;
  /**
   * The family page inside the child's stage world: the world's intro holds the title and
   * the records (`learningRecords`), so the body starts with the live refresh.
   */
  headless?: boolean;
  /**
   * The family page inside the child's world (with `headless`): the body is the world's
   * own (`WorldBody` around it): headings on the world's ground, each subject's reading
   * and figure on small sheets (`WorldBlock`).
   */
  world?: Stage;
}) {
  const { student, now } = view;
  const refresh = (
    <LiveRefresh
      kinds={["asistencia", "evidencia", "resultado"]}
      studentId={student.id}
      offsetMs={offsetMs}
      tone={world ? "inherit" : "muted"}
      className={world ? "fp-muted min-h-[20px]" : "min-h-[20px]"}
    />
  );
  if (world) {
    return (
      <>
        <div className="-my-6 lg:-my-8">{refresh}</div>
        {month && bienestarHref ? (
          <WorldSection
            id="bienestar"
            stage={world}
            icon="bienestar"
            title="Bienestar"
            lede="La asistencia de este mes, en palabras. El detalle de cada día está en su espacio."
            data-bienestar-compact=""
            blockClassName="gap-3"
          >
            {attendanceSentences(month.counts).map((s) => (
              <p key={s} className="m-0 font-voice text-24 leading-[1.2] font-semibold">
                {s}
              </p>
            ))}
            <Link
              href={bienestarHref}
              prefetch={false}
              className="inline-flex min-h-[44px] items-center self-start font-medium underline underline-offset-4 transition-state hover:text-stage-deep"
            >
              Ver la asistencia día por día en Bienestar
            </Link>
          </WorldSection>
        ) : null}
        <div
          className="flex flex-col gap-(--world-body-gap)"
          data-live-kinds="evidencia resultado"
          data-live-student={student.id}
        >
          <LearningSubjects view={view} name={who} world={world} />
        </div>
      </>
    );
  }
  return (
    <div className="flex flex-col">
      {headless ? (
        refresh
      ) : (
        <div className="flex flex-col gap-4 pt-6 lg:pt-12">
          <Eyebrow>
            Aprendizajes · {formatSection(student.sectionName)} · {bimesterName(now.bimester)}
          </Eyebrow>
          <h1 className="m-0 max-w-[16ch] font-voice text-48 leading-[1] font-semibold tracking-[-0.02em] text-balance break-words lg:text-60">
            {title}
          </h1>
          <p className="m-0 max-w-[56ch] text-muted lg:text-20 lg:leading-[1.4]">
            Por curso: en qué se trabaja ahora, lo que ya puede hacer y quién lo observó. No hay
            promedios ni comparaciones con otros estudiantes.
          </p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 pt-2">
            <li>
              <Record>Datos de ejemplo: estudiantes y registros ficticios</Record>
            </li>
            <li>
              <Record>{GRADING_SCALE.label}</Record>
            </li>
            {BIMESTER_CALENDAR.confirmed ? null : (
              <li>
                <Record>{BIMESTER_CALENDAR.label}</Record>
              </li>
            )}
            {view.lastRecordedAt ? (
              <li>
                <Record>Último registro · {formatDateTime(view.lastRecordedAt)}</Record>
              </li>
            ) : null}
          </ul>
          {refresh}
        </div>
      )}

      {month && bienestarHref ? (
        <section
          aria-labelledby="bienestar"
          data-bienestar-compact
          className={
            "grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16" +
            (headless ? " pt-4" : " mt-12 border-t border-line pt-12")
          }
        >
          <div className="flex flex-col gap-4">
            <h2
              id="bienestar"
              className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]"
            >
              Bienestar
            </h2>
            <p className="m-0 max-w-[44ch] text-muted">
              La asistencia de este mes, en palabras. El detalle de cada día está en su espacio.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            {attendanceSentences(month.counts).map((s) => (
              <p key={s} className="m-0 font-voice text-24 leading-[1.2] font-semibold">
                {s}
              </p>
            ))}
            <Link
              href={bienestarHref}
              prefetch={false}
              className="inline-flex min-h-[44px] items-center self-start font-medium underline underline-offset-4 transition-state hover:text-stage-deep"
            >
              Ver la asistencia día por día en Bienestar
            </Link>
          </div>
        </section>
      ) : month ? (
        <section
          aria-labelledby="bienestar"
          data-live-kinds="asistencia"
          data-live-student={student.id}
          className="mt-12 grid grid-cols-1 gap-8 border-t border-line pt-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16"
        >
          <div className="flex flex-col gap-4">
            <h2
              id="bienestar"
              className="m-0 font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em]"
            >
              Bienestar
            </h2>
            <p className="m-0 max-w-[44ch] text-muted">
              La asistencia de cada día, como la registra la sección por la mañana. Es una lectura
              para acompañar, no una nota.
            </p>
          </div>
          <AttendanceSection data={month} name={who} hrefFor={monthHref} />
        </section>
      ) : null}

      <div className="mt-12" data-live-kinds="evidencia resultado" data-live-student={student.id}>
        <LearningSubjects view={view} name={who} />
      </div>
    </div>
  );
}

/** The record lines that say what is an example, for a frame that holds the title itself. */
export function learningRecords(view: LearningView): string[] {
  return [
    "Datos de ejemplo: estudiantes y registros ficticios",
    GRADING_SCALE.label,
    ...(BIMESTER_CALENDAR.confirmed ? [] : [BIMESTER_CALENDAR.label]),
    ...(view.lastRecordedAt ? [`Último registro · ${formatDateTime(view.lastRecordedAt)}`] : []),
  ];
}
