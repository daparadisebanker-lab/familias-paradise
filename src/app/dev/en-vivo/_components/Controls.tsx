import { Button } from "@/components/ui/Button";
import type { LiveStudent } from "@/lib/demo/live";
import { liveStudents } from "@/lib/demo/live";

import { advanceToFriday, chooseLiveStudent, resetLiveDemo } from "../actions";

/** «Adelantar al viernes 4:00 p. m.», «Reiniciar» and the student choice, for /dev/en-vivo. */
export function Controls({ student, back }: { student: LiveStudent | null; back: string }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <form action={advanceToFriday}>
          <Button type="submit" variant="secondary">
            Adelantar al viernes 4:00 p. m.
          </Button>
        </form>
        {student ? (
          <form action={resetLiveDemo}>
            <input type="hidden" name="estudiante" value={student.id} />
            <input type="hidden" name="volver" value={back} />
            <Button type="submit" variant="secondary">
              Reiniciar
            </Button>
          </form>
        ) : null}
      </div>
      <form action={chooseLiveStudent} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="volver" value={back} />
        <label className="flex min-w-0 flex-col gap-1 text-14 font-medium">
          Estudiante y etapa
          <select
            name="estudiante"
            defaultValue={student?.id}
            className="min-h-[48px] max-w-full rounded-block border border-edge bg-paper px-3 surface-well"
          >
            {liveStudents().map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} · {s.stageLabel} · {s.sectionName}
                {s.note ? ` · ${s.note}` : ""}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="secondary">
          Elegir y reiniciar
        </Button>
      </form>
    </div>
  );
}
