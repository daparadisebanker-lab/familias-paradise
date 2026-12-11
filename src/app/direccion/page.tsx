import Link from "next/link";
import type { ReactNode } from "react";

import { cn, EmptyState, Eyebrow, FlagBlock, Record } from "@/components/ui";
import { Figure, Loom, ShareSquare, SmallMultiples, Steps, TELA_LEGEND } from "@/components/viz";
import type { LegendItem } from "@/components/viz";
import { EquityLegend, EquityMarks, StageTag } from "@/components/viz/direccion/EquityMarks";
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
  equitySections,
  loadFigures,
  stageAttr,
  weekSteps,
  type DireccionFigures,
} from "@/lib/insights/figures";
import {
  formatPct,
  formatUsd,
  share,
  WEEKS_BEFORE_TARGETS,
  type SectionRow,
} from "@/lib/insights/measures";
import { requestClock } from "@/lib/request-clock";
import { formatWeekRun } from "@/lib/viz";

import { AscendSection } from "./AscendSection";

export const metadata = { title: "Dirección" };

/**
 * E12-02 · G01 as figures (VISUAL_VISION §6, «la tela»). The one thing to understand is how
 * many students the school saw this week, as a serif figure beside the tela (sections ×
 * weeks); then the week's path from moment to reply, the trend of the weeks so far and the
 * students waiting two weeks or more, each with its source line, then the rows behind them.
 * Counts only: no window or reply content, no family. Names (equity) appear only for the
 * coordinator of that stage.
 */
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
const weekHref = (n: number) => `/direccion?semana=${n}`;

function Section({
  eyebrow,
  title,
  children,
  id,
  className,
}: {
  eyebrow: string;
  title?: string;
  children: ReactNode;
  id: string;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col gap-4", className)}>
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
    <div className="grid grid-cols-1 gap-1 border-t border-line pt-3 tablet:grid-cols-[1fr_auto] tablet:gap-8">
      <div className="flex flex-col gap-1">
        <div>{label}</div>
        <Record>{source}</Record>
      </div>
      <div className="text-20 font-semibold [font-variant-numeric:tabular-nums] tablet:text-right">
        {value}
      </div>
    </div>
  );
}

function coverageCell(r: { delivered: number; enrolled: number }) {
  return `${r.delivered} de ${r.enrolled}`;
}

/** The section's coverage as a share square beside its count (the tela's mark, in the row). */
function Coverage({
  r,
  delivered,
}: {
  r: { delivered: number; enrolled: number; with_moment: number };
  delivered: boolean;
}) {
  const n = delivered ? r.delivered : r.with_moment;
  return (
    <span className="inline-flex items-center gap-2">
      <ShareSquare n={n} of={r.enrolled} size={12} />
      {n} de {r.enrolled}
    </span>
  );
}

/** The opening: the one serif figure, then the three numbers that follow from it. */
function Lead({ d }: { d: Dashboard }) {
  const delivered = d.deadlinePassed;
  const rows: Array<[string, string]> = [
    [
      delivered
        ? `La abrieron antes del lunes · ${formatPct(d.openedBeforeMonday)}`
        : "Abiertas antes del lunes",
      delivered ? `${d.openedBeforeMonday.n}` : "—",
    ],
    ["Familias que respondieron", delivered ? `${d.replied.n}` : "—"],
    ["Dos semanas o más sin ventana", `${d.equityTotal}`],
  ];
  const leadLabel = delivered
    ? `Estudiantes con ventana · ${formatPct(d.coverage)}`
    : "Estudiantes con un momento registrado";
  return (
    <section
      aria-label="Lo principal de la semana"
      className="grid min-w-0 grid-cols-1 content-start gap-6 tablet:grid-cols-2 tablet:gap-x-8 lg:grid-cols-1"
    >
      <div data-measure={leadLabel} className="flex flex-col gap-2">
        <Eyebrow className="mb-4">
          {delivered ? "La semana, entregada" : "La semana, en curso"}
        </Eyebrow>
        <div
          data-measure-value
          className="font-voice text-60 leading-none font-semibold tracking-[-0.02em] [font-variant-numeric:lining-nums] lg:text-76"
        >
          {delivered
            ? `${d.coverage.n} de ${d.coverage.of}`
            : `${d.totals.with_moment} de ${d.totals.enrolled}`}
        </div>
        <Record>{leadLabel}</Record>
      </div>
      <dl className="m-0 flex flex-col self-end">
        {rows.map(([label, value]) => (
          <div
            key={label}
            data-measure={label}
            className="flex items-baseline justify-between gap-4 border-t border-line py-3"
          >
            <dt className="text-14 text-muted">{label}</dt>
            <dd
              data-measure-value
              className="m-0 text-20 font-semibold [font-variant-numeric:tabular-nums]"
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <Record className="tablet:col-span-2 lg:col-span-1">
        {delivered
          ? `Fuente: ventanas entregadas el ${formatDateTime(d.week.send_at)} Las respuestas se cuentan, nunca se leen aquí.`
          : `Se entregan el ${formatDateTime(d.week.send_at)} Hasta entonces solo se cuentan los momentos registrados.`}
      </Record>
    </section>
  );
}

function Tela({ f }: { f: DireccionFigures }) {
  const legend: LegendItem[] = TELA_LEGEND.filter(
    (l) =>
      (l.mark !== "feriado" || f.weeks.some((w) => w.state === "feriado")) &&
      (l.mark !== "hoy" || f.today !== null),
  );
  return (
    <Figure
      eyebrow="La tela"
      headingLevel={2}
      caption="Dónde ha mirado la escuela y dónde no: cada cuadro se llena según cuántos estudiantes de la sección recibieron su ventana esa semana. Solo cuentas."
      legend={legend}
      source={
        f.sent.length > 0
          ? `Fuente: ventanas entregadas cada viernes · ${formatWeekRun(f.sent)}${f.anyNoClasses ? " · Cuadro punteado: sin clases" : ""}`
          : undefined
      }
    >
      {f.tela.length > 0 ? (
        <Loom
          weeks={f.weeks}
          today={f.today}
          rows={f.tela}
          rowHeader="Sección"
          caption="Parte de cada sección con ventana, semana por semana. Cada cuadro abre esa semana."
          className={cn(
            // Room for «Global Secondary» under the section's name, in the record type.
            "[--viz-row-head:calc(var(--s-96)+var(--s-64))] print:overflow-visible",
            // While the year is short the weeks are wide: let the squares grow with them.
            f.weeks.length <= 20 && "tablet:[--share:var(--s-24)]",
          )}
        />
      ) : (
        <p className="m-0 border-t border-line py-4 text-muted">
          Todavía no se ha entregado ninguna semana.
        </p>
      )}
    </Figure>
  );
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

function SectionHead({ r }: { r: SectionRow }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <StageTag stage={stageAttr(r.stage)} />
      {formatSection(r.section_name)}
      <span className="font-mono text-11 tracking-[0.06em] text-muted uppercase">
        {STAGE_LABEL[r.stage]}
      </span>
    </span>
  );
}

function absenceNote(r: SectionRow): string | null {
  if (r.no_classes) return "Sin clases esta semana";
  if (r.absent > 0) return `${r.absent} ${r.absent === 1 ? "ausente" : "ausentes"} toda la semana`;
  return null;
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
    [delivered ? "Con ventana" : "Con momento", <Coverage key="c" r={r} delivered={delivered} />],
    ["Abiertas antes del lunes", delivered ? opened : "—"],
    ["Respondidas", delivered ? r.replied : "—"],
    ["Dos semanas o más sin ventana", equity],
  ];
  return (
    <ul className="m-0 flex list-none flex-col p-0 md:hidden">
      {d.rows.map((r) => {
        const note = absenceNote(r);
        return (
          <li key={r.section_id} className="flex flex-col gap-3 border-t border-line py-4">
            <div className="flex flex-col gap-1 font-medium">
              <SectionHead r={r} />
              {note ? <span className="text-14 font-normal text-muted">{note}</span> : null}
            </div>
            <Figures
              items={figures(
                r,
                equityBySection.get(r.section_id) ?? 0,
                formatPct(share(r.opened_before_monday, r.delivered)),
              )}
            />
          </li>
        );
      })}
      <li className="flex flex-col gap-3 border-t-2 border-night py-4">
        <span className="font-semibold">{d.stages.length === 3 ? "Escuela" : "Sus etapas"}</span>
        <Figures items={figures(d.totals, d.equityTotal, formatPct(d.openedBeforeMonday))} />
      </li>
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
            g.rows.map((r: SectionRow) => {
              const note = absenceNote(r);
              return (
                <tr key={r.section_id} className="border-t border-line align-top">
                  <th scope="row" className="py-4 pr-4 font-medium">
                    <SectionHead r={r} />
                    {note ? (
                      <span className="mt-1 block text-14 font-normal text-muted">{note}</span>
                    ) : null}
                  </th>
                  <td className={cn("py-4 pr-4", num)}>{r.enrolled}</td>
                  <td className={cn("py-4 pr-4", num)}>
                    <Coverage r={r} delivered={delivered} />
                  </td>
                  <td className={cn("py-4 pr-4", num)}>
                    {delivered ? formatPct(share(r.opened_before_monday, r.delivered)) : "—"}
                  </td>
                  <td className={cn("py-4 pr-4", num)}>{delivered ? r.replied : "—"}</td>
                  <td className={cn("py-4", num)}>{equityBySection.get(r.section_id) ?? 0}</td>
                </tr>
              );
            }),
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

function TrendList({ d }: { d: Dashboard }) {
  const shown = d.trend.filter((t) => new Date(t.send_at) <= new Date(d.week.send_at));
  return (
    <ul className="m-0 flex list-none flex-col p-0 md:hidden">
      {shown.map((t) => {
        const current = t.week_id === d.week.id;
        return (
          <li key={t.week_id} className="flex flex-col border-t border-line pt-1 pb-3">
            <Link
              href={weekHref(t.number)}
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
                    href={weekHref(t.number)}
                    aria-current={current ? "page" : undefined}
                    className="inline-flex min-h-[44px] items-center underline-offset-4 hover:underline"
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

/** The coordinator's names: who has waited, and for how many school weeks (a gap per week). */
function EquityNames({ names }: { names: NonNullable<Dashboard["equityNames"]> }) {
  return (
    <ul aria-label="Estudiantes de sus etapas" className="m-0 flex list-none flex-col p-0">
      {names.map((n) => (
        <li
          key={n.student_id}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-t border-line py-3"
        >
          <span className="min-w-0">
            <span className="font-medium">{n.display_name}</span>{" "}
            <span className="text-muted">· {formatSection(n.section_name)}</span>
          </span>
          <span className="flex items-center gap-3">
            <span aria-hidden="true" className="hidden gap-1 tablet:flex">
              {Array.from({ length: Math.min(n.weeks_without, 12) }, (_, i) => (
                <span key={i} className="block h-px w-3 bg-muted" />
              ))}
            </span>
            <span className="font-medium [font-variant-numeric:tabular-nums]">
              {n.weeks_without} semanas
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Equity({ d }: { d: Dashboard }) {
  const sections = equitySections(d.equity, d.rows);
  return (
    <Section eyebrow="Equidad" id="equidad">
      <p className="m-0 max-w-[60ch] text-14 text-muted">
        Estudiantes sin ventana entregada dos semanas o más seguidas, por sección. Las semanas de
        ausencia y sin clases no cuentan. No es una calificación de nadie.
      </p>
      <EquityMarks sections={sections} label="Estudiantes con dos semanas o más sin ventana" />
      <EquityLegend />
      {d.equityNames ? (
        d.equityNames.length > 0 ? (
          <div className="flex flex-col gap-2 pt-4">
            <Record>Solo los ve la coordinación de la etapa</Record>
            <EquityNames names={d.equityNames} />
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
      <Record>Fuente: ventanas entregadas hasta la {formatWeekLabel(d.week)}</Record>
    </Section>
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
  const f = await loadFigures(actor, now, d.schoolYear, weekHref);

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
  // The trend draws the weeks already sent; the week shown is the one in night.
  const trendCurrent = f.sent.includes(d.week.number) ? d.week.number : null;
  const navLink =
    "inline-flex min-h-[44px] items-center font-medium underline underline-offset-4 transition-state hover:text-gp-deep";

  return (
    <main className="flex flex-col gap-12 px-6 py-12 tablet:px-8 lg:gap-16 lg:px-12">
      <header className="flex flex-col gap-4">
        <Eyebrow as="h1">
          Dirección · {formatWeekLabel(d.week)}
          {delivered ? null : " · en curso"}
        </Eyebrow>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
          <div className="flex flex-col gap-4">
            <p className="m-0 max-w-[24ch] font-voice text-38 leading-[1.05] font-semibold tracking-[-0.02em] tablet:text-48">
              La cercanía de la escuela, medida cada semana.
            </p>
            <p className="m-0 max-w-[60ch] text-muted">
              {stagesLabel(d.stages)}. Solo conteos: aquí no se lee ninguna ventana ni ninguna
              respuesta de las familias.
            </p>
          </div>
          <nav aria-label="Semanas" className="flex flex-wrap gap-x-6 text-[15px] lg:shrink-0">
            {d.previous ? (
              <Link href={weekHref(d.previous)} className={navLink}>
                Semana {d.previous}
              </Link>
            ) : null}
            {d.next ? (
              <Link href={weekHref(d.next)} className={navLink}>
                Semana {d.next}
              </Link>
            ) : null}
            {d.inProgress && d.inProgress.number !== d.next ? (
              <Link href={weekHref(d.inProgress.number)} className={navLink}>
                La semana en curso
              </Link>
            ) : null}
          </nav>
        </div>
      </header>

      <div className="grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-12">
        <Lead d={d} />
        <Tela f={f} />
      </div>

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
                className="grid grid-cols-1 gap-1 border-t border-line py-3 tablet:grid-cols-[1fr_auto] tablet:gap-4"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-semibold">{formatSection(r.section_name)}</span>
                  <Record>
                    {r.flagged} con observación · {r.hard} semana difícil
                    {r.delegated ? " · aprobación delegada" : ""}
                  </Record>
                </div>
                <span className="font-medium [font-variant-numeric:tabular-nums] tablet:text-right">
                  {r.pending === 0
                    ? "Todo aprobado"
                    : `${r.pending} por aprobar · ${r.approved} aprobadas`}
                </span>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      <Figure
        eyebrow="El recorrido de la semana"
        headingLevel={2}
        caption={`${formatWeekLabel(d.week)}. De ${d.totals.enrolled} estudiantes: cuántas ventanas llegaron a cada paso, del momento registrado a la respuesta de la familia.`}
        source={
          delivered
            ? `Fuente: momentos, borradores y aprobaciones de la semana; entregas del ${formatDateTime(d.week.send_at)}; aperturas y respuestas contadas, nunca leídas`
            : `Se entregan el ${formatDateTime(d.week.send_at)} Hasta entonces los tres últimos pasos están por venir`
        }
      >
        <Steps
          steps={weekSteps(d.totals, delivered, d.week.send_at)}
          of={d.totals.enrolled}
          unit={{ one: "ventana", other: "ventanas" }}
          label={`El recorrido de la semana, de ${d.totals.enrolled} estudiantes`}
        />
      </Figure>

      <div className="grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
        <section aria-label="Tendencia" className="flex min-w-0 flex-col gap-4">
          <Figure
            eyebrow="Tendencia"
            headingLevel={2}
            caption="Semana a semana desde el inicio del año: ventanas entregadas, abiertas antes del lunes y con respuesta. La columna clara es el total de estudiantes. Solo cuentas, sin metas."
            source={
              f.sent.length > 0
                ? `Fuente: entregas, aperturas y respuestas · ${formatWeekRun(f.sent)}`
                : undefined
            }
            legend={[
              { mark: "bar", label: "Una semana" },
              { mark: "bar-current", label: "La semana mostrada" },
            ]}
          >
            {f.sent.length > 0 ? (
              <SmallMultiples
                weeks={f.weeks}
                today={f.today}
                series={f.trend}
                current={trendCurrent}
                label="Ventanas entregadas, abiertas antes del lunes y con respuesta, por semana"
              />
            ) : (
              <p className="m-0 border-t border-line py-4 text-muted">
                Todavía no se ha entregado ninguna semana.
              </p>
            )}
          </Figure>
          <p className="m-0 max-w-[60ch] text-14 text-muted">
            {d.targetsPending
              ? `Aún no hay ${WEEKS_BEFORE_TARGETS} semanas de datos. Las metas se fijan después de las primeras cuatro semanas con ventanas entregadas.`
              : "Las metas se acuerdan con la dirección a partir de estas semanas. Este tablero no las fija."}
          </p>
        </section>
        <Equity d={d} />
      </div>

      <AscendSection actor={actor} now={now} />

      <Section eyebrow={`Por etapa y sección · ${formatWeekLabel(d.week)}`} id="secciones">
        <SectionList d={d} />
        <SectionTable d={d} />
      </Section>

      <Section eyebrow="Las últimas semanas" id="semanas">
        <TrendList d={d} />
        <TrendTable d={d} />
      </Section>

      <div className="grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-12">
        <Section eyebrow="Calidad y tiempo docente" id="calidad">
          <div className="flex flex-col gap-4">
            <MeasureRow
              label="Ventanas que pasan los tres controles al primer borrador"
              value={
                d.firstPass.of > 0 ? `${d.firstPass.n} de ${d.firstPass.of}` : "Sin borradores"
              }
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
              <p className="m-0 font-medium text-gp-deep">
                El costo del mes pasó el techo acordado.
              </p>
            ) : null}
            <p className="m-0 max-w-[60ch] text-14 text-muted">
              Suma solo lo que cada borrador registró. Los mensajes de WhatsApp y la transcripción
              se suman aquí cuando sus proveedores registren su costo.
            </p>
          </div>
        </Section>
      </div>
    </main>
  );
}
