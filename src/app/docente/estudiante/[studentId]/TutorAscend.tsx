import { AscendQuestions, AscendRoutes } from "@/components/ascend/AscendBlocks";
import { AscendNoteForm } from "@/components/ascend/AscendNoteForm";
import { Eyebrow, TextLink } from "@/components/ui";
import { Figure } from "@/components/viz";
import { AscendLegend, AscendPath } from "@/components/viz/ascend/AscendPath";
import { ascendCaption, ascendSummary, routeOptions, stepOptions } from "@/lib/ascend/copy";
import { ASCEND_KIND_LABEL, TUTOR_KINDS } from "@/lib/ascend/model";
import { loadAscend, tutorsStudent } from "@/lib/ascend/queries";
import type { Actor } from "@/lib/db";
import { limaDateKey } from "@/lib/format";

import { recordAscendAction } from "../../ascend/actions";

/**
 * Paradise Ascend on a student's page, for the tutor of a Global Secondary section only
 * (the only staff who read Ascend records). The path, the routes and the open questions as
 * the family sees them, and the form to record a conversation, an exploration or a piece of
 * evidence. Renders nothing for anyone else and for students outside Global Secondary.
 */
export async function TutorAscend({
  actor,
  studentId,
  now,
}: {
  actor: Actor;
  studentId: string;
  now: Date;
}) {
  if (!(await tutorsStudent(actor, studentId))) return null;
  const view = await loadAscend(actor, studentId);
  if (!view) return null;
  const { student, path, steps } = view;
  const name = student.firstName;
  const upTo = steps.filter((s) => student.grade === null || s.grade <= student.grade);
  const defaultStep =
    path.next && (student.grade === null || path.next.step.grade <= student.grade)
      ? path.next.step.key
      : upTo.at(-1)?.key;

  return (
    <section
      id="ascend"
      aria-labelledby="ascend-t"
      className="flex scroll-mt-6 flex-col gap-12 border-t border-night pt-4"
    >
      <div className="flex flex-col gap-3">
        <Eyebrow as="h2" className="m-0">
          <span id="ascend-t">Paradise Ascend</span>
        </Eyebrow>
        <p className="m-0 max-w-[40ch] font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
          {ascendSummary(path, "docente", name)}
        </p>
        <p className="m-0 max-w-[60ch] text-muted">
          Usted registra conversaciones, exploraciones y evidencias. {name} anota sus decisiones y
          sus preguntas. Su familia ve lo mismo que usted.
        </p>
        <TextLink
          href={`/docente/ascend?seccion=${student.sectionId}`}
          prefetch={false}
          className="inline-flex min-h-[44px] items-center self-start text-[15px]"
        >
          Paradise Ascend en la sección
        </TextLink>
      </div>

      <Figure
        eyebrow={`El camino de ${name}`}
        headingLevel={3}
        caption={ascendCaption(path, "docente", name)}
      >
        <div className="flex flex-col gap-8">
          <AscendLegend path={path} />
          <AscendPath
            path={path}
            name={name}
            audience="docente"
            anchor="ascend-paso-docente"
            label={`El camino de ${name} en Paradise Ascend, paso a paso`}
          />
        </div>
      </Figure>

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-12">
          <AscendRoutes path={path} name={name} audience="docente" headingLevel={3} />
          <AscendQuestions path={path} audience="docente" />
        </div>
        <section aria-labelledby="ascend-registrar" className="flex min-w-0 flex-col gap-4">
          <Eyebrow as="h3" className="m-0">
            <span id="ascend-registrar">Registrar en su camino</span>
          </Eyebrow>
          <AscendNoteForm
            action={recordAscendAction}
            hidden={{ studentId: student.id }}
            kinds={TUTOR_KINDS.map((k) => ({ value: k, label: ASCEND_KIND_LABEL[k] }))}
            steps={stepOptions(upTo)}
            defaultStep={defaultStep}
            routes={routeOptions()}
            noteLabel="Qué pasó, en una frase"
            noteHelp={`Lo leen ${name} y su familia. Lo que hizo o conversó, no una valoración. Hasta 200 caracteres.`}
            submitLabel="Registrar"
            showDate
            maxDate={limaDateKey(now)}
          />
        </section>
      </div>
    </section>
  );
}
