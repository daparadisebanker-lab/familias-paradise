import Link from "next/link";

import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { EmptyState, Eyebrow, Record, cn } from "@/components/ui";
import { Figure, Steps } from "@/components/viz";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime, formatSection, formatTime, NBSP, numberWord } from "@/lib/format";
import { reviewProgress } from "@/lib/review/figures";
import { loadReview } from "@/lib/review/load";
import type { ReviewData } from "@/lib/review/types";
import { requestClock } from "@/lib/request-clock";

import { ReviewBoard } from "./_components/ReviewBoard";

export const metadata = { title: "Revisión del viernes" };

/** The Friday review (E4-01 to E4-07, V08 / D02). */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ seccion?: string }>;
}) {
  const actor = await requireStaff(AREA_ROLES.docente);
  const { seccion } = await searchParams;
  const now = (await requestClock()).now();
  const data = await loadReview(actor, { sectionId: seccion ?? null, now });

  if (!data) {
    return (
      <main className={STAFF_GUTTER}>
        <EmptyState page title="Todavía no hay una semana abierta.">
          Cuando empiece la primera semana del año, sus Momentos aparecerán aquí para revisarlos.
        </EmptyState>
      </main>
    );
  }

  return (
    <main className={cn("flex flex-col gap-12 pt-12 pb-16", STAFF_GUTTER)}>
      {data.late && data.late.length > 0 ? <LateSections data={data} /> : null}
      {!data.section ? (
        <EmptyState page title="No tiene secciones para revisar esta semana.">
          La revisión la hace el tutor de cada sección, o quien coordina cuando se la delegan.
        </EmptyState>
      ) : data.week.isHoliday ? (
        <EmptyState page title="Esta semana no hay Momentos.">
          {data.week.holidayLabel ? `${data.week.holidayLabel}. ` : ""}El próximo Momento sale el
          viernes de la semana siguiente.
        </EmptyState>
      ) : data.rows.length === 0 ? (
        <>
          <Header data={data} />
          <EmptyState title="No hay estudiantes matriculados en esta sección.">
            Si falta alguien, avise a la secretaría.
          </EmptyState>
        </>
      ) : (
        <ReviewBoard data={data} header={<Header data={data} />} />
      )}
    </main>
  );
}

function Header({ data }: { data: ReviewData }) {
  const section = data.section!;
  const toReview = data.rows.filter(
    (r) => r.windowId && !["sin_momento", "ausente", "descartada"].includes(r.state),
  ).length;
  const sendLine = data.week.pastSend
    ? "Lo que apruebe ahora sale en el próximo envío"
    : `Se envían a las ${formatTime(data.week.sendAt)}`;
  return (
    <header className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Eyebrow>
              {formatSection(section.name)} · semana{NBSP}
              {data.week.number}
              {data.tutorName ? ` · ${data.tutorName}` : ""}
              {section.capacity === "delegate" ? " · por delegación" : ""}
            </Eyebrow>
            <Record>
              {formatDateTime(new Date(data.now))} · {sendLine}
            </Record>
          </div>
          <h1 className="m-0 max-w-[16ch] font-voice text-38 leading-[1.08] font-semibold tracking-[-0.01em] xl:text-60">
            {toReview === 1
              ? "Un Momento, una revisión."
              : `${numberWord(toReview, true, "m")} Momentos, una revisión.`}
          </h1>
          <p className="m-0 max-w-[60ch] text-16 text-muted lg:text-20">
            Usted ya vio los momentos durante la semana. Hoy solo confirma que cada Momento dice
            algo verdadero.
          </p>
        </div>
        {data.sections.length > 1 ? (
          <nav aria-label="Secciones" className="flex flex-wrap gap-4 text-[15px]">
            {data.sections.map((s) => (
              <Link
                key={s.id}
                href={`/docente/revision?seccion=${s.id}`}
                aria-current={s.id === section.id ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] items-center underline-offset-4 hover:underline",
                  s.id === section.id ? "font-semibold underline" : "text-muted",
                )}
              >
                {formatSection(s.name)}
                {s.capacity === "delegate" ? " (delegada)" : ""}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
      <Figure
        eyebrow={`La semana de ${formatSection(section.name)}`}
        caption={`Un Momento por estudiante: hasta dónde llegó el de cada uno de los ${numberWord(data.enrolled)} de la sección. Solo cuentas.`}
        source={`Momentos de la semana ${data.week.number} · sin los de semanas anteriores`}
      >
        <Steps
          steps={reviewProgress(data.rows, data.week.id)}
          of={Math.max(1, data.enrolled)}
          unit={{ one: "Momento", other: "Momentos" }}
          label="La semana de la sección, paso a paso"
        />
      </Figure>
    </header>
  );
}

/** Coordinator view (E4-06): sections still unapproved after the send time. */
function LateSections({ data }: { data: ReviewData }) {
  const late = data.late!;
  return (
    <section aria-labelledby="late-title" className="flex flex-col gap-4">
      <Eyebrow as="h2">
        <span id="late-title">Sin aprobar después de las {formatTime(data.week.sendAt)}</span>
      </Eyebrow>
      <p className="m-0 max-w-[60ch] text-muted">
        Estos Momentos no salieron. Se quedan para el lunes, salvo que el tutor, o usted por
        delegación, los apruebe antes.
      </p>
      <div role="list" className="border-b border-line">
        {late.map((s) => (
          <div
            role="listitem"
            key={s.sectionId}
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t border-line py-4 lg:grid-cols-[160px_minmax(0,1fr)_auto]"
          >
            <span className="font-semibold">{formatSection(s.sectionName)}</span>
            <span className="order-3 col-span-2 text-14 text-muted lg:order-none lg:col-span-1 lg:text-16">
              {s.pending === 1 ? "Un Momento sin aprobar" : `${s.pending} Momentos sin aprobar`}
              {s.flagged > 0 ? ` · ${s.flagged} por revisar` : ""}
              {s.hard > 0 ? ` · ${s.hard} semana difícil` : ""}
              {s.tutorName ? ` · ${s.tutorName}` : ""}
            </span>
            <Record className="self-center text-right">
              {s.delegated ? "Delegada" : "Con su tutor"}
            </Record>
          </div>
        ))}
      </div>
    </section>
  );
}
