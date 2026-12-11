import { listSchoolYears } from "@/lib/admin/calendar";
import { getRetention } from "@/lib/admin/retention";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { limaParts } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";

import { createSchoolYearAction, updateRetentionAction } from "../actions";
import {
  AdminPage,
  Block,
  day,
  Empty,
  Flash,
  input,
  Line,
  Mono,
  one,
  smallButton,
  stamp,
  type SearchParams,
} from "../ui";

export const metadata = { title: "Año escolar y conservación" };

const RUN_STATUS: Record<string, string> = {
  succeeded: "Terminó",
  failed: "Falló",
  running: "En curso",
};
const RUN_COLS = "md:grid-cols-[1fr_1fr_2fr]";

/** E1-10: school-year rollover and the retention clock. */
export default async function YearPage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireStaff(AREA_ROLES.admin);
  const params = await searchParams;
  const now = (await requestClock()).now();
  const [years, retention] = await Promise.all([listSchoolYears(actor), getRetention(actor, now)]);
  const nextYear = Math.max(limaParts(now).year, ...years) + 1;
  const s = retention.settings;

  return (
    <AdminPage
      icon="resumen"
      eyebrow="Año escolar"
      title="Cambio de año y conservación de datos."
      lead={`Años con calendario: ${years.length ? years.join(", ") : "ninguno"}.`}
    >
      <Flash ok={one(params.ok)} error={one(params.error)} />

      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:items-start">
        <Block title="Abrir un año escolar nuevo">
          <div className="@container flex flex-col gap-4 border-t border-line pt-4 md:max-w-[720px] lg:max-w-none">
            <ol className="m-0 flex flex-col gap-1 pl-6 text-14">
              <li>Cree aquí las semanas del año nuevo.</li>
              <li>
                Importe las secciones, los estudiantes y las asignaciones del año nuevo desde
                Importar.
              </li>
              <li>Registre en Nómina el retiro de quienes no continúan.</li>
            </ol>
            <form action={createSchoolYearAction} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 @min-[360px]:grid-cols-2 @min-[560px]:grid-cols-3">
                <label className="flex flex-col gap-1 text-14">
                  Año
                  <input
                    name="anio"
                    type="number"
                    required
                    min={2026}
                    max={2100}
                    defaultValue={nextYear}
                    className={input}
                  />
                </label>
                <label className="flex flex-col gap-1 text-14">
                  Primer lunes
                  <input name="lunes" type="date" required className={input} />
                </label>
                <label className="flex flex-col gap-1 text-14">
                  Número de semanas
                  <input
                    name="semanas"
                    type="number"
                    required
                    min={1}
                    max={53}
                    defaultValue={38}
                    className={input}
                  />
                </label>
                <label className="flex flex-col gap-1 text-14">
                  Cierre de captura, viernes (Lima)
                  <input name="cierre" type="time" defaultValue="15:00" className={input} />
                </label>
                <label className="flex flex-col gap-1 text-14">
                  Envío, viernes (Lima)
                  <input name="envio" type="time" defaultValue="16:00" className={input} />
                </label>
              </div>
              <label className="flex min-h-[44px] items-center gap-2 text-14">
                <input
                  type="checkbox"
                  name="terminar"
                  value="si"
                  defaultChecked
                  className="size-6 accent-night"
                />
                Terminar las asignaciones de docentes del año anterior
              </label>
              <p className="m-0 text-14 text-muted">
                No se puede crear dos veces el mismo año. Los feriados se marcan después en
                Calendario.
              </p>
              <button type="submit" className={`${smallButton} self-start`}>
                Crear el año
              </button>
            </form>
          </div>
        </Block>

        <Block title="Conservación del audio de captura" id="conservacion">
          <div className="@container flex flex-col gap-4 border-t border-line pt-4 md:max-w-[720px] lg:max-w-none">
            <p role="note" className="m-0 rounded-block bg-alert-bg p-4 text-14 text-alert-ink">
              <strong className="font-semibold">
                {s.mode === "simulacion" ? "Modo simulación." : "Modo activo."}
              </strong>{" "}
              {s.mode === "simulacion"
                ? "El proceso diario solo cuenta lo que borraría. El plazo está pendiente de revisión legal; no active el borrado hasta que la asesoría lo confirme."
                : `El proceso diario borra el audio de captura con más de ${s.captureAudioDays} días. Confirmado${s.legalConfirmedBy ? ` por ${s.legalConfirmedBy}` : ""}${s.legalConfirmedAt ? ` el ${day(s.legalConfirmedAt)}` : ""}.`}
            </p>
            <dl className="m-0 grid grid-cols-1 gap-3 @min-[360px]:grid-cols-2">
              <div className="flex flex-col gap-1">
                <dt>
                  <Mono>Vencen hoy</Mono>
                </dt>
                <dd className="m-0 font-voice text-48 leading-none font-semibold [font-variant-numeric:lining-nums]">
                  {retention.dueNow}
                </dd>
                <dd className="m-0 text-14 text-muted">
                  audios de captura con más de {s.captureAudioDays} días
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt>
                  <Mono>Retirados hace más de un año</Mono>
                </dt>
                <dd className="m-0 font-voice text-48 leading-none font-semibold [font-variant-numeric:lining-nums]">
                  {retention.withdrawnOverOneYear}
                </dd>
                <dd className="m-0 text-14 text-muted">
                  estudiantes; su caso se revisa a mano cuando haya plazo legal
                </dd>
              </div>
            </dl>
            <form action={updateRetentionAction} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 @min-[360px]:grid-cols-2">
                <label className="flex flex-col gap-1 text-14">
                  Días que se guarda el audio
                  <input
                    name="dias"
                    type="number"
                    required
                    min={1}
                    max={3650}
                    defaultValue={s.captureAudioDays}
                    className={input}
                  />
                </label>
                <label className="flex flex-col gap-1 text-14">
                  Modo
                  <select name="modo" defaultValue={s.mode} className={input}>
                    <option value="simulacion">Simulación: solo contar</option>
                    <option value="activo">Activo: borrar</option>
                  </select>
                </label>
              </div>
              <label className="flex min-h-[44px] items-center gap-2 text-14">
                <input
                  type="checkbox"
                  name="legal"
                  value="si"
                  defaultChecked={Boolean(s.legalConfirmedAt)}
                  className="size-6 accent-night"
                />
                La asesoría legal confirmó este plazo
              </label>
              <button type="submit" className={`${smallButton} self-start`}>
                Guardar el plazo
              </button>
            </form>
          </div>
        </Block>
      </div>

      <Block title="Últimas ejecuciones" count={retention.runs.length}>
        {retention.runs.length === 0 ? <Empty>El proceso aún no se ha ejecutado.</Empty> : null}
        {retention.runs.map((r) => (
          <Line key={r.idempotency_key} cols={RUN_COLS}>
            <Mono>{r.idempotency_key}</Mono>
            <span>{RUN_STATUS[r.status] ?? r.status}</span>
            <span className="text-14 text-muted">
              {r.finished_at ? stamp(r.finished_at) : "En curso"}
              {typeof r.detail?.wouldDelete === "number"
                ? ` · ${r.detail.wouldDelete} vencidos`
                : ""}
              {typeof r.detail?.deleted === "number" ? ` · ${r.detail.deleted} borrados` : ""}
            </span>
          </Line>
        ))}
      </Block>
    </AdminPage>
  );
}
