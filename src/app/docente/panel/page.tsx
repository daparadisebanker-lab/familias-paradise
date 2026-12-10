import Link from "next/link";

import { Button, ButtonLink, EmptyState, Eyebrow, Record, TextLink, cn } from "@/components/ui";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { DELIVERY_ISSUE_COPY } from "@/lib/delivery/issues";
import {
  formatDateTime,
  formatLongDate,
  formatSection,
  formatTime,
  NBSP,
  numberWord,
} from "@/lib/format";
import { loadPanel, type CoverageMark, type PanelData } from "@/lib/review/panel";
import { loadPatterns, type PanelPattern } from "@/lib/review/patterns";
import { requestClock } from "@/lib/request-clock";

import { delegateAction, reviewPatternAction, revokeDelegationAction } from "./actions";

export const metadata = { title: "Mi sección" };

// Coverage marks (WCAG 1.4.1: never colour alone). Stage yellow is not a status, so a draft
// in preparation is plain paper with muted initials. Each mark has its own non-colour cue:
// a tick (ready), plain paper (in preparation), a dark fill (hard week), the one outline
// (missing) and struck initials (absent). The sr-only word carries the state for readers.
const MARK: Record<CoverageMark, { word: string; cell: string }> = {
  lista: { word: "Con borrador listo", cell: "bg-ey-tint" },
  borrador: { word: "Borrador en preparación", cell: "bg-paper text-muted" },
  dificil: { word: "Semana difícil: la escribe usted", cell: "bg-night text-on-night" },
  falta: { word: "Falta el momento", cell: "border border-night" },
  ausente: { word: "Ausente", cell: "text-muted line-through" },
};

/** 12 px stroke tick: the "ready" cue that does not depend on the jade fill. */
function Tick({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className={className}
    >
      <path d="M2.5 6.5 5 9l4.5-6" />
    </svg>
  );
}

/** The tutor's panel (E12-01, D03): my section this week, and what needs me today. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const { seccion } = await searchParams;
  const now = (await requestClock()).now();
  const data = await loadPanel(actor, { sectionId: seccion ?? null, now });

  if (!data) {
    return (
      <main className="px-6 lg:px-12">
        <EmptyState page title="Todavía no hay una semana abierta.">
          Cuando empiece la primera semana del año, verá aquí su sección.
        </EmptyState>
      </main>
    );
  }
  if (!data.section) {
    return (
      <main className="px-6 lg:px-12">
        <EmptyState page title="No tiene una sección a su cargo.">
          Este panel es para tutores. Sus clases están en Captura.
        </EmptyState>
      </main>
    );
  }
  const patterns = await loadPatterns(actor, data.section.id, data.week.schoolYear);
  return <Panel data={data} patterns={patterns} />;
}

function Panel({ data, patterns }: { data: PanelData; patterns: PanelPattern[] }) {
  const section = data.section!;
  const cov = data.coverage;
  const missing = data.students.filter((s) => s.mark === "falta");
  const enrolled = cov?.enrolled ?? data.students.length;
  const withMoment = cov?.withMoment ?? 0;
  const now = new Date(data.now);
  const closes = new Date(data.week.captureClosesAt);
  const sendAt = new Date(data.week.sendAt);
  const sameDay = formatLongDate(now) === formatLongDate(closes);

  return (
    <main className="flex flex-col gap-12 px-6 pt-12 pb-16 lg:px-12">
      <header className="flex flex-col gap-4">
        <Eyebrow>
          {formatSection(section.name)} · semana{NBSP}
          {data.week.number} · {formatDateTime(now)}
        </Eyebrow>
        <h1 className="m-0 max-w-[20ch] font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] lg:text-48">
          {data.week.isHoliday
            ? "Esta semana no hay ventanas."
            : `${numberWord(withMoment, true)} de ${numberWord(enrolled)} ventanas tienen un momento.`}
        </h1>
        {!data.week.isHoliday ? (
          <p className="m-0 text-muted">
            {data.week.captureOpen
              ? `La captura cierra ${sameDay ? "hoy" : `el ${formatLongDate(closes)}`} a las ${formatTime(closes)} `
              : "La captura ya cerró. "}
            {data.week.pastSend
              ? "El envío de esta semana ya salió."
              : `Las ventanas se envían el ${formatLongDate(sendAt)} a las ${formatTime(sendAt)}`}
          </p>
        ) : null}
        {data.sections.length > 1 ? (
          <nav aria-label="Secciones" className="flex flex-wrap gap-4 text-[15px]">
            {data.sections.map((s) => (
              <Link
                key={s.id}
                href={`/docente/panel?seccion=${s.id}`}
                aria-current={s.id === section.id ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] items-center underline-offset-4 hover:underline",
                  s.id === section.id ? "font-semibold underline" : "text-muted",
                )}
              >
                {formatSection(s.name)}
              </Link>
            ))}
          </nav>
        ) : null}
        {!data.week.isHoliday ? (
          <div className="pt-2 lg:max-w-[360px]">
            {data.week.captureOpen && missing.length > 0 ? (
              <ButtonLink href="/docente/captura">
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
      </header>

      <div className="grid gap-12 lg:grid-cols-2">
        {/* Coverage of the week */}
        <section aria-labelledby="cov" className="flex flex-col gap-4">
          <Eyebrow as="h2">
            <span id="cov">Cobertura de la semana</span>
          </Eyebrow>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-2 p-0">
            {data.students.map((s) => (
              <li
                key={s.studentId}
                title={`${s.shortName}: ${MARK[s.mark].word}`}
                className={cn(
                  "relative flex h-12 items-center justify-center rounded-sm font-mono text-12 font-medium",
                  MARK[s.mark].cell,
                )}
              >
                <span aria-hidden="true">{s.initials}</span>
                {s.mark === "lista" ? (
                  <Tick className="absolute top-1 right-1 text-ey-deep" />
                ) : null}
                <span className="sr-only">
                  {s.shortName}: {MARK[s.mark].word}
                </span>
              </li>
            ))}
          </ul>
          <div aria-hidden="true" className="flex flex-wrap gap-4 text-14 text-muted">
            {(["lista", "borrador", "dificil", "falta", "ausente"] as const).map((m) => (
              <span key={m} className="inline-flex items-center gap-2">
                <span
                  className={cn(
                    "relative flex size-4 items-center justify-center rounded-sm",
                    MARK[m].cell,
                  )}
                >
                  {m === "lista" ? <Tick className="text-ey-deep" /> : null}
                  {m === "ausente" ? <span className="block h-px w-3 bg-muted" /> : null}
                </span>
                {MARK[m].word}
              </span>
            ))}
          </div>
          {missing.length > 0 ? (
            <p className="m-0 text-16">
              <span className="font-semibold">Falta el momento de: </span>
              {missing.map((s) => s.shortName).join(", ")}
            </p>
          ) : (
            <p className="m-0 text-16">Todos sus estudiantes tienen un momento esta semana.</p>
          )}
        </section>

        {/* Replies waiting */}
        <section aria-labelledby="rep" className="flex flex-col gap-4">
          <Eyebrow as="h2">
            <span id="rep">Respuestas de las familias</span>
          </Eyebrow>
          {data.replies.waiting === 0 ? (
            <p className="m-0 font-voice text-24 leading-[1.2]">
              Ninguna respuesta espera su lectura.
            </p>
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

        {/* Students to watch: two weeks or more without a window */}
        <section aria-labelledby="gaps" className="flex flex-col gap-4">
          <Eyebrow as="h2">
            <span id="gaps">Estudiantes a mirar</span>
          </Eyebrow>
          {data.gaps.length === 0 ? (
            <p className="m-0 text-14 text-muted">
              Ningún estudiante lleva dos semanas o más sin ventana.
            </p>
          ) : (
            <ul className="m-0 list-none border-b border-line p-0">
              {data.gaps.map((g) => (
                <li
                  key={g.studentId}
                  className="flex items-baseline justify-between gap-4 border-t border-line py-3"
                >
                  <span className="font-semibold">{g.name}</span>
                  <Record>
                    {g.weeksWithout === 1
                      ? "Una semana"
                      : `${numberWord(g.weeksWithout, true)} semanas`}{" "}
                    sin ventana
                  </Record>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Delivery issues (app.delivery_issues): the same list the office works from */}
        <section aria-labelledby="fail" className="flex flex-col gap-4">
          <Eyebrow as="h2">
            <span id="fail">Envíos que no llegaron</span>
          </Eyebrow>
          {data.deliveryIssues.length === 0 ? (
            <p className="m-0 text-14 text-muted">
              Todas las ventanas aprobadas de esta semana y la anterior llegaron.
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
                La secretaría revisa el número o el correo de la familia. Usted no tiene que
                reenviar nada.
              </p>
            </>
          )}
        </section>
      </div>

      <Patterns patterns={patterns} />

      {/* Two right edges only: the full width (above) and the left column (here). */}
      {data.canDelegate && !data.week.isHoliday ? (
        <div className="grid gap-12 lg:grid-cols-2">
          <Delegation data={data} />
        </div>
      ) : null}
    </main>
  );
}

/** E4-07: when the tutor is absent, coordination approves this week in their place. */
function Delegation({ data }: { data: PanelData }) {
  const section = data.section!;
  return (
    <section aria-labelledby="del" className="flex flex-col gap-4">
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
        <form action={delegateAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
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
    <section aria-labelledby="pat" className="flex flex-col gap-4">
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
                      ? `Propuesto · en ${numberWord(p.evidence)} ${p.evidence === 1 ? "ventana" : "ventanas"}`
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
