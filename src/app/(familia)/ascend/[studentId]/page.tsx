import { notFound } from "next/navigation";
import { z } from "zod";

import { AscendNext, AscendQuestions, AscendRoutes } from "@/components/ascend/AscendBlocks";
import { WorldBlock, WorldBody, WorldIntro } from "@/components/espacios";
import { Eyebrow } from "@/components/ui";
import { SchoolPhoto } from "@/components/ui/SchoolPhoto";
import { Figure } from "@/components/viz";
import { AscendLegend, AscendPath } from "@/components/viz/ascend/AscendPath";
import { ascendCaption, ascendSummary } from "@/lib/ascend/copy";
import { gradeWord } from "@/lib/ascend/model";
import { loadAscend } from "@/lib/ascend/queries";
import { PHOTOS } from "@/content/photos";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { formatSection } from "@/lib/format";

export const metadata = { title: "Paradise Ascend" };

/**
 * The family's view of their child's Paradise Ascend path (Global Secondary only; for any
 * other child, and for a child who is not theirs, a 404). The same figure the student sees,
 * in the family's words: what comes next and what the family can do, the three routes side
 * by side, the open questions. Read as the guardian; the segment layout guards the id and
 * the stage, above the loading boundary.
 */
export default async function FamilyAscendPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const view = await loadAscend(actor, id.data);
  if (!view) notFound();
  const { student, path, steps } = view;
  const name = student.firstName;
  const familySteps = steps.filter((s) => s.familyLine);

  const record = [
    student.grade ? `${gradeWord(student.grade)} de secundaria` : null,
    student.tutorName ? `Tutoría: ${student.tutorName}` : formatSection(student.sectionName),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <main className="flex flex-1 flex-col" data-space-page="ascend">
      <WorldIntro
        stage={student.stage}
        icon="ascend"
        eyebrow="Paradise Ascend"
        title={`El camino de ${name}`}
        lede={
          <>
            <p className="m-0 max-w-[36ch] font-voice text-24 leading-[1.25] font-semibold">
              {ascendSummary(path, "familia", name)}
            </p>
            <p className="m-0 mt-4 max-w-[56ch]">
              Paradise Ascend acompaña a {name} en Global Secondary para decidir qué viene después
              del colegio: qué estudiar, dónde y cómo postular. No le empuja a irse ni a quedarse.
              Le ayuda a decidir, con usted. Está incluido en la pensión de Global Secondary.
            </p>
          </>
        }
        records={[record]}
      />
      {/* The world's night carries through: each part on its own light sheet, so the
          figure and the long text keep their reading ground and the night shows between. */}
      <WorldBody>
        <WorldBlock>
          <AscendNext path={path} audience="familia" />
        </WorldBlock>
        <WorldBlock>
          <Figure
            eyebrow={`El camino de ${name}`}
            headingLevel={2}
            caption={ascendCaption(path, "familia", name)}
          >
            <div className="flex flex-col gap-8">
              <AscendLegend path={path} />
              <AscendPath
                path={path}
                name={name}
                audience="familia"
                label={`El camino de ${name} en Paradise Ascend, paso a paso`}
              />
            </div>
          </Figure>
        </WorldBlock>

        <div className="grid grid-cols-1 items-start gap-(--world-body-gap) lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="flex min-w-0 flex-col gap-(--world-body-gap)">
            <WorldBlock>
              <AscendRoutes path={path} name={name} audience="familia" />
            </WorldBlock>
            <WorldBlock>
              <AscendQuestions path={path} audience="familia" />
            </WorldBlock>
          </div>
          <div className="flex min-w-0 flex-col gap-(--world-body-gap)">
            <WorldBlock>
              <SchoolPhoto photo={PHOTOS.F27} sizes="(min-width: 1024px) 400px, 100vw" />
            </WorldBlock>
            <WorldBlock as="section" className="gap-4">
              <Eyebrow as="h2" className="m-0">
                Dónde participa la familia
              </Eyebrow>
              <ul className="m-0 flex list-none flex-col gap-4 p-0">
                {familySteps.map((s) => (
                  <li key={s.key} className="flex flex-col gap-1">
                    <span className="font-mono text-11 leading-[16px] tracking-[0.06em] text-muted uppercase">
                      {gradeWord(s.grade)} · {s.title}
                    </span>
                    <span>{s.familyLine}</span>
                  </li>
                ))}
              </ul>
            </WorldBlock>
          </div>
        </div>
      </WorldBody>
    </main>
  );
}
