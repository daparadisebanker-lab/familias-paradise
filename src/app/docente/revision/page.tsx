import { StaffPageHead } from "@/components/docente/parts";
import { SectionSwitch } from "@/components/docente/SectionSwitch";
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
    <main className={cn("flex flex-col gap-8 pt-8 pb-16 lg:pt-12", STAFF_GUTTER)}>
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
        <ReviewBoard
          data={data}
          header={<Header data={data} />}
          intro={<WeekFigure data={data} />}
          frame={{
            detail: `Semana ${data.week.number}`,
            counts: frameCounts(data),
          }}
        />
      )}
    </main>
  );
}

/** Momentos of this week still to look at (not empty, absent or discarded). */
function toReviewCount(data: ReviewData): number {
  return data.rows.filter(
    (r) => r.windowId && !["sin_momento", "ausente", "descartada"].includes(r.state),
  ).length;
}

/** The frame's counts, with the stage's icons: drafts that pass, to review, approved. */
function frameCounts(data: ReviewData) {
  const steps = reviewProgress(data.rows, data.week.id);
  const passing = steps.find((s) => s.key === "controles")?.n ?? 0;
  const approved = steps.find((s) => s.key === "aprobadas")?.n ?? 0;
  const flagged = data.rows.filter((r) => r.state === "por_revisar").length;
  return [
    { icon: "controles" as const, text: `${passing} pasan los controles` },
    ...(flagged > 0 ? [{ icon: "borrador" as const, text: `${flagged} por revisar` }] : []),
    { icon: "revision" as const, text: `${approved} de ${data.enrolled} aprobados` },
  ];
}

function Header({ data }: { data: ReviewData }) {
  const section = data.section!;
  const toReview = toReviewCount(data);
  const sendLine = data.week.pastSend
    ? "Lo que apruebe ahora sale en el próximo envío"
    : `Se envían a las ${formatTime(data.week.sendAt)}`;
  return (
    <StaffPageHead
      icon="revision"
      eyebrow={
        <>
          {formatSection(section.name)} · semana{NBSP}
          {data.week.number}
          {data.tutorName ? ` · ${data.tutorName}` : ""}
          {section.capacity === "delegate" ? " · por delegación" : ""}
          {" · "}
          {formatDateTime(new Date(data.now))}
        </>
      }
      title={
        toReview === 1
          ? "Un Momento, una revisión."
          : `${numberWord(toReview, true, "m")} Momentos, una revisión.`
      }
      titleClassName="max-w-[16ch] xl:text-60"
      lead={
        <>
          Usted ya vio los momentos durante la semana. Hoy solo confirma que cada Momento dice algo
          verdadero. <Record className="pt-2">{sendLine}</Record>
        </>
      }
      meet={{
        icon: "momento",
        words: data.week.pastSend
          ? "La familia recibe el Momento en el próximo envío, solo si usted lo aprueba"
          : `La familia recibe el Momento el viernes a las ${formatTime(data.week.sendAt)}, solo si usted lo aprueba`,
        stage: section.stage,
      }}
    >
      <SectionSwitch
        sections={data.sections.map((s) => ({
          id: s.id,
          name: s.name,
          stage: s.stage,
          role: s.capacity,
        }))}
        current={section.id}
        base="/docente/revision"
      />
    </StaffPageHead>
  );
}

/** The week of the section as a staircase, first thing inside its frame. */
function WeekFigure({ data }: { data: ReviewData }) {
  const section = data.section!;
  return (
    <Figure
      eyebrow={`La semana de ${formatSection(section.name)}`}
      caption={`Un Momento por estudiante: hasta dónde llegó el de cada uno de los ${numberWord(data.enrolled)} de la sección. Solo cuentas.`}
      source={`Momentos de la semana ${data.week.number} · sin los de semanas anteriores`}
      className="max-w-[720px]"
    >
      <Steps
        steps={reviewProgress(data.rows, data.week.id)}
        of={Math.max(1, data.enrolled)}
        unit={{ one: "Momento", other: "Momentos" }}
        label="La semana de la sección, paso a paso"
      />
    </Figure>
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
