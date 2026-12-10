import Link from "next/link";
import type { ReactNode } from "react";

import { BigFigure, cn, EmptyState, Eyebrow, FlagBlock, Record } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { STAGE_LABEL, type Stage } from "@/lib/domain/enums";
import type { DeliveryIssueKind } from "@/lib/delivery/issues";
import {
  formatDateTime,
  formatDayRange,
  formatSection,
  formatTime,
  formatWeekLabel,
  NBSP,
} from "@/lib/format";
import { loadDashboard, type Dashboard } from "@/lib/insights/dashboard";
import {
  formatPct,
  formatUsd,
  share,
  WEEKS_BEFORE_TARGETS,
  type SectionRow,
} from "@/lib/insights/measures";
import { requestClock } from "@/lib/request-clock";

export const metadata = { title: "Dirección" };

/**
 * E12-02 · G01 brought to the guide (DESIGN_GUIDE §8): the one thing to understand is how
 * many students the school saw this week, as a serif figure; everything else is rows with
 * their source. Counts only: no window or reply content, no family. Names (equity) appear
 * only for the coordinator of that stage.
 */
const SQUARE: Record<Stage, string> = {
  early_years: "bg-ey",
  global_primary: "bg-gp",
  global_secondary: "bg-gs",
};

function StageSquare({ stage }: { stage: Stage }) {
  return <span aria-hidden="true" className={cn("block size-2 shrink-0", SQUARE[stage])} />;
}

function stagesLabel(stages: Stage[]): string {
  const names = (["early_years", "global_primary", "global_secondary"] as Stage[])
    .filter((s) => stages.includes(s))
    .map((s) => STAGE_LABEL[s]);
  if (names.length === 3) return "Las tres etapas";
  return names.join(" y ");
}

const ISSUE_SHORT: Record<DeliveryIssueKind, string> = {
  sin_autorizacion: "la familia aún no autoriza el uso de sus datos",
  sin_canal: "una familia sin WhatsApp autorizado ni correo",
  fallido: "fallaron todos los intentos",
  incierto: "sin confirmar si llegó",
  reintentando: "reintentando",
};

const num = "text-right font-medium [font-variant-numeric:tabular-nums]";

function Section({
  eyebrow,
  title,
  children,
  id,
}: {
  eyebrow: string;
  title?: string;
  children: ReactNode;
  id: string;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <Eyebrow as="h2" className="scroll-mt-4">
        <span id={id}>{eyebrow}</span>
      </Eyebrow>
      {title ? (
        <p className="m-0 max-w-[40ch] font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
          {title}
        </p>
      ) : null}
      {children}
    </section>
  );
}

function MeasureRow({ label, value, source }: { label: string; value: ReactNode; source: string }) {
  return (
    <div className="grid grid-cols-1 gap-1 border-t border-line pt-3 md:grid-cols-[1fr_auto] md:gap-8">
      <div className="flex flex-col gap-1">
        <div>{label}</div>
        <Record>{source}</Record>
      </div>
      <div className="text-20 font-semibold [font-variant-numeric:tabular-nums] md:text-right">
        {value}
      </div>
    </div>
  );
}

function coverageCell(r: { delivered: number; enrolled: number }) {
  return `${r.delivered} de ${r.enrolled}`;
}

/** Phone layout: one block of labelled figures per row (a 6-column table cannot hold at 390 px). */
function Figures({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-3">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-1">
          <dt className="font-mono text-11 tracking-[0.06em] text-muted uppercase">{label}</dt>
          <dd className="m-0 text-20 font-semibold [font-variant-numeric:tabular-nums]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SectionList({ d }: { d: Dashboard }) {
  const equityBySection = new Map(d.equity.map((e) => [e.section_id, e.students]));
  const delivered = d.deadlinePassed;
  const figures = (
    r: {
      delivered: number;
      enrolled: number;
      with_moment: number;
      opened_before_monday: number;
      replied: number;
    },
    equity: number,
    opened: string,
  ): Array<[string, ReactNode]> => [
    [
      delivered ? "Con ventana" : "Con momento",
      delivered ? coverageCell(r) : `${r.with_moment} de ${r.enrolled}`,
    ],
    ["Abiertas antes del lunes", delivered ? opened : "—"],
    ["Respondidas", delivered ? r.replied : "—"],
    ["Dos semanas o más sin ventana", equity],
  ];
  return (
    <ul className="m-0 flex list-none flex-col p-0 md:hidden">
      {d.rows.map((r) => (
        <li key={r.section_id} className="flex flex-col gap-3 border-t border-line py-4">
          <div className="flex flex-col gap-1">
            <span className="flex items-center gap-2 font-medium">
              <StageSquare stage={r.stage} />
              {formatSection(r.section_name)}
              <span className="font-mono text-11 tracking-[0.06em] text-muted uppercase">
                {STAGE_LABEL[r.stage]}
              </span>
            </span>
            {r.absent > 0 || r.no_classes ? (
              <span className="text-14 text-muted">
                {r.no_classes
                  ? "Sin clases esta semana"
                  : `${r.absent} ${r.absent === 1 ? "ausente" : "ausentes"} toda la semana`}
              </span>
            ) : null}
          </div>
          <Figures
            items={figures(
              r,
              equityBySection.get(r.section_id) ?? 0,
              formatPct(share(r.opened_before_monday, r.delivered)),
            )}
          />
        </li>
      ))}
      <li className="flex flex-col gap-3 border-t-2 border-night py-4">
        <span className="font-semibold">{d.stages.length === 3 ? "Escuela" : "Sus etapas"}</span>
        <Figures items={figures(d.totals, d.equityTotal, formatPct(d.openedBeforeMonday))} />
      </li>
    </ul>
  );
}

function TrendList({ d }: { d: Dashboard }) {
  const shown = d.trend.filter((t) => new Date(t.send_at) <= new Date(d.week.send_at));
  return (
    <ul className="m-0 flex list-none flex-col p-0 md:hidden">
      {shown.map((t) => {
        const current = t.week_id === d.week.id;
        return (
          <li key={t.week_id} className="flex flex-col border-t border-line pt-1 pb-3">
            <Link
              href={`/direccion?semana=${t.number}`}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-h-[44px] items-center font-medium underline-offset-4",
                current ? "underline" : "hover:underline",
              )}
            >
              Sem{NBSP}
              {t.number} · {formatDayRange(t.starts_on, t.ends_on)}
            </Link>
            <span className="text-[15px] [font-variant-numeric:tabular-nums]">
              {t.delivered} de {t.enrolled} con ventana ·{" "}
              {formatPct(share(t.opened_before_monday, t.delivered))} antes del lunes · {t.replied}{" "}
              {t.replied === 1 ? "respuesta" : "respuestas"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function SectionTable({ d }: { d: Dashboard }) {
  const groups = (["early_years", "global_primary", "global_secondary"] as Stage[])
    .map((stage) => ({ stage, rows: d.rows.filter((r) => r.stage === stage) }))
    .filter((g) => g.rows.length > 0);
  const equityBySection = new Map(d.equity.map((e) => [e.section_id, e.students]));
  const delivered = d.deadlinePassed;
  return (
    <div className="hidden md:block">
      <table className="w-full border-collapse text-left text-16">
        <caption className="sr-only">
          Ventanas por sección, {formatWeekLabel(d.week)}. Solo conteos.
        </caption>
        <thead>
          <tr className="font-mono text-11 tracking-[0.06em] text-muted uppercase">
            <th scope="col" className="py-3 pr-4 font-medium">
              Sección
            </th>
            <th scope="col" className="py-3 pr-4 text-right font-medium">
              Estudiantes
            </th>
            <th scope="col" className="py-3 pr-4 text-right font-medium">
              {delivered ? "Con ventana" : "Con momento"}
            </th>
            <th scope="col" className="py-3 pr-4 text-right font-medium">
              Abiertas antes del lunes
            </th>
            <th scope="col" className="py-3 pr-4 text-right font-medium">
              Respondidas
            </th>
            <th scope="col" className="py-3 text-right font-medium">
              Dos semanas o más sin ventana
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) =>
            g.rows.map((r: SectionRow) => (
              <tr key={r.section_id} className="border-t border-line">
                <th scope="row" className="py-4 pr-4 font-medium">
                  <span className="flex items-center gap-2">
                    <StageSquare stage={r.stage} />
                    {formatSection(r.section_name)}
                    <span className="font-mono text-11 tracking-[0.06em] text-muted uppercase">
                      {STAGE_LABEL[r.stage]}
                    </span>
                  </span>
                  {r.absent > 0 || r.no_classes ? (
                    <span className="mt-1 block text-14 font-normal text-muted">
                      {r.no_classes
                        ? "Sin clases esta semana"
                        : `${r.absent} ${r.absent === 1 ? "ausente" : "ausentes"} toda la semana`}
                    </span>
                  ) : null}
                </th>
                <td className={cn("py-4 pr-4", num)}>{r.enrolled}</td>
                <td className={cn("py-4 pr-4", num)}>
                  {delivered ? coverageCell(r) : `${r.with_moment} de ${r.enrolled}`}
                </td>
                <td className={cn("py-4 pr-4", num)}>
                  {delivered ? formatPct(share(r.opened_before_monday, r.delivered)) : "—"}
                </td>
                <td className={cn("py-4 pr-4", num)}>{delivered ? r.replied : "—"}</td>
                <td className={cn("py-4", num)}>{equityBySection.get(r.section_id) ?? 0}</td>
              </tr>
            )),
          )}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-night">
            <th scope="row" className="py-4 pr-4 font-semibold">
              {d.stages.length === 3 ? "Escuela" : "Sus etapas"}
            </th>
            <td className={cn("py-4 pr-4 font-semibold", num)}>{d.totals.enrolled}</td>
            <td className={cn("py-4 pr-4 font-semibold", num)}>
              {delivered
                ? coverageCell(d.totals)
                : `${d.totals.with_moment} de ${d.totals.enrolled}`}
            </td>
            <td className={cn("py-4 pr-4 font-semibold", num)}>
              {delivered ? formatPct(d.openedBeforeMonday) : "—"}
            </td>
            <td className={cn("py-4 pr-4 font-semibold", num)}>
              {delivered ? d.totals.replied : "—"}
            </td>
            <td className={cn("py-4 font-semibold", num)}>{d.equityTotal}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function TrendTable({ d }: { d: Dashboard }) {
  const now = d.trend.filter((t) => new Date(t.send_at) <= new Date(d.week.send_at));
  return (
    <div className="hidden md:block">
      <table className="w-full border-collapse text-left text-16">
        <caption className="sr-only">
          Las últimas semanas, de la más reciente a la más antigua.
        </caption>
        <thead>
          <tr className="font-mono text-11 tracking-[0.06em] text-muted uppercase">
            <th scope="col" className="py-3 pr-4 font-medium">
              Semana
            </th>
            <th scope="col" className="py-3 pr-4 text-right font-medium">
              Con ventana
            </th>
            <th scope="col" className="py-3 pr-4 text-right font-medium">
              Abiertas antes del lunes
            </th>
            <th scope="col" className="py-3 pr-4 text-right font-medium">
              Respondidas
            </th>
            <th scope="col" className="py-3 text-right font-medium">
              Pasan los controles al primer borrador
            </th>
          </tr>
        </thead>
        <tbody>
          {now.map((t) => {
            const current = t.week_id === d.week.id;
            return (
              <tr key={t.week_id} className={cn("border-t border-line", current && "bg-paper")}>
                <th scope="row" className="py-3 pr-4 font-medium">
                  <Link
                    href={`/direccion?semana=${t.number}`}
                    aria-current={current ? "page" : undefined}
                    className="underline-offset-4 hover:underline"
                  >
                    Sem{NBSP}
                    {t.number} · {formatDayRange(t.starts_on, t.ends_on)}
                  </Link>
                </th>
                <td className={cn("py-3 pr-4", num)}>
                  {t.delivered} de {t.enrolled}
                </td>
                <td className={cn("py-3 pr-4", num)}>
                  {formatPct(share(t.opened_before_monday, t.delivered))}
                </td>
                <td className={cn("py-3 pr-4", num)}>{t.replied}</td>
                <td className={cn("py-3", num)}>{formatPct(share(t.first_pass, t.drafted))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireStaff(AREA_ROLES.direccion);
  const params = await searchParams;
  const raw = typeof params.semana === "string" ? Number.parseInt(params.semana, 10) : NaN;
  const requested = Number.isInteger(raw) && raw >= 1 && raw <= 53 ? raw : null;
  const now = (await requestClock()).now();
  const d = await loadDashboard(actor, now, requested);

  if (!d) {
    return (
      <main className="px-6 lg:px-12">
        <EmptyState page title="Todavía no hay semanas registradas.">
          Cuando la oficina cargue el calendario del año, aquí verá cada semana.
        </EmptyState>
      </main>
    );
  }
  if (d.stages.length === 0) {
    return (
      <main className="px-6 lg:px-12">
        <EmptyState page title="Aún no tiene una etapa asignada.">
          La oficina asigna a cada coordinación sus etapas. Cuando lo haga, aquí verá sus secciones.
        </EmptyState>
      </main>
    );
  }

  const delivered = d.deadlinePassed;
  const attention = [
    ...d.notApprovedByFour.map(
      (s) =>
        `${formatSection(s.section_name)}: ${s.pending} ${s.pending === 1 ? "ventana quedó" : "ventanas quedaron"} sin aprobar a las 4:00 p. m.`,
    ),
    // app.delivery_issue_counts: the same definition as the tutor panel and the office.
    ...d.deliveryIssues.map(
      (i) => `${i.n} ${i.n === 1 ? "envío" : "envíos"} · ${ISSUE_SHORT[i.issue]}`,
    ),
  ];

  const lastSeconds =
    d.rows.map((r) => r.capture_seconds_median).filter((v): v is number => v !== null) ?? [];
  const reviewMinutes = d.rows.map((r) => r.review_minutes).filter((v): v is number => v !== null);

  return (
    <main className="flex flex-col gap-12 px-6 py-12 lg:px-12">
      <header className="flex flex-col gap-4">
        <Eyebrow as="h1">
          Dirección · {formatWeekLabel(d.week)}
          {delivered ? null : " · en curso"}
        </Eyebrow>
        <p className="m-0 max-w-[24ch] font-voice text-48 leading-[1.05] font-semibold tracking-[-0.02em]">
          La cercanía de la escuela, medida cada semana.
        </p>
        <p className="m-0 max-w-[60ch] text-muted">
          {stagesLabel(d.stages)}. Solo conteos: aquí no se lee ninguna ventana ni ninguna respuesta
          de las familias.
        </p>
        <nav aria-label="Semanas" className="flex flex-wrap gap-x-6 text-[15px]">
          {d.previous ? (
            <Link
              href={`/direccion?semana=${d.previous}`}
              className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-4"
            >
              Semana {d.previous}
            </Link>
          ) : null}
          {d.next ? (
            <Link
              href={`/direccion?semana=${d.next}`}
              className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-4"
            >
              Semana {d.next}
            </Link>
          ) : null}
          {d.inProgress && d.inProgress.number !== d.next ? (
            <Link
              href={`/direccion?semana=${d.inProgress.number}`}
              className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-4"
            >
              La semana en curso
            </Link>
          ) : null}
        </nav>
      </header>

      <section aria-label="Lo principal de la semana" className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {delivered ? (
            <BigFigure
              value={`${d.coverage.n} de ${d.coverage.of}`}
              label={`Estudiantes con ventana · ${formatPct(d.coverage)}`}
            />
          ) : (
            <BigFigure
              value={`${d.totals.with_moment} de ${d.totals.enrolled}`}
              label="Estudiantes con un momento registrado"
            />
          )}
          <BigFigure
            value={delivered ? `${d.openedBeforeMonday.n}` : "—"}
            label={
              delivered
                ? `La abrieron antes del lunes · ${formatPct(d.openedBeforeMonday)}`
                : "Abiertas antes del lunes"
            }
          />
          <BigFigure value={delivered ? `${d.replied.n}` : "—"} label="Familias que respondieron" />
          <BigFigure value={`${d.equityTotal}`} label="Dos semanas o más sin ventana" />
        </div>
        <Record>
          {delivered
            ? `Fuente: ventanas entregadas el ${formatDateTime(d.week.send_at)}. Las respuestas se cuentan, nunca se leen aquí.`
            : `Se entregan el ${formatDateTime(d.week.send_at)}. Hasta entonces solo se cuentan los momentos registrados.`}
        </Record>
      </section>

      {attention.length > 0 ? (
        <FlagBlock title="Necesita atención esta semana">
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {attention.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          <p className="m-0 mt-2">
            La coordinación de cada etapa sigue estos casos con los tutores.
          </p>
        </FlagBlock>
      ) : null}

      {d.reviewStatus.length > 0 ? (
        <Section eyebrow="Revisión de esta semana" id="revision">
          <p className="m-0 text-muted">
            Ventanas por aprobar antes del envío de las {formatTime(d.week.send_at)}. Cuando el
            tutor no está, la coordinación aprueba por delegación.
          </p>
          <div className="flex flex-col">
            {d.reviewStatus.map((r) => (
              <div
                key={r.section_name}
                className="grid grid-cols-[1fr_auto] gap-4 border-t border-line py-3"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-semibold">{formatSection(r.section_name)}</span>
                  <Record>
                    {r.flagged} con observación · {r.hard} semana difícil
                    {r.delegated ? " · aprobación delegada" : ""}
                  </Record>
                </div>
                <span className={num}>
                  {r.pending === 0
                    ? "Todo aprobado"
                    : `${r.pending} por aprobar · ${r.approved} aprobadas`}
                </span>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      <Section eyebrow="Por etapa y sección" id="secciones">
        <SectionList d={d} />
        <SectionTable d={d} />
      </Section>

      <Section eyebrow="Equidad" id="equidad">
        {d.equityNames ? (
          d.equityNames.length > 0 ? (
            <div className="flex flex-col">
              <p className="m-0 mb-3 text-muted">
                Estudiantes de sus etapas sin ventana entregada dos semanas o más seguidas. Las
                semanas de ausencia no cuentan.
              </p>
              {d.equityNames.map((n) => (
                <div
                  key={n.student_id}
                  className="grid grid-cols-[1fr_auto] gap-4 border-t border-line py-3"
                >
                  <div>
                    <span className="font-medium">{n.display_name}</span>{" "}
                    <span className="text-muted">· {formatSection(n.section_name)}</span>
                  </div>
                  <div className="font-medium [font-variant-numeric:tabular-nums]">
                    {n.weeks_without} semanas
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="m-0">Ningún estudiante de sus etapas lleva dos semanas sin ventana.</p>
          )
        ) : (
          <p className="m-0 max-w-[60ch]">
            {d.equityTotal === 0
              ? "Ningún estudiante lleva dos semanas o más sin ventana."
              : `${d.equityTotal} ${d.equityTotal === 1 ? "estudiante lleva" : "estudiantes llevan"} dos semanas o más sin ventana. `}
            {d.equityTotal > 0
              ? "Los nombres los ve la coordinación de cada etapa, que acuerda con el tutor el siguiente paso."
              : null}
          </p>
        )}
      </Section>

      <Section eyebrow="Calidad y tiempo docente" id="calidad">
        <div className="flex flex-col gap-4">
          <MeasureRow
            label="Ventanas que pasan los tres controles al primer borrador"
            value={d.firstPass.of > 0 ? `${d.firstPass.n} de ${d.firstPass.of}` : "Sin borradores"}
            source="Fuente: primer borrador automático de cada ventana, antes de cualquier edición"
          />
          <MeasureRow
            label="Segundos de grabación por momento (mediana por sección)"
            value={
              lastSeconds.length === 0
                ? "Sin grabaciones"
                : Math.min(...lastSeconds) === Math.max(...lastSeconds)
                  ? `${Math.round(lastSeconds[0]!)} s`
                  : `${Math.round(Math.min(...lastSeconds))}–${Math.round(Math.max(...lastSeconds))} s`
            }
            source={`Fuente: ${d.totals.captures} ${d.totals.captures === 1 ? "grabación" : "grabaciones"} de la semana`}
          />
          <MeasureRow
            label="Revisión del viernes: de la primera a la última aprobación"
            value={
              reviewMinutes.length === 0
                ? "Sin registro"
                : Math.max(...reviewMinutes) < 1
                  ? "Menos de 1 min"
                  : `${Math.max(...reviewMinutes)} min como máximo`
            }
            source="Fuente: hora de cada aprobación. No mide el tiempo real de lectura"
          />
        </div>
      </Section>

      <Section eyebrow="Las últimas semanas" id="semanas">
        <TrendList d={d} />
        <TrendTable d={d} />
        <p className="m-0 max-w-[60ch] text-muted">
          {d.targetsPending
            ? `Aún no hay ${WEEKS_BEFORE_TARGETS} semanas de datos. Las metas se fijan después de las primeras cuatro semanas con ventanas entregadas.`
            : "Las metas se acuerdan con la dirección a partir de estas semanas. Este tablero no las fija."}
        </p>
      </Section>

      <Section eyebrow={`Costo de ${d.cost.monthLabel}`} id="costo">
        <div className="flex flex-col gap-4">
          <MeasureRow
            label="Borradores automáticos registrados"
            value={`${d.cost.runs}`}
            source={`Fuente: ${d.cost.windows} ${d.cost.windows === 1 ? "ventana" : "ventanas"} con borrador este mes`}
          />
          <MeasureRow
            label="Costo registrado de esos borradores"
            value={formatUsd(d.cost.micros)}
            source={
              d.cost.ceilingMicros !== null
                ? `Techo mensual: ${formatUsd(d.cost.ceilingMicros)}`
                : "Techo mensual: aún no definido"
            }
          />
          {d.cost.ceilingMicros !== null && d.cost.micros > d.cost.ceilingMicros ? (
            <p className="m-0 font-medium text-gp-deep">El costo del mes pasó el techo acordado.</p>
          ) : null}
          <p className="m-0 max-w-[60ch] text-14 text-muted">
            Suma solo lo que cada borrador registró. Los mensajes de WhatsApp y la transcripción se
            suman aquí cuando sus proveedores registren su costo.
          </p>
        </div>
      </Section>
    </main>
  );
}
