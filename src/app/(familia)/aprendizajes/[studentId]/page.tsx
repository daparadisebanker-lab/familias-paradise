import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { LearningPage } from "@/components/academico/LearningPage";
import { SpacesNav } from "@/components/espacios";
import { BackArrow, Page } from "@/components/ui";
import { loadAttendanceMonth } from "@/lib/academics/attendance";
import { loadLearning } from "@/lib/academics/learning";
import { isMonth } from "@/lib/academics/school-days";
import { requireConsentedGuardian } from "@/lib/consent/guard";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { formatSection, limaDateKey } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Aprendizajes" };

/**
 * v2 §5 · Aprendizajes for the family: per subject, what the class works on now, what the
 * child can now do with the evidence behind it, what comes next, and the shape of the year
 * across four bimesters; above them, «Bienestar» (this month's attendance). Everything is
 * read as the guardian (RLS); the page refreshes itself when the section records something
 * new for this child (the change feed, /api/cambios).
 */
export default async function LearningRoute({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const actor = await requireConsentedGuardian();
  const id = z.uuid().safeParse((await params).studentId);
  if (!id.success) notFound();
  const mes = (await searchParams).mes;
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const asked = typeof mes === "string" && isMonth(mes) ? mes : today.slice(0, 7);
  const [view, month] = await Promise.all([
    loadLearning(actor, id.data, today),
    loadAttendanceMonth(actor, id.data, asked, today),
  ]);
  if (!view) notFound();
  const name = view.student.firstName;
  const base = `/aprendizajes/${view.student.id}`;

  return (
    <Page stage={STAGE_ATTR[view.student.stage]} width="page">
      <header className="flex h-[56px] items-center justify-between gap-4">
        <Link
          href={`/?hijo=${view.student.id}#espacios`}
          prefetch={false}
          className="flex min-h-[44px] items-center gap-2 text-[15px] font-medium no-underline transition-state hover:text-stage-deep active:text-stage-deep"
        >
          <BackArrow />
          Inicio
        </Link>
        <div className="font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase">
          {view.student.schoolYear} · {formatSection(view.student.sectionName)}
        </div>
      </header>
      <main className="flex flex-1 flex-col pb-16">
        <LearningPage
          view={view}
          month={month}
          who={name}
          title={`Lo que ${name} está aprendiendo`}
          monthHref={(m) => `${base}?mes=${m}#bienestar`}
          offsetMs={clockOffsetMs(now)}
          bienestarHref={`/bienestar/${view.student.id}`}
        />
        <SpacesNav
          child={{ id: view.student.id, firstName: name, stage: view.student.stage }}
          current="aprendizajes"
          className="mt-16 lg:mt-24"
        />
      </main>
    </Page>
  );
}
