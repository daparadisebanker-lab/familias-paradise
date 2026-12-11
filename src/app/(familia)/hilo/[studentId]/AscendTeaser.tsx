import Link from "next/link";

import { WorldBlock } from "@/components/espacios";
import { Eyebrow } from "@/components/ui";
import { Steps } from "@/components/viz";
import { ascendSummary } from "@/lib/ascend/copy";
import { ASCEND_STAGE_GRADES, ASCEND_STAGE_LABEL, gradeWord } from "@/lib/ascend/model";
import { stageSteps } from "@/lib/ascend/path";
import { loadAscend } from "@/lib/ascend/queries";
import type { Actor } from "@/lib/db";

/**
 * Paradise Ascend on the year thread, for Global Secondary children only: where the child
 * is on the path in one sentence, the four stages, what the family can do next, and the link
 * to the whole path. Renders nothing for Early Years and Global Primary (loadAscend is null).
 * Self-contained so the hilo page only places it. The whole path is at /ascend/[studentId] (its own segment, so a child outside Global Secondary gets a real 404).
 */
export async function AscendTeaser({ actor, studentId }: { actor: Actor; studentId: string }) {
  const view = await loadAscend(actor, studentId);
  if (!view) return null;
  const { student, path } = view;
  const name = student.firstName;
  // What the family can do: at the next step if it involves them, otherwise the next step
  // that does («Más adelante, en 4.º: …»).
  const from = path.next?.index ?? path.columns.length;
  const ahead = path.columns.slice(from).find((c) => c.step.familyLine);
  const family = ahead
    ? ahead.index === from
      ? ahead.step.familyLine
      : `Más adelante, en ${gradeWord(ahead.step.grade)}: ${ahead.step.familyLine}`
    : null;
  return (
    <WorldBlock
      as="section"
      aria-labelledby="ascend-hilo"
      className="gap-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16"
    >
      <div className="flex flex-col gap-3">
        <Eyebrow as="h2" className="m-0">
          <span id="ascend-hilo">Paradise Ascend</span>
        </Eyebrow>
        <p className="m-0 max-w-[32ch] font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
          {ascendSummary(path, "familia", name)}
        </p>
        {family ? (
          <p className="m-0 max-w-[52ch]">
            <span className="font-medium">Lo que puede hacer usted: </span>
            {family}
          </p>
        ) : null}
        <Link
          href={`/ascend/${student.id}`}
          prefetch={false}
          className="flex min-h-[48px] items-center self-start text-[15px] font-medium underline underline-offset-4"
        >
          Ver el camino de {name}
        </Link>
      </div>
      <Steps
        steps={stageSteps(path, ASCEND_STAGE_LABEL).map((s) => ({
          ...s,
          note: ASCEND_STAGE_GRADES[s.key],
        }))}
        tone="stage"
        label={`Las cuatro etapas de Paradise Ascend para ${name}`}
      />
    </WorldBlock>
  );
}
