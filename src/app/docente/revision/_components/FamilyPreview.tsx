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
import { HostIsland, StageScope } from "@/components/stage";
import { STAGE_LABEL } from "@/lib/domain/enums";
import {
  talkToTutor,
  tutorRoleLine,
  whoCanSee,
  writesThisWeek,
  writtenByTutor,
  type Addressing,
  type TutorTitle,
} from "@/lib/family/addressing";
import { formatSection, formatShortDate } from "@/lib/format";
import type { ReviewRow } from "@/lib/review/types";

/**
 * "Así la recibe la familia": the window as the family will read it on a 390 px phone,
 * assembled from the same library components as the family screens (V01, V04, V05, V06), with
 * the same labels and the same wording about the tutor (src/lib/family/addressing.ts).
 * `draft` overrides the text while the tutor edits, so the preview follows every keystroke.
 *
 * The preview is the family's own world (`StageScope variant="familia"`): the stage's ground
 * frames the page (jade tint, paper, night), the top bar is a neutral island, and the Momento
 * sits on the world's light sheet, so every library component keeps its AA ink. The scope
 * ends at the article: nothing of the family's world reaches the review around it. A hard
 * week stays neutral, as the family receives it.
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

/** No question yet: a record line where the night block goes, never an empty night block. */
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
  tutorTitle = null,
  draft,
}: {
  row: ReviewRow;
  weekLabel: string;
  /** How the family addresses the section's tutor ("su tutora", "su tutor"). */
  tutorTitle?: TutorTitle;
  draft?: PreviewDraft;
}) {
  // The family page knows the child's pronoun; the preview names the child instead.
  const a: Addressing = { firstName: row.firstName, pronoun: null, tutorTitle };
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
        aria-label="Vista previa del Momento"
        className="flex flex-col overflow-hidden rounded-block bg-ground text-night"
      >
        <TopBar right={weekLabel} />
        <section className="flex flex-col gap-4 px-6 pt-12">
          <Eyebrow>
            {row.firstName} · {formatSection(row.sectionName)}
          </Eyebrow>
          <p className="m-0 font-voice text-60 leading-[0.98] font-semibold tracking-[-0.03em]">
            Esta semana le costó.
          </p>
          <p className="m-0 text-muted">{writtenByTutor(tutorTitle)}</p>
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
          <div className="flex min-h-[56px] items-center justify-center rounded-pill bg-night px-8 text-16 font-semibold text-on-night">
            {talkToTutor(tutorTitle)}
          </div>
        </div>
        <PageFooter note={whoCanSee(a, { studentSeesIt: false, hardWeek: true })} />
      </article>
    );
  }

  const stage = row.stage;
  const ey = stage === "early_years";
  const gs = stage === "global_secondary";
  const studentWrote = gs && row.draftedBy === "student";
  const childWords = draft?.childWords !== undefined ? draft.childWords : row.childWords;
  const tutorLine = draft?.tutorLine !== undefined ? draft.tutorLine : row.tutorLine;
  const stageLabel = `${formatSection(row.sectionName)} · ${STAGE_LABEL[stage]}`;
  return (
    <StageScope
      as="article"
      stage={stage}
      variant="familia"
      aria-label="Vista previa del Momento"
      data-family-preview={stage}
      className="flex flex-col px-2 pb-2"
    >
      <HostIsland className="-mx-2">
        <TopBar right={weekLabel} />
      </HostIsland>
      <div data-sheet="" className="flex flex-col">
        {gs ? (
          // V05: the stage field carries the name, as on the family page.
          <header className="flex flex-col gap-4 bg-stage bg-(image:--material-tint) px-6 pt-12 pb-8 text-night">
            <Eyebrow tone="inherit">
              {studentWrote ? writesThisWeek(a) : "Momento de la semana"}
            </Eyebrow>
            <div className="flex flex-col gap-3">
              <h4 className="m-0 font-voice text-76 leading-[0.95] font-semibold tracking-[-0.03em] break-words">
                {row.firstName}
              </h4>
              <div className="type-record text-12">
                {stageLabel}
                {row.age ? ` · ${row.age}` : ""}
              </div>
            </div>
          </header>
        ) : (
          <>
            {row.photo ? (
              <WindowHero
                windowKey={`revision:${row.windowId}`}
                photo={{ src: row.photo.url, alt: row.photo.alt }}
              />
            ) : null}
            <NameBlock as="h4" name={row.firstName} stageLabel={stageLabel} />
          </>
        )}
        {gs && row.photo ? (
          <figure className="relative mx-6 mt-8 mb-0 aspect-[3/2] overflow-hidden bg-stage-tint">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, signed, already resized */}
            <img
              src={row.photo.url}
              alt={row.photo.alt}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </figure>
        ) : null}
        {!moment ? (
          <div className="px-6 pt-12">
            <Missing>Falta el momento</Missing>
          </div>
        ) : studentWrote ? (
          <section className="flex flex-col gap-4 px-6 pt-12">
            <Eyebrow as="h5">En sus palabras</Eyebrow>
            <blockquote className="m-0">
              <p className="hang-quote-roman m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]">
                «{moment}»
              </p>
            </blockquote>
            <Record>
              {row.firstName} eligió este momento y lo escribió{date ? ` · ${date}` : ""}
            </Record>
          </section>
        ) : (
          <Moment signedBy={signedBy} date={date}>
            {moment}
          </Moment>
        )}
        {gs && tutorLine ? (
          <section className="mx-6 mt-12 flex flex-col gap-3 rounded-panel surface-paper p-6">
            <Eyebrow as="h5">Una línea de {tutorRoleLine(tutorTitle)}</Eyebrow>
            <p className="m-0 font-voice text-24 leading-[1.2] font-semibold">{tutorLine}</p>
            <SignatureRow who={signedBy} when={date} />
          </section>
        ) : null}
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
        {behind.length > 0 || (tutorLine && !gs) ? (
          <DataSection eyebrow="Lo que hay detrás">
            {tutorLine && !gs ? (
              <DataRow label={`Una línea de ${tutorRoleLine(tutorTitle)}`}>{tutorLine}</DataRow>
            ) : null}
            {behind.map((b) => (
              <DataRow key={b.position} label={b.label}>
                {b.text}
              </DataRow>
            ))}
          </DataSection>
        ) : null}
        {question ? (
          <NightBlock
            eyebrow={
              ey
                ? "Para esta semana en casa"
                : gs
                  ? "Una pregunta, no un interrogatorio"
                  : "Pregunta para la cena"
            }
            question={question}
            quoted={!ey}
            guidance={row.guidance ?? undefined}
          />
        ) : (
          <NoQuestion />
        )}
        <PageFooter note={whoCanSee(a, { studentSeesIt: gs, hardWeek: false })} />
      </div>
    </StageScope>
  );
}
