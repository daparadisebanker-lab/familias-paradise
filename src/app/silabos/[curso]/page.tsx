import { notFound } from "next/navigation";

import { PrintButton } from "@/components/espacios/PrintButton";
import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { CourseCover, StateSquare } from "@/components/silabos/CourseCover";
import { DecideForm, StartButtons, VoiceForm } from "@/components/silabos/forms";
import { UnitList } from "@/components/silabos/UnitList";
import { ButtonLink, EmptyState, FlagBlock, Record, TextLink, cn } from "@/components/ui";
import { PillSwitch } from "@/components/vivo";
import {
  BIMESTER_CALENDAR,
  BIMESTERS,
  bimesterName,
  isBimester,
  type Bimester,
} from "@/lib/academics/bimesters";
import { AREA_ROLES, requireStaff } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";
import { requestClock } from "@/lib/request-clock";
import { courseId, courseSlug, STATE_LABEL } from "@/lib/syllabus/model";
import { loadCourse, stateOf, type BimesterVersion } from "@/lib/syllabus/store";

export const metadata = { title: "Sílabo" };

/** Who did the last step and when, in one line. */
function trail(v: BimesterVersion): string {
  if (v.state === "publicado")
    return `Lo escribió ${v.writtenBy} · Lo publicó ${v.publishedBy}, ${formatDateTime(v.publishedAt!)}`;
  if (v.state === "en_revision")
    return `Lo envió ${v.writtenBy}, ${formatDateTime(v.submittedAt!)}`;
  return `Borrador de ${v.writtenBy} · Guardado ${formatDateTime(v.updatedAt)}`;
}

/** SW-08 · one course's syllabus: its cover, its four bimesters and what this person does next. */
export default async function CoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ curso: string }>;
  searchParams: Promise<{ [k: string]: string | string[] | undefined }>;
}) {
  const actor = await requireStaff(AREA_ROLES.silabos);
  const id = courseId((await params).curso);
  const detail = id ? await loadCourse(actor, id, (await requestClock()).now()) : null;
  if (!detail) notFound();
  const { course, now } = detail;
  const query = await searchParams;
  const asked = Number(query.b);
  const b: Bimester = isBimester(asked) ? asked : now.bimester;
  const slug = courseSlug(course.id);
  const base = `/silabos/${slug}`;
  const making = detail.making[b];
  const published = detail.published[b];
  const shown = making && !(published && query.ver === "publicado") ? making : published;
  const worked = detail.worked2026[b];
  const { writes, reviews } = course;

  return (
    <main className={cn("flex flex-col gap-8 pt-8 pb-16", STAFF_GUTTER)} data-live-kinds="silabo">
      <TextLink
        href="/silabos"
        className="inline-flex min-h-[44px] items-center self-start"
        data-print="hide"
      >
        Todos los sílabos
      </TextLink>
      <CourseCover course={course} />
      <PillSwitch
        label="Bimestre"
        items={BIMESTERS.map((n) => ({
          href: `${base}?b=${n}`,
          current: n === b,
          mark: <StateSquare state={stateOf(course.bimesters[n - 1]!)} />,
          label: (
            <>
              {bimesterName(n)}
              <span className="sr-only">, {STATE_LABEL[stateOf(course.bimesters[n - 1]!)]}</span>
            </>
          ),
        }))}
      />
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr]">
        <article
          aria-labelledby="bimestre"
          className="flex min-w-0 flex-col gap-8 rounded-panel surface-paper p-4 tablet:p-8 lg:row-span-2 print:p-0"
          data-syllabus={shown?.state ?? "vacio"}
        >
          <header className="flex flex-col gap-2">
            <h2
              id="bimestre"
              className="m-0 flex flex-wrap items-baseline gap-x-3 font-voice text-38 leading-[1.05] font-semibold"
            >
              {bimesterName(b)}
              <span className="font-ui text-14 font-medium">
                {STATE_LABEL[shown?.state ?? "vacio"]}
              </span>
            </h2>
            {shown ? <Record>{trail(shown)}</Record> : null}
            {shown?.example ? <Record>Ejemplo: sílabo ficticio</Record> : null}
            {BIMESTER_CALENDAR.confirmed ? null : <Record>{BIMESTER_CALENDAR.staffLabel}</Record>}
          </header>
          {shown ? (
            shown.units.length ? (
              <UnitList units={shown.units} />
            ) : (
              <p className="m-0 text-muted">Este borrador todavía no tiene unidades.</p>
            )
          ) : (
            <EmptyState title="Este bimestre está por escribir.">
              {writes
                ? "Escríbalo aquí o pegue el texto que ya tiene: el sistema lo ordena."
                : "Lo verá aquí cuando coordinación lo publique."}
            </EmptyState>
          )}
        </article>
        <aside
          aria-label="Qué sigue"
          className="flex flex-col gap-6 empty:hidden max-lg:order-first"
          data-print="hide"
        >
          {making?.returnNote && making.state === "borrador" ? (
            <FlagBlock title={`${making.returnedBy ?? "Coordinación"} lo devolvió con una nota`}>
              {making.returnNote}
            </FlagBlock>
          ) : null}
          {making?.state === "en_revision" ? (
            <>
              <p className="m-0">
                {reviews
                  ? "Léalo como lo leerá el colegio. Al publicarlo, las familias ven la versión corta."
                  : "Está en revisión. Mientras tanto no cambia."}
              </p>
              <DecideForm
                key={making.id}
                id={making.id}
                bimester={b}
                reviews={reviews && !writes}
                writes={writes}
              />
            </>
          ) : writes ? (
            making ? (
              <>
                <ButtonLink href={`${base}/editar?b=${b}`}>Seguir escribiendo</ButtonLink>
                <ButtonLink href={`${base}/pegar?b=${b}`} variant="secondary">
                  Pegar un texto
                </ButtonLink>
              </>
            ) : (
              <>
                {published ? null : (
                  <ButtonLink href={`${base}/pegar?b=${b}`}>Pegar el texto que tengo</ButtonLink>
                )}
                <StartButtons
                  course={slug}
                  bimester={b}
                  options={
                    published
                      ? [{ from: "publicado", label: "Preparar una corrección" }]
                      : [
                          { from: "blanco", label: "Escribir desde cero" },
                          ...(worked.length
                            ? [{ from: "2026" as const, label: "Partir de lo trabajado en 2026" }]
                            : []),
                        ]
                  }
                />
              </>
            )
          ) : null}
          {making && published ? (
            <TextLink
              href={shown === making ? `${base}?b=${b}&ver=publicado` : `${base}?b=${b}`}
              className="inline-flex min-h-[44px] items-center self-start"
            >
              {shown === making ? "Ver la versión publicada" : "Volver a la versión en curso"}
            </TextLink>
          ) : null}
        </aside>
        <div className="flex flex-col gap-6 empty:hidden" data-print="hide">
          {shown?.units.length ? <PrintButton label="Imprimir este bimestre" /> : null}
          {writes ? <VoiceForm course={slug} voice={course.voice} /> : null}
        </div>
      </div>
    </main>
  );
}
