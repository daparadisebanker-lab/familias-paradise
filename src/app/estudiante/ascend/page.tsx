import { notFound } from "next/navigation";

import { AscendNext, AscendQuestions, AscendRoutes } from "@/components/ascend/AscendBlocks";
import { AscendNoteForm } from "@/components/ascend/AscendNoteForm";
import { AscendPhoto } from "@/components/ascend/AscendPhoto";
import { Eyebrow, Record } from "@/components/ui";
import { Figure } from "@/components/viz";
import { AscendLegend, AscendPath } from "@/components/viz/ascend/AscendPath";
import { ascendCaption, stepOptions, routeOptions } from "@/lib/ascend/copy";
import { ASCEND_KIND_LABEL, gradeWord } from "@/lib/ascend/model";
import { loadAscend } from "@/lib/ascend/queries";
import { requireStudent } from "@/lib/auth/guards";
import { formatSection } from "@/lib/format";

import { noteAscendAction } from "./actions";

export const metadata = { title: "Paradise Ascend" };

/**
 * The student's own Paradise Ascend path (Global Secondary only: students sign in only
 * there). The figure draws the steps from 1.º to 5.º with what was recorded; the words say
 * what comes next, the three routes side by side and the open questions. The student notes
 * their own decisions and questions here; the tutor records the rest. Read as the student.
 */
export default async function StudentAscendPage() {
  const actor = await requireStudent();
  const view = await loadAscend(actor, actor.id);
  if (!view) notFound();
  const { student, path, steps } = view;
  const grade = student.grade;
  const mine = steps.filter((s) => grade === null || s.grade <= grade);
  const defaultStep =
    path.next && (grade === null || path.next.step.grade <= grade)
      ? path.next.step.key
      : (mine.at(-1)?.key ?? steps[0]?.key);

  return (
    <main className="flex flex-1 flex-col gap-12 pt-8 pb-16 lg:gap-16 lg:pt-12">
      <header className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
        <div className="flex flex-col gap-4">
          <Eyebrow as="h1" className="m-0">
            Paradise Ascend
          </Eyebrow>
          <p className="m-0 max-w-[18ch] font-voice text-38 leading-[1.1] font-semibold tracking-[-0.02em] text-balance lg:text-48 lg:leading-[1.05]">
            ¿Qué estudiar? ¿Dónde? ¿Cómo postular?
          </p>
          <p className="m-0 max-w-[56ch]">
            Paradise Ascend le acompaña en Global Secondary para decidir qué viene después del
            colegio: en Tacna, en otra ciudad del Perú o en el extranjero. No le empuja a irse ni a
            quedarse. Le ayuda a decidir.
          </p>
          <Record>
            {grade ? `${gradeWord(grade)} de secundaria · ` : null}
            {formatSection(student.sectionName)}
            {student.tutorName ? ` · Tutoría: ${student.tutorName}` : null}
          </Record>
        </div>
        <AscendNext path={path} audience="estudiante" />
      </header>

      <Figure
        eyebrow="Mi camino"
        headingLevel={2}
        caption={ascendCaption(path, "estudiante", student.firstName)}
      >
        <div className="flex flex-col gap-8">
          <AscendLegend path={path} />
          <AscendPath
            path={path}
            name={student.firstName}
            audience="estudiante"
            label="Mi camino en Paradise Ascend, paso a paso"
          />
        </div>
      </Figure>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-12">
          <AscendRoutes path={path} name={student.firstName} audience="estudiante" />
          <AscendQuestions path={path} audience="estudiante" />
        </div>
        <AscendPhoto
          id="F47"
          caption="Tutoría en Global Secondary · Foto del colegio"
          sizes="(min-width: 1024px) 440px, 100vw"
          className="lg:self-start"
        />
      </div>

      <section
        aria-labelledby="anotar"
        className="flex flex-col gap-6 border-t border-night pt-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16"
      >
        <div className="flex flex-col gap-3">
          <Eyebrow as="h2" className="m-0">
            <span id="anotar">Anotar en mi camino</span>
          </Eyebrow>
          <p className="m-0 max-w-[44ch] font-voice text-24 leading-[1.25] font-semibold">
            Una decisión suya o una pregunta que todavía no tiene respuesta.
          </p>
          <p className="m-0 max-w-[48ch] text-muted">
            Lo ven usted, su familia y su tutoría. Nadie de su clase lo ve. Las conversaciones,
            exploraciones y evidencias las registra su tutoría.
          </p>
        </div>
        <AscendNoteForm
          action={noteAscendAction}
          kinds={[
            { value: "decision", label: "Una decisión" },
            { value: "pregunta", label: ASCEND_KIND_LABEL.pregunta },
          ]}
          steps={stepOptions(mine)}
          defaultStep={defaultStep}
          routes={routeOptions()}
          noteLabel="En una frase"
          noteHelp="Por ejemplo: «Quiero comparar dos carreras antes de elegir». Hasta 200 caracteres."
          submitLabel="Anotar"
        />
      </section>
    </main>
  );
}
