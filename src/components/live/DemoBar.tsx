import "server-only";

import { buttonClassName } from "@/components/ui/button-styles";
import { Record } from "@/components/ui/Eyebrow";
import {
  advanceToFriday,
  chooseLiveStudent,
  leaveLiveDemo,
  resetLiveDemo,
} from "@/app/dev/en-vivo/actions";
import type { Actor } from "@/lib/db";
import {
  isViewPersona,
  liveStep,
  liveStudent,
  liveStudents,
  readLiveState,
  SCRIPT_STEPS,
  viewLinkFor,
} from "@/lib/demo/live";
import type { LiveView } from "@/lib/demo/views";
import { isDemo } from "@/lib/env";
import { formatDateTime } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { LiveSwitch } from "./LiveSwitch";

const VIEW_LABEL: Record<LiveView, string> = { docente: "Vista Docente", familia: "Vista Familia" };

/**
 * The live demo's bar (v2 §6), on both views, demo mode only (the caller passes the view of
 * the request, which exists only in demo mode; this checks again). In the flow of the page,
 * above it: it never covers content, on a phone or anywhere. Collapsed it shows the step and
 * what to do next; open (a native <details>, so keyboard and screen readers work as usual)
 * it shows the demo clock and the controls. If the student changed, it signs this view in
 * as the right person (LiveSwitch → a signed view link).
 */
export async function DemoBar({ view, actor }: { view: LiveView; actor: Actor }) {
  if (!isDemo()) return null;
  const [state, clock] = await Promise.all([readLiveState(actor), requestClock()]);
  const student = liveStudent(state?.studentId);
  const now = clock.now();
  const step = state && student ? liveStep(state, student) : null;
  const href = step ? (view === "docente" ? step.docente : step.familia) : null;
  const switchTo =
    student && step && !isViewPersona(view, actor, student)
      ? await viewLinkFor(view, student, href ?? undefined)
      : null;

  return (
    <aside
      aria-label="Demostración en vivo"
      data-demo-bar={view}
      data-step={step?.n ?? 0}
      className="border-b border-line bg-paper text-night print:hidden"
    >
      {switchTo ? <LiveSwitch href={switchTo} /> : null}
      <details className="mx-auto w-full max-w-[1440px] px-6 lg:px-12">
        <summary className="flex min-h-[44px] cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-night">
          <Record tone="inherit">
            Demo · {VIEW_LABEL[view]}
            {step
              ? step.n > SCRIPT_STEPS
                ? " · Guion completo"
                : ` · Paso ${step.n} de ${SCRIPT_STEPS} · ${step.title}`
              : ""}
          </Record>
          <span data-demo-prompt className="text-14 leading-[1.4]">
            {step ? step.prompt : "Elija un estudiante para empezar."}
          </span>
        </summary>
        <div className="flex flex-col gap-4 border-t border-line pt-3 pb-4">
          <p
            data-demo-clock
            className="m-0 font-mono text-11 leading-[1.5] tracking-[0.06em] text-muted uppercase"
          >
            Hora de la demo: {formatDateTime(now)}
          </p>
          {switchTo ? (
            <p className="m-0 text-14">
              Esta vista cambia a{" "}
              {view === "docente" ? student?.tutor.name : student?.guardian.name}.{" "}
              <a className="underline underline-offset-4" href={switchTo}>
                Abrir ahora
              </a>
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {href ? (
              <a href={href} className={buttonClassName("secondary")}>
                Ir al paso
              </a>
            ) : null}
            <form action={advanceToFriday}>
              <button type="submit" className={buttonClassName("secondary")}>
                Adelantar al viernes 4:00 p. m.
              </button>
            </form>
            {student ? (
              <form action={resetLiveDemo}>
                <input type="hidden" name="estudiante" value={student.id} />
                <button type="submit" className={buttonClassName("secondary")}>
                  Reiniciar
                </button>
              </form>
            ) : null}
          </div>
          <form action={chooseLiveStudent} className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-0 flex-col gap-1 text-14 font-medium">
              Estudiante y etapa
              <select
                name="estudiante"
                defaultValue={student?.id}
                className="min-h-[48px] max-w-full rounded-block border border-night bg-ground px-3"
              >
                {liveStudents().map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} · {s.stageLabel} · {s.sectionName}
                    {s.note ? ` · ${s.note}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className={buttonClassName("secondary")}>
              Elegir y reiniciar
            </button>
          </form>
          <div className="flex flex-wrap items-center gap-x-6">
            <a
              href="/dev/en-vivo"
              className="flex min-h-[44px] items-center text-14 underline underline-offset-4"
            >
              Demostración en vivo
            </a>
            <form action={leaveLiveDemo}>
              <button type="submit" className={buttonClassName("text", "min-h-[44px] text-14")}>
                Salir de la demostración
              </button>
            </form>
          </div>
        </div>
      </details>
    </aside>
  );
}
