import {
  ChildWords,
  DataRow,
  DataSection,
  Eyebrow,
  Moment,
  NameBlock,
  NightBlock,
  PageFooter,
  PictureSlot,
  Record,
  SignatureRow,
  TopBar,
  WindowHero,
} from "@/components/ui";
import { STAGE_ATTR, STAGE_LABEL } from "@/lib/domain/enums";
import { formatSection, formatShortDate } from "@/lib/format";
import type { ReviewRow } from "@/lib/review/types";

/**
 * "Así la recibe la familia": the window as the family will read it on a 390 px phone,
 * assembled from the same library components as the family screens (V01, V04, V05, V06).
 * `draft` overrides the text while the tutor edits, so the preview follows every keystroke.
 */
export interface PreviewDraft {
  moment?: string;
  question?: string;
  childWords?: string | null;
  tutorLine?: string | null;
  contextLine?: string | null;
  guidance?: string | null;
  behind?: {
    position: number;
    kind: ReviewRow["behind"][number]["kind"];
    label: string;
    text: string;
  }[];
}

function Missing({ children }: { children: string }) {
  return <Record className="text-gp-deep">{children}</Record>;
}

/** No question yet: a mono line where the night block goes, never an empty night block. */
function NoQuestion() {
  return (
    <div className="mt-12 border-t border-line px-6 pt-4">
      <Record>Sin pregunta todavía</Record>
    </div>
  );
}

export function FamilyPreview({
  row,
  weekLabel,
  draft,
}: {
  row: ReviewRow;
  weekLabel: string;
  draft?: PreviewDraft;
}) {
  const moment = draft?.moment ?? row.moment;
  // Whitespace counts as no question: the night block never renders empty.
  const question = (draft?.question ?? row.question)?.trim() || null;
  const behind = draft?.behind ?? row.behind;
  const date = row.observedOn ? formatShortDate(row.observedOn) : "";
  const signedBy = row.authorName ?? "Su tutor o tutora";

  if (row.stageVariant === "dificil") {
    const context = draft?.contextLine !== undefined ? draft.contextLine : row.contextLine;
    const guidance = draft?.guidance !== undefined ? draft.guidance : row.guidance;
    return (
      <article
        aria-label="Vista previa de la ventana"
        className="flex flex-col bg-ground text-night"
      >
        <TopBar right={weekLabel} />
        <section className="flex flex-col gap-4 px-6 pt-12">
          <Eyebrow>
            {row.firstName} · {formatSection(row.sectionName)}
          </Eyebrow>
          <p className="m-0 font-voice text-60 leading-[0.98] font-semibold tracking-[-0.03em]">
            Esta semana le costó.
          </p>
          <p className="m-0 text-muted">
            No toda ventana es una celebración. Esta la escribió{" "}
            {row.authorName ?? "su tutor o tutora"}, palabra por palabra.
          </p>
        </section>
        <section className="flex flex-col gap-4 px-6 pt-12">
          <Eyebrow as="h2">Lo que pasó</Eyebrow>
          {moment ? (
            <p className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
              {moment}
            </p>
          ) : (
            <Missing>Falta lo que pasó</Missing>
          )}
          {context ? <p className="m-0">{context}</p> : null}
          <SignatureRow who={signedBy} when={date} />
        </section>
        <DataSection eyebrow="Lo que hicimos y lo que propongo">
          {behind.length > 0 ? (
            behind.map((b) => (
              <DataRow key={b.position} label={b.label}>
                {b.text}
              </DataRow>
            ))
          ) : (
            <Missing>Falta lo que hicieron y lo que propone</Missing>
          )}
        </DataSection>
        {question ? (
          <NightBlock
            eyebrow="Pregunta para la cena"
            question={question}
            guidance={guidance ?? undefined}
          />
        ) : (
          <NoQuestion />
        )}
        <div className="flex flex-col gap-3 px-6 pt-12">
          <div className="flex min-h-[56px] items-center justify-center rounded-sm bg-night px-8 text-16 font-semibold text-on-night">
            Hablar con su tutora esta semana
          </div>
        </div>
        <PageFooter note="Solo ustedes y su tutora ven esta página." />
      </article>
    );
  }

  const stage = row.stage;
  const ey = stage === "early_years";
  const childWords = draft?.childWords !== undefined ? draft.childWords : row.childWords;
  const tutorLine = draft?.tutorLine !== undefined ? draft.tutorLine : row.tutorLine;
  return (
    <article
      aria-label="Vista previa de la ventana"
      data-stage={STAGE_ATTR[stage]}
      className="flex flex-col bg-ground text-night"
    >
      <TopBar right={weekLabel} />
      {row.photo ? (
        <WindowHero
          windowKey={`revision:${row.windowId}`}
          photo={{ src: row.photo.url, alt: row.photo.alt }}
        />
      ) : null}
      <NameBlock
        as="h4"
        name={row.firstName}
        stageLabel={`${formatSection(row.sectionName)} · ${STAGE_LABEL[stage]}`}
      />
      {moment ? (
        <Moment signedBy={signedBy} date={date}>
          {moment}
        </Moment>
      ) : (
        <div className="px-6 pt-12">
          <Missing>Falta el momento</Missing>
        </div>
      )}
      {childWords ? (
        <ChildWords
          quote={childWords}
          variant={ey ? "early-years" : "paper"}
          audio={
            row.childAudio ? { src: row.childAudio.url, seconds: row.childAudio.seconds } : null
          }
          transcript={row.childAudio ? childWords : undefined}
          caption={`${row.firstName}${row.age ? `, ${row.age}` : ""}${row.childAgreed ? " · eligió compartirlo" : ""}`}
        />
      ) : null}
      {row.drawing ? (
        <div className="px-6 pt-12">
          <PictureSlot
            kind="drawing"
            src={row.drawing.url}
            alt={row.drawing.alt}
            caption="Su dibujo"
          />
        </div>
      ) : null}
      {behind.length > 0 || tutorLine ? (
        <DataSection eyebrow="Lo que hay detrás">
          {tutorLine ? <DataRow label="Una línea de su tutor">{tutorLine}</DataRow> : null}
          {behind.map((b) => (
            <DataRow key={b.position} label={b.label}>
              {b.text}
            </DataRow>
          ))}
        </DataSection>
      ) : null}
      {question ? (
        <NightBlock
          eyebrow={ey ? "Para hacer en casa" : "Pregunta para la cena"}
          question={question}
          quoted={!ey}
          guidance={row.guidance ?? undefined}
        />
      ) : (
        <NoQuestion />
      )}
      <PageFooter note="Solo ustedes y su tutora ven esta página." />
    </article>
  );
}
