import Link from "next/link";
import type { ReactNode } from "react";

import { ModuleGrid } from "@/components/shell/ModuleGrid";
import { staffNav } from "@/components/shell/staff-nav";
import { StaffPageHead } from "@/components/docente/parts";
import {
  Bars,
  Bubbles,
  GAUGE_MAX_TICKS,
  Gauge,
  StatTile,
  StatTiles,
} from "@/components/vivo/tiles";
import { cn, EmptyState, Eyebrow, FlagBlock, Record } from "@/components/ui";
import { Figure, Loom, SmallMultiples, Steps, TELA_LEGEND } from "@/components/viz";
import { CountOf, UnitMarks } from "@/components/viz/direccion/Counts";
import type { LegendItem } from "@/components/viz";
import { EquityLegend, EquityMarks, StageTag } from "@/components/viz/direccion/EquityMarks";
import { staffTitle } from "@/lib/brand";
import { MessageCard } from "@/components/vivo";
import { loadInvitations } from "@/lib/admission/store";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { STAGE_LABEL, type Stage } from "@/lib/domain/enums";
import type { DeliveryIssueKind } from "@/lib/delivery/issues";
import {
  addDays,
  formatDateTime,
  formatDayRange,
  formatLongDate,
  formatSection,
  formatTime,
  formatWeekLabel,
  limaInstant,
  NBSP,
  numberWord,
} from "@/lib/format";
import { loadDashboard, type Dashboard } from "@/lib/insights/dashboard";
import {
  equitySections,
  loadFigures,
  stageAttr,
  TELA_ASIDE,
  weekSteps,
  type DireccionFigures,
} from "@/lib/insights/figures";
import { formatUsd, WEEKS_BEFORE_TARGETS, type SectionRow } from "@/lib/insights/measures";
import { requestClock } from "@/lib/request-clock";
import { formatWeekRun } from "@/lib/viz";

import { AscendSection } from "./AscendSection";

export const metadata = { title: staffTitle("Dirección") };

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
      <div className="text-20 font-semibold [font-variant-numeric:lining-nums] tablet:text-right">
        {value}
      </div>
    </div>
  );
}

/** "lunes 24 de mayo": the Monday after the week, the edge of «antes del lunes». */
function mondayAfter(week: { starts_on: string }): string {
  return formatLongDate(limaInstant(addDays(week.starts_on, 7), 12));
}

/** The weeks before and including the one shown, oldest first (at most eight). */
function weeksUpTo(d: Dashboard) {
  return d.trend
    .filter((t) => new Date(t.send_at) <= new Date(d.week.send_at))
    .sort((x, y) => x.number - y.number)
    .slice(-8);
}

/**
 * The opening, as the «vivo» kit's night tiles (DESIGN_GUIDE §15, component 12): the students
 * who received their window (a gauge, one tick per student), then three measures that follow
 * from it, each «n de N» with the whole named and one figure drawn inside it. Whole numbers
 * only; before the Friday send the delivered measures say when they will exist.
 */
function Lead({ d }: { d: Dashboard }) {
  const delivered = d.deadlinePassed;
  const t = d.totals;
  const sentOn = formatLongDate(d.week.send_at);
  const after = `Se cuentan después del envío del ${sentOn}.`;
  const leadLabel = delivered
    ? "Estudiantes que recibieron su Momento"
    : "Estudiantes con un momento registrado";
  const n = delivered ? d.coverage.n : t.with_moment;
  const weeks = weeksUpTo(d);
  const opened = d.openedBeforeMonday;
  return (
    <section aria-labelledby="lo-principal" className="flex min-w-0 flex-col gap-4">
      <Eyebrow as="h2">
        <span id="lo-principal">
          {delivered ? `Semana ${d.week.number}, entregada` : `Semana ${d.week.number}, en curso`}
        </span>
      </Eyebrow>
      <StatTiles label="Lo principal de la semana" cols={4}>
        <StatTile
          measure={leadLabel}
          title={delivered ? "Recibieron su Momento" : "Tienen un momento registrado"}
          aside={`Sem ${d.week.number}`}
          done={n}
          of={t.enrolled}
          unit="estudiantes"
          figure={<Gauge done={n} of={t.enrolled} />}
          note={
            (delivered ? `El ${sentOn}. ` : "Hasta ahora. ") +
            (t.enrolled <= GAUGE_MAX_TICKS
              ? "Un trazo por estudiante."
              : "Los trazos se llenan en la misma proporción.")
          }
        />
        <StatTile
          measure="Momentos abiertos antes del lunes"
          title="Abiertos antes del lunes"
          done={opened.n}
          of={opened.of}
          unit="entregados"
          figure={
            <Bubbles
              parts={[
                { label: "abiertos", n: opened.n },
                { label: "sin abrir", n: Math.max(opened.of - opened.n, 0) },
              ]}
            />
          }
          note={`Abiertos antes del ${mondayAfter(d.week)}: ${opened.n}; sin abrir: ${Math.max(opened.of - opened.n, 0)}.`}
          pending={delivered ? undefined : after}
        />
        <StatTile
          measure="Momentos con respuesta de la familia"
          title="Con respuesta de la familia"
          done={d.replied.n}
          of={d.replied.of}
          unit="entregados"
          figure={
            weeks.length > 1 ? (
              <Bars
                series={weeks.map((w) => ({ label: `Sem ${w.number}`, n: w.replied }))}
                shown={weeks.findIndex((w) => w.week_id === d.week.id)}
                scale={Math.max(1, ...weeks.map((w) => w.replied))}
              />
            ) : null
          }
          note={
            weeks.length > 1
              ? `Contados hasta hoy. Respuestas de las semanas ${weeks[0]!.number} a ${weeks[weeks.length - 1]!.number}; la columna clara es la semana ${d.week.number}.`
              : "Contados hasta hoy."
          }
          pending={delivered ? undefined : after}
        />
        <StatTile
          measure="Estudiantes con dos semanas o más sin Momento"
          title="Dos semanas o más sin Momento"
          done={d.equityTotal}
          of={t.enrolled}
          unit="estudiantes"
          note={`Seguidas, hasta la semana ${d.week.number}. Las ausencias y las semanas sin clases no cuentan.`}
        />
      </StatTiles>
      <Record>
        {delivered
          ? `Fuente: Momentos entregados el ${formatDateTime(d.week.send_at)} Las respuestas se cuentan, nunca se leen aquí.`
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
  ).map((l) =>
    l.mark === "share"
      ? { ...l, label: "Se llena con los estudiantes que recibieron su Momento" }
      : l.mark === "share-empty"
        ? { ...l, label: "Ningún estudiante recibió su Momento" }
        : l,
  );
  return (
    <Figure
      eyebrow="La tela"
      headingLevel={2}
      caption="Cada cuadro es una sección en una semana. Se llena con los estudiantes que recibieron su Momento, de los que tiene la sección (columna «Est.»). Cada cuadro dice sus dos números al pasar el cursor y abre esa semana."
      legend={legend}
      source={
        f.sent.length > 0
          ? `Fuente: Momentos entregados cada viernes · ${formatWeekRun(f.sent)}${f.anyNoClasses ? " · Cuadro punteado: sin clases" : ""}`
          : undefined
      }
    >
      {f.tela.length > 0 ? (
        <Loom
          weeks={f.weeks}
          today={f.today}
          rows={f.tela}
          rowHeader="Sección"
          aside={TELA_ASIDE}
          caption="Estudiantes de cada sección que recibieron su Momento, semana por semana, de los estudiantes de la sección. Cada cuadro abre esa semana."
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

/** A section's (or the school's) four counts for the week shown, each with its whole. */
interface WeekCounts {
  enrolled: number;
  with_moment: number;
  delivered: number;
  opened_before_monday: number;
  replied: number;
  /** Students two weeks or more without a window. */
  equity: number;
}

/** The four columns of the breakdown: what each counts and out of what, in plain words. */
function columns(delivered: boolean) {
  return [
    {
      key: "ventana",
      title: delivered ? "Recibieron su Momento" : "Tienen un momento",
      whole: "de los estudiantes",
      n: (c: WeekCounts) => (delivered ? c.delivered : c.with_moment),
      of: (c: WeekCounts) => c.enrolled,
      tone: "count" as const,
      empty: undefined as string | undefined,
    },
    {
      key: "abiertas",
      title: "Abiertos antes del lunes",
      whole: "de los entregados",
      n: (c: WeekCounts) => c.opened_before_monday,
      of: (c: WeekCounts) => (delivered ? c.delivered : 0),
      tone: "count" as const,
      empty: delivered ? undefined : "Después del envío",
    },
    {
      key: "respuesta",
      title: "Con respuesta",
      whole: "de los entregados, hasta hoy",
      n: (c: WeekCounts) => c.replied,
      of: (c: WeekCounts) => (delivered ? c.delivered : 0),
      tone: "count" as const,
      empty: delivered ? undefined : "Después del envío",
    },
    {
      key: "equidad",
      title: "Dos semanas o más sin Momento",
      whole: "de los estudiantes",
      n: (c: WeekCounts) => c.equity,
      of: (c: WeekCounts) => c.enrolled,
      tone: "gap" as const,
      empty: undefined,
    },
  ];
}

/** One count in the breakdown: «13 de 16», then a square per unit of the whole. */
function Cell({
  n,
  of,
  tone,
  marks = true,
  strong = false,
  empty,
}: {
  n: number;
  of: number;
  tone: "count" | "gap";
  marks?: boolean;
  strong?: boolean;
  /** What to say when there is no whole yet (before the Friday send). */
  empty?: string;
}) {
  if (of <= 0 && empty) return <span className="text-14 text-muted">{empty}</span>;
  return (
    <span className="flex flex-col gap-2">
      <CountOf
        n={n}
        of={of}
        className={cn("text-16", strong ? "font-semibold" : "font-medium")}
        wholeClassName="font-normal text-muted"
      />
      {marks ? <UnitMarks n={n} of={of} tone={tone} /> : null}
    </span>
  );
}

function SectionHead({ r }: { r: SectionRow }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <StageTag stage={stageAttr(r.stage)} />
      {formatSection(r.section_name)}
      <span className="type-record text-12 text-muted">{STAGE_LABEL[r.stage]}</span>
    </span>
  );
}

function absenceNote(r: SectionRow): string | null {
  if (r.no_classes) return "Sin clases esta semana";
  if (r.absent > 0) return `${r.absent} ${r.absent === 1 ? "ausente" : "ausentes"} toda la semana`;
  return null;
}

function sectionCounts(d: Dashboard): Array<{ r: SectionRow; c: WeekCounts }> {
  const equityBySection = new Map(d.equity.map((e) => [e.section_id, e.students]));
  // The school's order: by stage, then as the database lists the sections (by grade).
  return (["early_years", "global_primary", "global_secondary"] as Stage[]).flatMap((stage) =>
    d.rows
      .filter((r) => r.stage === stage)
      .map((r) => ({ r, c: { ...r, equity: equityBySection.get(r.section_id) ?? 0 } })),
  );
}

/**
 * Phone and tablet: a block per section, its four counts in a grid (two across on a phone,
 * four on a tablet), each with its whole named above it. The table needs 1024 px.
 */
function SectionList({ d }: { d: Dashboard }) {
  const cols = columns(d.deadlinePassed);
  const school: WeekCounts = { ...d.totals, equity: d.equityTotal };
  const block = (c: WeekCounts, strong: boolean) => (
    <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 tablet:grid-cols-4">
      {cols.map((col) => (
        <div key={col.key} className="flex min-w-0 flex-col justify-between gap-1">
          <dt className="type-record text-12 leading-[1.5] text-muted">
            {col.title}
            <span className="block normal-case">{col.whole}</span>
          </dt>
          <dd className="m-0">
            <Cell
              n={col.n(c)}
              of={col.of(c)}
              tone={col.tone}
              marks={!strong}
              strong={strong}
              empty={col.empty}
            />
          </dd>
        </div>
      ))}
    </dl>
  );
  return (
    <ul className="m-0 flex list-none flex-col p-0 lg:hidden">
      {sectionCounts(d).map(({ r, c }) => {
        const note = absenceNote(r);
        return (
          <li key={r.section_id} className="flex flex-col gap-3 border-t border-line py-4">
            <div className="flex flex-col gap-1 font-medium">
              <SectionHead r={r} />
              {note ? <span className="text-14 font-normal text-muted">{note}</span> : null}
            </div>
            {block(c, false)}
          </li>
        );
      })}
      <li className="flex flex-col gap-3 border-t-2 border-night py-4">
        <span className="font-semibold">
          {d.stages.length === 3 ? "Toda la escuela" : "Sus etapas"} · {d.totals.enrolled}{" "}
          estudiantes
        </span>
        {block(school, true)}
      </li>
    </ul>
  );
}

function SectionTable({ d }: { d: Dashboard }) {
  const cols = columns(d.deadlinePassed);
  const school: WeekCounts = { ...d.totals, equity: d.equityTotal };
  return (
    <div className="hidden lg:block">
      <table className="w-full border-collapse text-left text-16">
        <caption className="sr-only">
          Cada sección en la {formatWeekLabel(d.week)}: cuántos y de cuántos, en números enteros.
        </caption>
        <thead>
          <tr className="type-record text-12 leading-[1.5] text-muted">
            <th scope="col" className="py-3 pr-6 align-bottom font-medium">
              Sección
            </th>
            {cols.map((col) => (
              <th
                key={col.key}
                scope="col"
                className="py-3 pr-6 align-bottom font-medium last:pr-0"
              >
                {col.title}
                <span className="block normal-case">{col.whole}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sectionCounts(d).map(({ r, c }) => {
            const note = absenceNote(r);
            return (
              <tr key={r.section_id} className="border-t border-line align-top">
                <th scope="row" className="py-4 pr-6 font-medium">
                  <SectionHead r={r} />
                  {note ? (
                    <span className="mt-1 block text-14 font-normal text-muted">{note}</span>
                  ) : null}
                </th>
                {cols.map((col) => (
                  <td key={col.key} className="py-4 pr-6 last:pr-0">
                    <Cell n={col.n(c)} of={col.of(c)} tone={col.tone} empty={col.empty} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-night align-top">
            <th scope="row" className="py-4 pr-6 font-semibold">
              {d.stages.length === 3 ? "Toda la escuela" : "Sus etapas"}
            </th>
            {cols.map((col) => (
              <td key={col.key} className="py-4 pr-6 last:pr-0">
                <Cell
                  n={col.n(school)}
                  of={col.of(school)}
                  tone={col.tone}
                  marks={false}
                  strong
                  empty={col.empty}
                />
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function TrendList({ d }: { d: Dashboard }) {
  const shown = d.trend.filter((t) => new Date(t.send_at) <= new Date(d.week.send_at));
  return (
    <ul className="m-0 flex list-none flex-col p-0 lg:hidden">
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
            <dl className="m-0 grid grid-cols-1 gap-1 text-[15px] tablet:grid-cols-2 tablet:gap-x-6">
              {trendCounts(t).map(([label, n, of]) => (
                <div key={label} className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted">{label}</dt>
                  <dd className="m-0 shrink-0">
                    <CountOf n={n} of={of} className="font-medium" wholeClassName="text-muted" />
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

/** A past week's four counts, each with its whole: [what, n, out of]. */
function trendCounts(t: Dashboard["trend"][number]): Array<[string, number, number]> {
  return [
    ["Recibieron su Momento, de los estudiantes", t.delivered, t.enrolled],
    ["Abiertos antes del lunes, de los entregados", t.opened_before_monday, t.delivered],
    ["Con respuesta, de los entregados", t.replied, t.delivered],
    [
      "Pasan los controles al primer borrador, de los borradores automáticos",
      t.first_pass,
      t.drafted,
    ],
  ];
}

function TrendTable({ d }: { d: Dashboard }) {
  const now = d.trend.filter((t) => new Date(t.send_at) <= new Date(d.week.send_at));
  const heads: Array<[string, string]> = [
    ["Recibieron su Momento", "de los estudiantes"],
    ["Abiertos antes del lunes", "de los entregados"],
    ["Con respuesta", "de los entregados, hasta hoy"],
    ["Pasan los controles al primer borrador", "de los borradores automáticos"],
  ];
  return (
    <div className="hidden lg:block">
      <table className="w-full border-collapse text-left text-16">
        <caption className="sr-only">
          Las últimas semanas, de la más reciente a la más antigua, en números enteros.
        </caption>
        <thead>
          <tr className="type-record text-12 leading-[1.5] text-muted">
            <th scope="col" className="py-3 pr-6 align-bottom font-medium">
              Semana
            </th>
            {heads.map(([title, whole]) => (
              <th key={title} scope="col" className="py-3 pr-6 align-bottom font-medium last:pr-0">
                {title}
                <span className="block normal-case">{whole}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {now.map((t) => {
            const current = t.week_id === d.week.id;
            return (
              <tr key={t.week_id} className={cn("border-t border-line", current && "bg-paper")}>
                <th scope="row" className="py-3 pr-6 font-medium">
                  <Link
                    href={weekHref(t.number)}
                    aria-current={current ? "page" : undefined}
                    className="inline-flex min-h-[44px] items-center underline-offset-4 hover:underline"
                  >
                    Sem{NBSP}
                    {t.number} · {formatDayRange(t.starts_on, t.ends_on)}
                  </Link>
                </th>
                {trendCounts(t).map(([label, n, of]) => (
                  <td key={label} className="py-3 pr-6 last:pr-0">
                    <CountOf n={n} of={of} className="font-medium" wholeClassName="text-muted" />
                  </td>
                ))}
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
            <span className="font-medium [font-variant-numeric:lining-nums]">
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
        Estudiantes sin Momento entregado dos semanas o más seguidas, por sección. Las semanas de
        ausencia y sin clases no cuentan. No es una calificación de nadie.
      </p>
      <EquityMarks sections={sections} label="Estudiantes con dos semanas o más sin Momento" />
      <EquityLegend />
      {d.equityNames ? (
        d.equityNames.length > 0 ? (
          <div className="flex flex-col gap-2 pt-4">
            <Record>Solo los ve la coordinación de la etapa</Record>
            <EquityNames names={d.equityNames} />
          </div>
        ) : (
          <p className="m-0">Ningún estudiante de sus etapas lleva dos semanas sin Momento.</p>
        )
      ) : (
        <p className="m-0 max-w-[60ch]">
          {d.equityTotal === 0
            ? "Ningún estudiante lleva dos semanas o más sin Momento."
            : `${d.equityTotal} ${d.equityTotal === 1 ? "estudiante lleva" : "estudiantes llevan"} dos semanas o más sin Momento. `}
          {d.equityTotal > 0
            ? "Los nombres los ve la coordinación de cada etapa, que acuerda con el tutor el siguiente paso."
            : null}
        </p>
      )}
      <Record>Fuente: Momentos entregados hasta la {formatWeekLabel(d.week)}</Record>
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
  const [f, invitations] = await Promise.all([
    loadFigures(actor, now, d.schoolYear, weekHref),
    loadInvitations(actor, now),
  ]);
  const firstMoments = invitations.filter(
    (i) => i.moment?.status === "en_revision" && i.moment.authorId !== actor.id,
  ).length;

  const delivered = d.deadlinePassed;
  const attention = [
    ...d.notApprovedByFour.map(
      (s) =>
        `${formatSection(s.section_name)}: ${s.pending} ${s.pending === 1 ? "Momento quedó" : "Momentos quedaron"} sin aprobar a las 4:00 p. m.`,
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
    <main className="flex flex-col gap-12 px-6 pt-8 pb-12 tablet:px-8 lg:gap-16 lg:px-12 lg:pt-12">
      <StaffPageHead
        icon="tela"
        eyebrow={
          <>
            Dirección · {formatWeekLabel(d.week)}
            {delivered ? null : " · en curso"}
          </>
        }
        title="La cercanía de la escuela, contada cada semana."
        titleClassName="max-w-[24ch] leading-[1.05] tracking-[-0.02em]"
        lead={
          <>
            {stagesLabel(d.stages)}. Solo números enteros: cada cifra dice qué cuenta y de cuántos,
            sin porcentajes. Aquí no se lee ningún Momento ni ninguna respuesta de las familias.
          </>
        }
        meet={{
          icon: "momento",
          words: `Las familias reciben su Momento el viernes a las ${formatTime(d.week.send_at)}; aquí solo se cuenta`,
        }}
      >
        <nav aria-label="Semanas" className="flex flex-wrap gap-x-6 text-[15px]">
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
      </StaffPageHead>

      {firstMoments > 0 ? (
        <MessageCard
          from="Admisión"
          tone="night"
          action={{ href: "/admision", label: "Leer y decidir" }}
          data-first-moments=""
        >
          {firstMoments === 1
            ? "Una familia que nos visitó espera su primer Momento."
            : `${numberWord(firstMoments, true)} familias que nos visitaron esperan su primer Momento.`}
        </MessageCard>
      ) : null}
      <Lead d={d} />
      <ModuleGrid items={staffNav(actor.role).slice(1)} />
      <Tela f={f} />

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
            Momentos por aprobar antes del envío de las {formatTime(d.week.send_at)}. Cuando el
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
                <span className="font-medium [font-variant-numeric:lining-nums] tablet:text-right">
                  {r.pending === 0
                    ? "Todo aprobado"
                    : `${r.approved} de ${r.approved + r.pending} aprobados · faltan ${r.pending}`}
                </span>
              </div>
            ))}
          </div>
        </Section>
      ) : null}

      <Figure
        eyebrow="El recorrido de la semana"
        headingLevel={2}
        caption={`${formatWeekLabel(d.week)}. Cuántos Momentos llegaron a cada paso, del momento registrado a la respuesta de la familia, y de cuántas. Todas las barras usan la misma escala: los ${d.totals.enrolled} estudiantes.${d.stages.includes("global_secondary") ? " En Global Secondary cada estudiante escribe su Momento: esos no pasan por el borrador automático." : ""}`}
        source={
          delivered
            ? `Fuente: momentos, borradores y aprobaciones de la semana; entregas del ${formatDateTime(d.week.send_at)}; aperturas y respuestas contadas, nunca leídas`
            : `Se entregan el ${formatDateTime(d.week.send_at)} Hasta entonces los tres últimos pasos están por venir`
        }
      >
        <Steps
          steps={weekSteps(d.totals, delivered, d.week.send_at)}
          of={d.totals.enrolled}
          unit={{ one: "Momento", other: "Momentos" }}
          label={`El recorrido de la semana ${d.week.number}`}
        />
      </Figure>

      <div className="grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
        <section aria-label="Tendencia" className="flex min-w-0 flex-col gap-4">
          <Figure
            eyebrow="Tendencia"
            headingLevel={2}
            caption="Semana a semana desde el inicio del año. La barra oscura es lo contado; la columna clara, de cuántos: los estudiantes, o los Momentos entregados. Al lado, los dos números de la semana mostrada. Sin metas."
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
                label="Por semana: estudiantes que recibieron su Momento, de los estudiantes; Momentos abiertos antes del lunes y con respuesta, de los entregados"
              />
            ) : (
              <p className="m-0 border-t border-line py-4 text-muted">
                Todavía no se ha entregado ninguna semana.
              </p>
            )}
          </Figure>
          <p className="m-0 max-w-[60ch] text-14 text-muted">
            {d.targetsPending
              ? `Aún no hay ${WEEKS_BEFORE_TARGETS} semanas de datos. Las metas se fijan después de las primeras cuatro semanas con Momentos entregados.`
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
              label="Borradores automáticos que pasan los tres controles a la primera, de los borradores de la semana"
              value={
                d.firstPass.of > 0 ? `${d.firstPass.n} de ${d.firstPass.of}` : "Sin borradores"
              }
              source="Fuente: primer borrador automático de cada Momento, antes de cualquier edición"
            />
            <MeasureRow
              label="Segundos de grabación por momento (mediana por sección)"
              value={
                lastSeconds.length === 0
                  ? "Sin grabaciones"
                  : Math.round(Math.min(...lastSeconds)) === Math.round(Math.max(...lastSeconds))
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
              source={`Fuente: ${d.cost.windows} ${d.cost.windows === 1 ? "Momento" : "Momentos"} con borrador este mes`}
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
