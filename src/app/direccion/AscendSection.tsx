import { AscendRouteCounts, AscendStepCounts } from "@/components/ascend/AscendCounts";
import { Eyebrow } from "@/components/ui";
import { Figure } from "@/components/viz";
import { loadAscendCounts } from "@/lib/ascend/queries";
import type { Actor } from "@/lib/db";
import { STAGE_ATTR } from "@/lib/domain/enums";
import { formatShortDate, numberWord } from "@/lib/format";

/**
 * Paradise Ascend for coordination and leadership (app.ascend_counts, migration 0010): how
 * many Global Secondary students have something recorded on each step of the path and about
 * each route, in whole numbers. Counts only: no names, no notes, no percentages, no ranking
 * of routes. Renders nothing for a coordinator without Global Secondary. Self-contained so
 * the dashboard only places it.
 */
export async function AscendSection({ actor, now }: { actor: Actor; now: Date }) {
  const c = await loadAscendCounts(actor);
  if (!c || c.total === 0) return null;
  return (
    <section
      aria-labelledby="ascend"
      data-stage={STAGE_ATTR.global_secondary}
      className="flex min-w-0 flex-col gap-8"
    >
      <div className="flex flex-col gap-4">
        <Eyebrow as="h2" className="scroll-mt-4">
          <span id="ascend">Paradise Ascend · Global Secondary</span>
        </Eyebrow>
        <p className="m-0 max-w-[40ch] font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
          {numberWord(c.total, true)} estudiantes de Global Secondary en el camino hacia lo que
          viene después del colegio.
        </p>
        <p className="m-0 max-w-[60ch] text-muted">
          Solo cuentas: ni nombres ni notas. Cada número dice cuántos estudiantes tienen algo
          registrado, no cómo le va a cada uno.
        </p>
      </div>
      <Figure
        eyebrow="Por paso"
        headingLevel={3}
        caption={`Estudiantes con al menos un registro en cada paso, de ${numberWord(c.total)}. Cada paso es de un año: los de 5.º, por ejemplo, solo los recorren los estudiantes de 5.º.`}
        source={`Registros de Paradise Ascend · al ${formatShortDate(now)}`}
      >
        <AscendStepCounts steps={c.steps} byStep={c.byStep} of={c.total} />
      </Figure>
      <Figure
        eyebrow="Por ruta"
        headingLevel={3}
        caption="Las tres rutas en el mismo orden, siempre. Ninguna vale más que otra: Paradise Ascend ayuda a decidir, no empuja hacia ninguna."
        source={`Registros de Paradise Ascend · al ${formatShortDate(now)}`}
      >
        <AscendRouteCounts
          explored={c.explored}
          decided={c.decided}
          undecided={c.undecided}
          total={c.total}
        />
      </Figure>
    </section>
  );
}
