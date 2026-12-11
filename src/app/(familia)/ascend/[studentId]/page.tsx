import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { AscendNext, AscendQuestions, AscendRoutes } from "@/components/ascend/AscendBlocks";
import { SpacesNav } from "@/components/espacios";
import { BackArrow, Eyebrow, Page, Record } from "@/components/ui";
import { SchoolPhoto } from "@/components/ui/SchoolPhoto";
import { Figure } from "@/components/viz";
import { AscendLegend, AscendPath } from "@/components/viz/ascend/AscendPath";
import { ascendCaption, ascendSummary } from "@/lib/ascend/copy";
import { gradeWord } from "@/lib/ascend/model";
import { loadAscend } from "@/lib/ascend/queries";
import { PHOTOS } from "@/content/photos";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { STAGE_ATTR } from "@/lib/domain/enums";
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

  return (
    <Page stage={STAGE_ATTR[student.stage]} width="page">
      <header className="flex h-[56px] items-center justify-between gap-4">
        <Link
          href={`/hilo/${student.id}`}
          prefetch={false}
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline transition-state hover:text-stage-deep active:text-stage-deep"
        >
          <BackArrow />
          El hilo de {name}
        </Link>
        <div className="hidden font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase tablet:block">
          {formatSection(student.sectionName)}
        </div>
      </header>
      <main className="flex flex-1 flex-col gap-12 pt-6 pb-16 lg:gap-16 lg:pt-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16">
          <div className="flex flex-col gap-4">
            <Eyebrow>Paradise Ascend</Eyebrow>
            <h1 className="m-0 font-voice text-48 leading-[1] font-semibold tracking-[-0.03em] break-words lg:text-60">
              El camino de {name}
            </h1>
            <p className="m-0 max-w-[36ch] font-voice text-24 leading-[1.25] font-semibold">
              {ascendSummary(path, "familia", name)}
            </p>
            <p className="m-0 max-w-[56ch]">
              Paradise Ascend acompaña a {name} en Global Secondary para decidir qué viene después
              del colegio: qué estudiar, dónde y cómo postular. No le empuja a irse ni a quedarse.
              Le ayuda a decidir, con usted. Está incluido en la pensión de Global Secondary.
            </p>
            <Record>
              {student.grade ? `${gradeWord(student.grade)} de secundaria · ` : null}
              {student.tutorName
                ? `Tutoría: ${student.tutorName}`
                : formatSection(student.sectionName)}
            </Record>
          </div>
          <AscendNext path={path} audience="familia" />
        </div>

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

        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
          <div className="flex min-w-0 flex-col gap-12">
            <AscendRoutes path={path} name={name} audience="familia" />
            <AscendQuestions path={path} audience="familia" />
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <SchoolPhoto photo={PHOTOS.F27} sizes="(min-width: 1024px) 440px, 100vw" />
            <section className="flex flex-col gap-4 border-t border-line pt-3">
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
            </section>
          </div>
        </div>
        <SpacesNav
          child={{ id: student.id, firstName: name, stage: student.stage }}
          current="futuro"
        />
      </main>
    </Page>
  );
}
