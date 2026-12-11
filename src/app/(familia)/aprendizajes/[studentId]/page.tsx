import { notFound } from "next/navigation";
import { z } from "zod";

import { LearningPage, learningRecords } from "@/components/academico/LearningPage";
import { WorldBody, WorldIntro } from "@/components/espacios";
import { bimesterName } from "@/lib/academics/bimesters";
import { loadAttendanceMonth } from "@/lib/academics/attendance";
import { loadLearning } from "@/lib/academics/learning";
import { isMonth } from "@/lib/academics/school-days";
import { requireConsentedGuardian } from "@/lib/consent/guard";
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
    <main className="flex flex-1 flex-col" data-space-page="aprendizajes">
      <WorldIntro
        stage={view.student.stage}
        icon="aprendizajes"
        eyebrow={`Aprendizajes · ${formatSection(view.student.sectionName)} · ${bimesterName(view.now.bimester)}`}
        title={`Lo que ${name} está aprendiendo`}
        lede="Por curso: en qué se trabaja ahora, lo que ya puede hacer y quién lo observó. No hay promedios ni comparaciones con otros estudiantes."
        records={learningRecords(view)}
      />
      <WorldBody>
        <LearningPage
          view={view}
          month={month}
          who={name}
          title={`Lo que ${name} está aprendiendo`}
          monthHref={(m) => `${base}?mes=${m}#bienestar`}
          offsetMs={clockOffsetMs(now)}
          bienestarHref={`/bienestar/${view.student.id}`}
          headless
          world={view.student.stage}
        />
      </WorldBody>
    </main>
  );
}
