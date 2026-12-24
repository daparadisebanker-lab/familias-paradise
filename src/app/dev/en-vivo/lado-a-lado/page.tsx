import Link from "next/link";

import { Eyebrow, Record } from "@/components/ui";
import { liveStep, liveStudent, readLiveStateForDev, viewLinkFor } from "@/lib/demo/live";

import { requireDemo } from "../../guard";
import { Controls } from "../_components/Controls";
import { Pane } from "../_components/Pane";

export const metadata = { title: "Demostración en vivo · lado a lado" };

/**
 * The single-screen fallback (v2 §6): Docente and a phone-shaped Familia side by side, each
 * in a frame of this same site. Framing is allowed only in demo mode and only by this site
 * (src/proxy.ts: `frame-ancestors 'self'` and `X-Frame-Options: SAMEORIGIN` in demo mode;
 * `'none'` and `DENY` otherwise).
 */
export default async function SideBySide() {
  requireDemo();
  const state = await readLiveStateForDev();
  const student = liveStudent(state?.studentId);
  if (!student || !state) {
    return (
      <main className="flex min-h-dvh flex-col gap-4 bg-ground p-12 text-night">
        <Eyebrow as="h1">Demostración en vivo · lado a lado</Eyebrow>
        <p className="m-0">Elija primero un estudiante.</p>
        <Link className="underline underline-offset-4" href="/dev/en-vivo">
          Demostración en vivo
        </Link>
      </main>
    );
  }
  const step = liveStep(state, student);
  const [docente, familia] = await Promise.all([
    viewLinkFor("docente", student, step.docente),
    viewLinkFor("familia", student, "/"),
  ]);
  return (
    <main className="flex min-h-dvh flex-col gap-4 bg-ground px-6 py-4 text-night">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <Eyebrow as="h1">Demostración en vivo · lado a lado · datos ficticios</Eyebrow>
          <Record>
            {student.firstName} · {student.stageLabel} · {student.sectionName}
          </Record>
          <Link
            className="flex min-h-[44px] items-center text-14 underline underline-offset-4"
            href="/dev/en-vivo"
            prefetch={false}
          >
            Volver a la demostración en vivo
          </Link>
        </div>
        <Controls student={student} back="/dev/en-vivo/lado-a-lado" />
      </div>
      <div className="flex min-h-0 flex-1 items-start gap-6">
        <Pane
          src={docente}
          title="Vista Docente"
          className="h-[calc(100dvh-2rem)] min-h-[600px] min-w-0 flex-1 bg-ground"
        />
        <div className="shrink-0 rounded-panel surface-night p-3" data-phone>
          <Pane
            src={familia}
            title="Vista Familia (teléfono)"
            className="block h-[min(844px,calc(100dvh-3.5rem))] min-h-[600px] w-[390px] bg-ground"
          />
        </div>
      </div>
    </main>
  );
}
