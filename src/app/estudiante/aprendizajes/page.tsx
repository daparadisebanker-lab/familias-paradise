import { notFound } from "next/navigation";

import { LearningPage } from "@/components/academico/LearningPage";
import { loadAttendanceMonth } from "@/lib/academics/attendance";
import { loadLearning } from "@/lib/academics/learning";
import { isMonth } from "@/lib/academics/school-days";
import { requireStudent } from "@/lib/auth/guards";
import { limaDateKey } from "@/lib/format";
import { clockOffsetMs } from "@/lib/live/offset";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Mis aprendizajes" };

/**
 * v2 §5 · the student's own Aprendizajes: the same reading the family has, addressed to the
 * student (usted), read as the student (RLS: only their own records).
 */
export default async function StudentLearningPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  const actor = await requireStudent();
  const mes = (await searchParams).mes;
  const now = (await requestClock()).now();
  const today = limaDateKey(now);
  const asked = typeof mes === "string" && isMonth(mes) ? mes : today.slice(0, 7);
  const [view, month] = await Promise.all([
    loadLearning(actor, actor.id, today),
    loadAttendanceMonth(actor, actor.id, asked, today),
  ]);
  if (!view) notFound();

  return (
    <main className="flex flex-1 flex-col pb-16">
      <LearningPage
        view={view}
        month={month}
        who="usted"
        title="Lo que usted está aprendiendo"
        monthHref={(m) => `/estudiante/aprendizajes?mes=${m}#bienestar`}
        offsetMs={clockOffsetMs(now)}
      />
    </main>
  );
}
