import Link from "next/link";
import { Fragment } from "react";

import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { Button, ButtonLink, EmptyState, Eyebrow, Record, TextLink, cn } from "@/components/ui";
import { Figure } from "@/components/viz";
import { Telar, telarLegend } from "@/components/viz/docente/Telar";
import { WeekStates } from "@/components/viz/docente/WeekStates";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { DELIVERY_ISSUE_COPY } from "@/lib/delivery/issues";
import { STAGE_ATTR } from "@/lib/domain/enums";
import {
  formatDateTime,
  formatLongDate,
  formatSection,
  formatTime,
  NBSP,
  numberWord,
} from "@/lib/format";
import {
  loadTelar,
  stateCounts,
  telarHref,
  telarRows,
  untouched,
  weekState,
  type TelarData,
  type TelarRow,
} from "@/lib/review/figures";
import { loadPanel, type PanelData } from "@/lib/review/panel";
import { loadPatterns, type PanelPattern } from "@/lib/review/patterns";
import { requestClock } from "@/lib/request-clock";
import { weekAxis } from "@/lib/viz";

import { delegateAction, reviewPatternAction, revokeDelegationAction } from "./actions";

export const metadata = { title: "Mi sección" };

const MAIN = cn("flex flex-col gap-12 pt-12 pb-16", STAFF_GUTTER);

/**
 * «El telar» (E12-01, D03, VISUAL_VISION §6): the tutor's section as a figure, students
 * down and the year's weeks across, with this week's state in the «Hoy» column and the four
 * questions after the weeks; then what needs the tutor today (replies, students to look at,
 * deliveries that did not arrive, patterns, delegation). A subject teacher sees the telar of
 * each section they teach, without the review and delegation tools.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const { seccion } = await searchParams;
  const now = (await requestClock()).now();
  const telar = await loadTelar(actor, { sectionId: seccion ?? null, now });

  if (!telar) {
    return (
      <main className={STAFF_GUTTER}>
        <EmptyState page title="Todavía no hay una semana abierta.">
          Cuando empiece la primera semana del año, verá aquí su sección.
        </EmptyState>
      </main>
    );
  }
  if (!telar.section) {
    return (
      <main className={STAFF_GUTTER}>
        <EmptyState page title="No tiene una sección a su cargo.">
          Este panel es para tutores. Sus clases están en Captura.
        </EmptyState>
      </main>
    );
  }
  if (telar.section.role === "teacher") return <TeacherPanel telar={telar} />;

  const data = await loadPanel(actor, { sectionId: telar.section.id, now });
  if (!data?.section || data.section.id !== telar.section.id) return <TeacherPanel telar={telar} />;
  const patterns = await loadPatterns(actor, data.section.id, data.week.schoolYear);
  return <Panel data={data} telar={telar} patterns={patterns} />;
}

/** Section links when the person has more than one: tutor first, then delegate, then teacher. */
function SectionNav({ telar }: { telar: TelarData }) {
  if (telar.sections.length < 2) return null;
  return (
    <nav aria-label="Secciones" className="flex flex-wrap gap-x-6 text-[15px]">
      {telar.sections.map((s) => (
        <Link
          key={s.id}
          href={`/docente/panel?seccion=${s.id}`}
          aria-current={s.id === telar.section?.id ? "page" : undefined}
          className={cn(
            "flex min-h-[44px] items-center underline-offset-4 transition-state hover:underline",
            s.id === telar.section?.id ? "font-semibold underline" : "text-muted",
          )}
        >
          {formatSection(s.name)}
          {s.role === "delegate" ? " (delegada)" : ""}
        </Link>
      ))}
    </nav>
  );
}

/** The telar of the section, framed: what it counts, its marks, its source. */
function TelarFigure({
  telar,
  rows,
  withNotes = false,
}: {
  telar: TelarData;
  rows: TelarRow[];
  withNotes?: boolean;
}) {
  const section = telar.section!;
  const today = telar.week.number;
  const weeks = weekAxis(telar.weeks, today);
  const delivered = rows.reduce((n, r) => n + r.cells.filter((c) => c.kind === "knot").length, 0);
  const who = section.role === "teacher" ? "la sección" : "usted";
  return (
    <Figure
      eyebrow={`El telar de ${formatSection(section.name)}`}
      headingLevel={2}
      lead={
        delivered === 0
          ? "Todavía no llegó ningún Momento este año."
          : `${delivered === 1 ? "Un Momento llegó" : `${numberWord(delivered, true)} Momentos llegaron`} a casa este año, a ${rows.length === 1 ? "un estudiante" : `${numberWord(rows.length)} estudiantes`}.`
      }
      caption={`Un nudo por cada Momento que llegó a una familia, una casa cuando la familia respondió y, en la columna «Hoy», cómo va el de esta semana. Muestra dónde ha mirado ${who}, no cómo le va a cada estudiante.${withNotes ? " Bajo el nombre, quien lleva dos semanas o más sin Momento." : ""}`}
      legend={telarLegend(rows)}
      source={`Momentos entregados · ${formatSection(section.name)} · ${formatDateTime(new Date(telar.now))}`}
      stage={STAGE_ATTR[section.stage]}
    >
      <Telar rows={rows} weeks={weeks} today={today} sectionName={formatSection(section.name)} />
    </Figure>
  );
}

/** This week's states as five counts, and who still has no moment. */
function ThisWeek({ telar }: { telar: TelarData }) {
  const counts = stateCounts(telar.students);
  const missing = telar.students.filter(
    (s) => !s.current.absent && weekState(s.current).words === "Sin momento",
  );
  const absent = telar.students.filter((s) => s.current.absent);
  const missingHref = (id: string) =>
    telar.week.captureOpen ? telarHref.capture(telar.section!.id, id) : telarHref.student(id);
  return (
    <Figure
      eyebrow={`Esta semana · semana${NBSP}${telar.week.number}`}
      caption={`Dónde está esta semana el Momento de cada uno de sus ${telar.students.length} estudiantes, con las marcas de la columna «Hoy». Las cinco cifras suman ${telar.students.length}.`}
    >
      <div className="flex flex-col gap-4">
        <WeekStates counts={counts} label="Los Momentos de esta semana, por estado" />
        {telar.students.length > 0 ? (
          missing.length > 0 ? (
            <p className="m-0 text-16">
              <span className="font-semibold">Falta el momento de: </span>
              {missing.map((s, i) => (
                <Fragment key={s.id}>
                  {i > 0 ? ", " : ""}
                  <TextLink href={missingHref(s.id)} prefetch={false}>
                    {s.shortName}
                  </TextLink>
                </Fragment>
              ))}
            </p>
          ) : (
            <p className="m-0 text-16">Todos sus estudiantes tienen un momento esta semana.</p>
          )
        ) : null}
        {absent.length > 0 ? (
          <Record>Ausentes esta semana: {absent.map((s) => s.shortName).join(", ")}</Record>
        ) : null}
      </div>
    </Figure>
  );
}

/** For each question, whom it has not reached yet. */
function NotYet({ telar }: { telar: TelarData }) {
  const list = untouched(telar.students);
  return (
    <section aria-labelledby="preg" className="flex min-w-0 flex-col gap-4">
      <Eyebrow as="h2">
        <span id="preg">Preguntas que todavía no aparecen</span>
      </Eyebrow>
      <p className="m-0 max-w-[60ch] text-14 text-muted">
        Las cuatro preguntas del Programa de Desarrollo Personal Paradise y los estudiantes cuyos
        Momentos de este año todavía no hablan de ella. Dice dónde mirar después, no una falta.
      </p>
      <ul className="m-0 list-none border-b border-line p-0">
        {list.map((q) => (
          <li key={q.question} className="flex flex-col gap-1 border-t border-line py-3">
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-semibold">{q.label}</span>
              <Record>
                {q.students.length === 0
                  ? "Ya en los Momentos de todos"
                  : q.students.length === 1
                    ? "Todavía no en uno"
                    : `Todavía no en ${numberWord(q.students.length)}`}
              </Record>
            </div>
            {q.students.length > 0 ? (
              <p className="m-0 text-14 leading-[1.6]">
                {q.students.map((s, i) => (
                  <Fragment key={s.id}>
                    {i > 0 ? ", " : ""}
                    <Link
                      href={telarHref.student(s.id)}
                      prefetch={false}
                      className="inline-flex min-h-[44px] items-center underline-offset-4 transition-state hover:underline"
                    >
                      {s.name}
                    </Link>
                  </Fragment>
                ))}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Panel({
  data,
  telar,
  patterns,
}: {
  data: PanelData;
  telar: TelarData;
  patterns: PanelPattern[];
}) {
  const section = data.section!;
  const cov = data.coverage;
  const missing = data.students.filter((s) => s.mark === "falta");
  const enrolled = cov?.enrolled ?? data.students.length;
  const withMoment = cov?.withMoment ?? 0;
  const now = new Date(data.now);
  const closes = new Date(data.week.captureClosesAt);
  const sendAt = new Date(data.week.sendAt);
  const sameDay = formatLongDate(now) === formatLongDate(closes);
  const notes = new Map(
    data.gaps.map((g) => [
      g.studentId,
      g.weeksWithout === 1 ? "1 semana sin Momento" : `${g.weeksWithout} semanas sin Momento`,
    ]),
  );
  const rows = telarRows(telar, notes);

  return (
    <main className={MAIN}>
      <header className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <div
          className="flex min-w-0 flex-col gap-4"
          data-live-kinds="ventana_estado ventana_aprobada ventana_entregada"
        >
          <Eyebrow>
            {formatSection(section.name)} · semana{NBSP}
            {data.week.number} · {formatDateTime(now)}
          </Eyebrow>
          <h1 className="m-0 max-w-[22ch] font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] xl:text-48">
            {data.week.isHoliday
              ? "Esta semana no hay Momentos."
              : `${numberWord(withMoment, true, "m")} de ${numberWord(enrolled)} estudiantes ${withMoment === 1 ? "tiene" : "tienen"} un momento registrado.`}
          </h1>
          {!data.week.isHoliday ? (
            <p className="m-0 max-w-[60ch] text-muted">
              {data.week.captureOpen
                ? `La captura cierra ${sameDay ? "hoy" : `el ${formatLongDate(closes)}`} a las ${formatTime(closes)} `
                : "La captura ya cerró. "}
              {data.week.pastSend
                ? "El envío de esta semana ya salió."
                : `Los Momentos se envían el ${formatLongDate(sendAt)} a las ${formatTime(sendAt)}`}
            </p>
          ) : null}
          <SectionNav telar={telar} />
          {section.stage === "global_secondary" ? (
            <TextLink
              href={`/docente/ascend?seccion=${section.id}`}
              prefetch={false}
              className="inline-flex min-h-[44px] items-center self-start text-[15px]"
            >
              Paradise Ascend en la sección
            </TextLink>
          ) : null}
          {!data.week.isHoliday ? (
            <div className="pt-2 tablet:max-w-[360px]">
              {data.week.captureOpen && missing.length > 0 ? (
                <ButtonLink href={`/docente/captura?seccion=${section.id}`}>
                  {missing.length === 1
                    ? "Grabar la que falta"
                    : `Grabar las ${missing.length} que faltan`}
                </ButtonLink>
              ) : (
                <ButtonLink href={`/docente/revision?seccion=${section.id}`}>
                  Revisar y aprobar
                </ButtonLink>
              )}
            </div>
          ) : null}
        </div>
        {!data.week.isHoliday ? <ThisWeek telar={telar} /> : null}
      </header>

      <TelarFigure telar={telar} rows={rows} withNotes={notes.size > 0} />

      <div className="grid gap-12 tablet:grid-cols-2 tablet:gap-8 lg:gap-12">
        <NotYet telar={telar} />
        <div className="flex min-w-0 flex-col gap-12">
          <Replies data={data} />
          <Gaps data={data} />
          <Deliveries data={data} />
        </div>
      </div>

      <Patterns patterns={patterns} />

      {/* Two right edges only: the full width (above) and the left column (here). */}
      {data.canDelegate && !data.week.isHoliday ? (
        <div className="grid gap-12 tablet:grid-cols-2 tablet:gap-8 lg:gap-12">
          <Delegation data={data} />
        </div>
      ) : null}
    </main>
  );
}

/** A subject teacher (or anyone without the review of the section): the telar, to see. */
function TeacherPanel({ telar }: { telar: TelarData }) {
  const section = telar.section!;
  const rows = telarRows(telar);
  const now = new Date(telar.now);
  const open = telar.week.captureOpen && !telar.week.isHoliday && !telar.sectionOff;
  return (
    <main className={MAIN}>
      <header className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <div
          className="flex min-w-0 flex-col gap-4"
          data-live-kinds="ventana_estado ventana_aprobada ventana_entregada"
        >
          <Eyebrow>
            {formatSection(section.name)} · semana{NBSP}
            {telar.week.number} · {formatDateTime(now)}
          </Eyebrow>
          <h1 className="m-0 max-w-[22ch] font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] xl:text-48">
            {`Los Momentos de ${formatSection(section.name)}, semana a semana.`}
          </h1>
          <p className="m-0 max-w-[60ch] text-muted">
            Usted enseña en esta sección. Aquí ve lo que llegó a cada familia y cómo va esta semana.
            La revisión y la aprobación son de su tutoría.
          </p>
          <SectionNav telar={telar} />
          {open ? (
            <div className="pt-2 tablet:max-w-[360px]">
              <ButtonLink href={`/docente/captura?seccion=${section.id}`}>
                Grabar un momento
              </ButtonLink>
            </div>
          ) : null}
        </div>
        {!telar.week.isHoliday ? <ThisWeek telar={telar} /> : null}
      </header>
      <TelarFigure telar={telar} rows={rows} />
      <div className="grid gap-12 tablet:grid-cols-2 tablet:gap-8 lg:gap-12">
        <NotYet telar={telar} />
      </div>
    </main>
  );
}

/** Replies waiting for the tutor, with the 24-hour promise. */
function Replies({ data }: { data: PanelData }) {
  return (
    <section aria-labelledby="rep" className="flex min-w-0 flex-col gap-4">
      <Eyebrow as="h2">
        <span id="rep">Respuestas de las familias</span>
      </Eyebrow>
      {data.replies.waiting === 0 ? (
        <p className="m-0 font-voice text-24 leading-[1.2]">Ninguna respuesta espera su lectura.</p>
      ) : (
        <>
          <p className="m-0 font-voice text-30 leading-[1.15] font-semibold">
            {data.replies.waiting === 1
              ? "Una respuesta por leer."
              : `${numberWord(data.replies.waiting, true)} respuestas por leer.`}
          </p>
          {data.replies.firstDueAt ? (
            <Record
              tone="inherit"
              className={data.replies.overdue > 0 ? "font-medium text-gp-deep" : "text-muted"}
            >
              {data.replies.overdue > 0
                ? `${data.replies.overdue === 1 ? "Una venció" : `${data.replies.overdue} vencieron`} · la promesa es de 24 horas`
                : `La primera vence el ${formatDateTime(data.replies.firstDueAt)}`}
            </Record>
          ) : null}
          <TextLink
            href="/docente/respuestas"
            className="inline-flex min-h-[44px] items-center self-start"
          >
            Leer las respuestas
          </TextLink>
        </>
      )}
    </section>
  );
}

/** Students to watch: two weeks or more without a window (app.equity_gaps). */
function Gaps({ data }: { data: PanelData }) {
  return (
    <section aria-labelledby="gaps" className="flex min-w-0 flex-col gap-4">
      <Eyebrow as="h2">
        <span id="gaps">Estudiantes a mirar</span>
      </Eyebrow>
      {data.gaps.length === 0 ? (
        <p className="m-0 text-14 text-muted">
          Ningún estudiante lleva dos semanas o más sin Momento.
        </p>
      ) : (
        <ul className="m-0 list-none border-b border-line p-0">
          {data.gaps.map((g) => (
            <li key={g.studentId} className="border-t border-line">
              <Link
                href={telarHref.student(g.studentId)}
                prefetch={false}
                className="flex min-h-[44px] flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3 text-night no-underline transition-state hover:bg-paper"
              >
                <span className="font-semibold">{g.name}</span>
                <Record>
                  {g.weeksWithout === 1
                    ? "Una semana"
                    : `${numberWord(g.weeksWithout, true)} semanas`}{" "}
                  sin Momento
                </Record>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Delivery issues (app.delivery_issues): the same list the office works from. */
function Deliveries({ data }: { data: PanelData }) {
  return (
    <section aria-labelledby="fail" className="flex min-w-0 flex-col gap-4">
      <Eyebrow as="h2">
        <span id="fail">Envíos que no llegaron</span>
      </Eyebrow>
      {data.deliveryIssues.length === 0 ? (
        <p className="m-0 text-14 text-muted">
          Todos los Momentos aprobados de esta semana y la anterior llegaron.
        </p>
      ) : (
        <>
          <ul className="m-0 list-none border-b border-line p-0">
            {data.deliveryIssues.map((f) => (
              <li
                key={`${f.windowId}:${f.guardianName}`}
                className="flex flex-col gap-1 border-t border-line py-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="font-semibold">
                    {f.studentName}{" "}
                    <span className="font-normal text-muted">· {f.guardianName}</span>
                  </span>
                  <Record>
                    {f.channel === "whatsapp"
                      ? "WhatsApp"
                      : f.channel === "email"
                        ? "Correo"
                        : "Sin canal"}{" "}
                    · semana{NBSP}
                    {f.weekNumber}
                    {f.since ? ` · ${formatDateTime(f.since)}` : ""}
                  </Record>
                </div>
                <p className="m-0 text-14">{DELIVERY_ISSUE_COPY[f.issue]}</p>
              </li>
            ))}
          </ul>
          <p className="m-0 text-14 text-muted">
            La secretaría revisa el número o el correo de la familia. Usted no tiene que reenviar
            nada.
          </p>
        </>
      )}
    </section>
  );
}

/** E4-07: when the tutor is absent, coordination approves this week in their place. */
function Delegation({ data }: { data: PanelData }) {
  const section = data.section!;
  return (
    <section aria-labelledby="del" className="flex min-w-0 flex-col gap-4">
      <Eyebrow as="h2">
        <span id="del">Si usted no está el viernes</span>
      </Eyebrow>
      <p className="m-0 text-16">
        Puede delegar la revisión de esta semana a coordinación. Quien la reciba aprueba en su
        lugar; el registro guarda que fue por delegación.
      </p>
      {data.delegations.length > 0 ? (
        <ul className="m-0 list-none border-b border-line p-0">
          {data.delegations.map((d) => (
            <li
              key={d.id}
              className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-3"
            >
              <span>
                <span className="font-semibold">{d.delegateName}</span>
                <span className="text-muted"> · desde el {formatDateTime(d.grantedAt)}</span>
              </span>
              {d.mine ? (
                <form action={revokeDelegationAction}>
                  <input type="hidden" name="delegationId" value={d.id} />
                  <Button type="submit" variant="text">
                    Retirar
                  </Button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {data.coordinators.length > 0 ? (
        <form action={delegateAction} className="flex flex-col gap-3 xl:flex-row xl:items-end">
          <input type="hidden" name="sectionId" value={section.id} />
          <input type="hidden" name="weekId" value={data.week.id} />
          <div className="flex flex-1 flex-col gap-2">
            <label
              htmlFor="delegateId"
              className="font-mono text-11 font-medium tracking-[0.1em] text-muted uppercase"
            >
              Coordinación
            </label>
            <select
              id="delegateId"
              name="delegateId"
              required
              className="min-h-[48px] w-full rounded-sm border border-line bg-paper px-4 text-16 text-night"
            >
              {data.coordinators.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="secondary">
            Delegar la revisión
          </Button>
        </form>
      ) : (
        <p className="m-0 text-14 text-muted">
          No hay personas de coordinación activas para delegar.
        </p>
      )}
    </section>
  );
}

/**
 * E8-02: what repeats across a student's year. A proposal reaches the family's thread only
 * once a person of the section approves it; an approved one can be withdrawn.
 */
function Patterns({ patterns }: { patterns: PanelPattern[] }) {
  const proposed = patterns.filter((p) => p.status === "propuesto");
  const approved = patterns.filter((p) => p.status === "aprobado");
  return (
    <section aria-labelledby="pat" className="flex min-w-0 flex-col gap-4">
      <Eyebrow as="h2">
        <span id="pat">Lo que se repite</span>
      </Eyebrow>
      {patterns.length === 0 ? (
        <p className="m-0 text-14 text-muted">
          Todavía no hay patrones propuestos para su sección.
        </p>
      ) : (
        <>
          <p className="m-0 max-w-[60ch] text-14 text-muted">
            La familia lo lee en el hilo del año solo si usted lo aprueba. Puede retirarlo cuando
            quiera.
          </p>
          <ul className="m-0 list-none border-b border-line p-0">
            {[...proposed, ...approved].map((p) => (
              <li key={p.id} className="flex flex-col gap-2 border-t border-line py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="font-semibold">{p.studentName}</span>
                  <Record>
                    {p.status === "propuesto"
                      ? `Propuesto · en ${numberWord(p.evidence, false, "m")} ${p.evidence === 1 ? "Momento" : "Momentos"}`
                      : `En su hilo · aprobado ${p.reviewedAt ? formatDateTime(p.reviewedAt) : ""}${p.reviewedBy ? ` · ${p.reviewedBy}` : ""}`}
                  </Record>
                </div>
                <p className="m-0 font-voice text-20 leading-[1.3]">{p.statement}</p>
                {p.detail ? <p className="m-0 text-14 text-muted">{p.detail}</p> : null}
                <form action={reviewPatternAction} className="flex flex-wrap gap-3 pt-1">
                  <input type="hidden" name="patternId" value={p.id} />
                  {p.status === "propuesto" ? (
                    <Button type="submit" name="decision" value="aprobado" variant="secondary">
                      Aprobar para su hilo
                    </Button>
                  ) : null}
                  <Button type="submit" name="decision" value="descartado" variant="text">
                    {p.status === "propuesto" ? "Descartar" : "Retirar del hilo"}
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
