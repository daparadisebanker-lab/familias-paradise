"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";

import { ChildWordsCapture } from "@/components/student/ChildWordsCapture";
import { Button, Eyebrow, FlagBlock, Record } from "@/components/ui";
import { LIMITS } from "@/lib/domain/schemas";
import { formatDateTime, formatDuration, formatLongDate, formatTime, NBSP } from "@/lib/format";
import { CHECK_LABEL, suggestionKind } from "@/lib/review/checks";
import type { ReviewData, ReviewRow } from "@/lib/review/types";

import {
  acceptSuggestionAction,
  approveOneAction,
  discardAction,
  editAction,
  markHardAction,
  rerecordAction,
  startHardAction,
  type ActionResult,
} from "../actions";

import { FamilyPreview, type PreviewDraft } from "./FamilyPreview";
import { HardWeekForm } from "./HardWeekForm";
import { BlockAction, CountedField } from "./parts";

const APPROVABLE = new Set(["lista", "aprobar_de_nuevo"]);

export function canApprove(row: ReviewRow): boolean {
  if (row.flags.length > 0 || !row.windowId) return false;
  if (APPROVABLE.has(row.state)) return true;
  return row.state === "la_escribe_usted" && Boolean(row.moment && row.question);
}

interface EditDraft {
  moment: string;
  question: string;
  childWords: string | null;
  tutorLine: string | null;
  behind: ReviewRow["behind"];
}

const draftOf = (row: ReviewRow): EditDraft => ({
  moment: row.moment ?? "",
  question: row.question ?? "",
  childWords: row.childWords,
  tutorLine: row.tutorLine,
  behind: row.behind.map((b) => ({ ...b })),
});

/**
 * The selected window: what to fix, the family preview, and the actions on this one
 * window. On a phone it is its own screen (D02) with the approval as the primary action.
 */
export function WindowDetail({
  row,
  data,
  onResult,
  onBack,
  onNext,
  editing,
  setEditing,
}: {
  row: ReviewRow;
  data: ReviewData;
  onResult: (r: ActionResult) => void;
  onBack: () => void;
  onNext: (() => void) | null;
  editing: boolean;
  setEditing: (v: boolean) => void;
}) {
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState<EditDraft>(() => draftOf(row));
  const [confirm, setConfirm] = useState<null | "hard" | "discard">(null);
  const [reason, setReason] = useState("");
  const ids = useId();
  const act = (fn: () => Promise<ActionResult>, after?: (r: ActionResult) => void) =>
    start(async () => {
      const r = await fn();
      onResult(r);
      after?.(r);
    });

  const sendAt = formatDateTime(new Date(data.week.sendAt));
  const approveLabel = data.week.pastSend
    ? "Aprobar · sale en el próximo envío"
    : `Aprobar · sale el ${formatLongDate(data.week.sendAt).split(/\s/)[0]} ${formatTime(data.week.sendAt)}`;
  const approvable = canApprove(row);
  const isHard = row.stageVariant === "dificil";
  const hardEditing =
    isHard &&
    Boolean(row.windowId) &&
    (row.state === "la_escribe_usted" || row.state === "aprobar_de_nuevo");
  const editable =
    !isHard &&
    Boolean(row.windowId) &&
    ["lista", "por_revisar", "aprobada", "aprobar_de_nuevo"].includes(row.state);
  const tooLong =
    [...draft.moment].length > LIMITS.moment ||
    [...draft.question].length > LIMITS.question ||
    [...(draft.childWords ?? "")].length > LIMITS.childWords ||
    [...(draft.tutorLine ?? "")].length > LIMITS.tutorLine ||
    draft.behind.some((b) => [...b.text].length > LIMITS.behindText);
  const previewDraft: PreviewDraft | undefined = editing
    ? {
        moment: draft.moment,
        question: draft.question,
        childWords: draft.childWords,
        tutorLine: draft.tutorLine,
        behind: draft.behind,
      }
    : undefined;

  const approve = () =>
    act(
      () => approveOneAction(row.windowId, row.hash),
      (r) => r.ok && onNext?.(),
    );

  return (
    <section aria-labelledby={`${ids}-title`} className="flex flex-col gap-6 md:pb-8">
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex min-h-[44px] items-center gap-2 self-start text-[15px] font-medium underline underline-offset-4 md:hidden"
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M10 3 5 8l5 5" />
          </svg>
          Volver a la lista
        </button>
        <h2 id={`${ids}-title`} className="m-0 text-20 font-semibold tracking-[-0.01em]">
          {row.shortName}
          {row.carried ? (
            <span className="font-normal text-muted">
              {" "}
              · semana{NBSP}
              {row.weekNumber}
            </span>
          ) : null}
        </h2>
        <StatusNote row={row} sendAt={sendAt} />
      </div>

      {row.flags.map((f) => {
        const kind = suggestionKind(f.check, f.suggestion);
        const help =
          kind === "replace_moment" || kind === "replace_question"
            ? `El Momento habla solo de su hijo o hija. Sugerencia: «${f.suggestion}»`
            : (f.suggestion ?? "Edite el texto para resolverlo.");
        const action =
          kind === "replace_moment" || kind === "replace_question" ? (
            <BlockAction
              disabled={pending}
              onClick={() => act(() => acceptSuggestionAction(row.windowId, f.id, row.hash))}
            >
              Aceptar la sugerencia
            </BlockAction>
          ) : kind === "rerecord" ? (
            row.rerecordRequested ? (
              <Link
                href={`/docente/captura?estudiante=${row.studentId}`}
                className="flex min-h-[44px] items-center justify-center rounded-pill bg-night px-4 text-[15px] font-medium text-on-night transition-colors hover:bg-night-soft"
              >
                Nueva grabación pedida · Grabar ahora
              </Link>
            ) : (
              <BlockAction
                disabled={pending}
                onClick={() => act(() => rerecordAction(row.windowId, f.check))}
              >
                Volver a grabar 30 s
              </BlockAction>
            )
          ) : kind === "hard_week" ? (
            <BlockAction disabled={pending} onClick={() => setConfirm("hard")}>
              Es una semana difícil
            </BlockAction>
          ) : (
            <BlockAction disabled={pending} onClick={() => setEditing(true)}>
              Editar el texto
            </BlockAction>
          );
        return (
          <FlagBlock key={f.id} title={f.message} action={action}>
            <span className="sr-only">{CHECK_LABEL[f.check]}. </span>
            {help}
          </FlagBlock>
        );
      })}

      {row.draftedBy === "student" && !isHard ? (
        <p className="m-0 text-14 text-muted">
          Lo escribió {row.firstName}. Revise su texto; puede añadir una línea de tutor.
        </p>
      ) : null}
      {row.studentChoice ? (
        <p className="m-0 text-[15px]">
          {row.firstName} prefirió no compartir esta semana.{" "}
          {row.studentChoice.tutorMaySendLine
            ? "Aceptó que usted envíe a su familia solo su línea de tutor."
            : "Esta semana no se envía nada a su familia."}
        </p>
      ) : null}

      {row.transcript && !isHard && !editing ? (
        <div className="flex flex-col gap-1">
          <Record>
            Lo que usted dijo{row.captureSeconds ? ` · ${formatDuration(row.captureSeconds)}` : ""}
          </Record>
          <p className="m-0 text-14 text-muted">«{row.transcript}»</p>
        </div>
      ) : null}

      {hardEditing ? (
        <HardWeekForm
          key={`${row.windowId}:${row.hash}`}
          row={row}
          weekLabel={data.week.label}
          tutorTitle={data.tutorTitle}
          onResult={onResult}
        />
      ) : null}

      {editing && editable ? (
        <form
          aria-label={`Editar el Momento de ${row.firstName}`}
          className="flex flex-col gap-4 bg-paper p-6"
          onSubmit={(e) => {
            e.preventDefault();
            act(
              () =>
                editAction({
                  windowId: row.windowId,
                  seenHash: row.hash,
                  moment: draft.moment,
                  question: draft.question,
                  childWords: row.childWords !== null ? draft.childWords : undefined,
                  tutorLine: row.stage === "global_secondary" ? draft.tutorLine || null : undefined,
                  behind: draft.behind.map((b) => ({ position: b.position, text: b.text })),
                }),
              (r) => r.ok && setEditing(false),
            );
          }}
        >
          {row.state === "aprobada" ? (
            <p className="m-0 text-14 text-alert-ink">
              Ya está aprobado. Si lo cambia, vuelve a revisión y tendrá que aprobarlo de nuevo.
            </p>
          ) : null}
          <CountedField
            id={`${ids}-moment`}
            label="El momento"
            value={draft.moment}
            max={LIMITS.moment}
            rows={3}
            required
            onChange={(v) => setDraft({ ...draft, moment: v })}
          />
          {row.childWords !== null ? (
            <CountedField
              id={`${ids}-words`}
              label="En sus palabras"
              value={draft.childWords ?? ""}
              max={LIMITS.childWords}
              rows={2}
              onChange={(v) => setDraft({ ...draft, childWords: v })}
            />
          ) : null}
          {row.stage === "global_secondary" ? (
            <CountedField
              id={`${ids}-tutor`}
              label="Una línea de su tutor"
              value={draft.tutorLine ?? ""}
              max={LIMITS.tutorLine}
              rows={2}
              onChange={(v) => setDraft({ ...draft, tutorLine: v })}
            />
          ) : null}
          {draft.behind.map((b, i) => (
            <CountedField
              key={b.position}
              id={`${ids}-b${b.position}`}
              label={b.label}
              value={b.text}
              max={LIMITS.behindText}
              rows={2}
              onChange={(v) => {
                const behind = draft.behind.slice();
                behind[i] = { ...b, text: v };
                setDraft({ ...draft, behind });
              }}
            />
          ))}
          <CountedField
            id={`${ids}-question`}
            label={
              row.stage === "early_years" ? "Para esta semana en casa" : "Pregunta para la cena"
            }
            value={draft.question}
            max={LIMITS.question}
            rows={2}
            required
            onChange={(v) => setDraft({ ...draft, question: v })}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="secondary" disabled={pending || tooLong}>
              Guardar y revisar de nuevo
            </Button>
            <Button
              variant="text"
              disabled={pending}
              onClick={() => {
                setDraft(draftOf(row));
                setEditing(false);
              }}
            >
              Cancelar
            </Button>
          </div>
          {tooLong ? (
            <p className="m-0 text-14 text-gp-deep">Acorte el texto marcado para poder guardar.</p>
          ) : null}
        </form>
      ) : null}

      {row.windowId &&
      !hardEditing &&
      !["sin_momento", "ausente", "en_borrador"].includes(row.state) ? (
        <div className="flex flex-col gap-3">
          <Eyebrow as="h3">
            {isHard ? "Así lo recibirá la familia" : "Así lo recibe la familia"}
          </Eyebrow>
          <div
            role="region"
            aria-label={`Vista previa del Momento de ${row.firstName}`}
            className="overflow-hidden border-y border-line"
          >
            <FamilyPreview
              row={row}
              weekLabel={data.week.label}
              tutorTitle={data.tutorTitle}
              draft={previewDraft}
            />
          </div>
          {!row.flags.length && !isHard && row.state === "lista" ? (
            <div className="flex items-center gap-2 text-14 text-ey-deep">
              <span
                aria-hidden="true"
                className="block size-3 shrink-0 border border-ey-deep bg-ey"
              />
              Un hecho que se puede ver, un aprendizaje y una pregunta abierta.
            </div>
          ) : null}
        </div>
      ) : null}

      {/* E9-02: the Global Primary child's own sentence and their agreement to share it,
          recorded with the child. Saving re-runs the checks like an edit. */}
      {editable && !editing && row.stageVariant === "global_primary" ? (
        <details className="bg-paper p-6 text-[15px]">
          <summary className="flex min-h-[44px] cursor-pointer items-center font-medium underline underline-offset-4">
            {row.childWords
              ? `En sus palabras · ${row.firstName}`
              : `Añadir lo que dijo ${row.firstName}`}
          </summary>
          <div className="pt-4">
            <ChildWordsCapture
              key={row.windowId}
              windowId={row.windowId}
              firstName={row.firstName}
              initial={{ words: row.childWords, agreed: row.childAgreed }}
            />
          </div>
        </details>
      ) : null}

      {row.state === "sin_momento" ||
      (row.state === "ausente" && !row.windowId) ||
      row.state === "ausente" ? (
        <EmptyWindow row={row} weekId={data.week.id} pending={pending} act={act} />
      ) : null}
      {row.state === "en_borrador" ? (
        <p className="m-0 text-muted">
          El borrador se está preparando con lo que usted grabó. Lo verá aquí en unos minutos.
        </p>
      ) : null}

      {/* Actions on this window. Desktop: secondary (the page's primary is the bulk approval). */}
      {row.windowId &&
      !["descartada", "entregada", "sin_momento", "ausente"].includes(row.state) ? (
        <div className="flex flex-col gap-3">
          <div className="hidden flex-wrap gap-3 md:flex">
            {approvable ? (
              <Button variant="secondary" disabled={pending} onClick={approve}>
                Aprobar este Momento
              </Button>
            ) : null}
            {editable && !editing ? (
              <Button variant="secondary" disabled={pending} onClick={() => setEditing(true)}>
                Editar el texto
              </Button>
            ) : null}
          </div>
          {editable && !editing ? (
            <Button
              variant="secondary"
              className="md:hidden"
              disabled={pending}
              onClick={() => setEditing(true)}
            >
              Editar el texto
            </Button>
          ) : null}
          <details className="text-[15px]">
            <summary className="flex min-h-[44px] cursor-pointer items-center font-medium underline underline-offset-4">
              Otras acciones
            </summary>
            <div className="flex flex-col items-start gap-1 pt-2">
              {!isHard ? (
                <Button
                  variant="text"
                  disabled={pending || row.rerecordRequested}
                  onClick={() => act(() => rerecordAction(row.windowId, null))}
                >
                  {row.rerecordRequested ? "Nueva grabación pedida" : "Volver a grabar 30 s"}
                </Button>
              ) : null}
              {!isHard ? (
                <Button variant="text" disabled={pending} onClick={() => setConfirm("hard")}>
                  Es una semana difícil
                </Button>
              ) : null}
              <Button variant="text" disabled={pending} onClick={() => setConfirm("discard")}>
                Descartar este Momento
              </Button>
            </div>
          </details>
        </div>
      ) : null}

      {confirm === "hard" ? (
        <div
          role="group"
          aria-labelledby={`${ids}-hard`}
          className="flex flex-col gap-3 bg-alert-bg p-4 text-alert-ink"
        >
          <p id={`${ids}-hard`} className="m-0 font-semibold">
            ¿Escribir una semana difícil para {row.firstName}?
          </p>
          <p className="m-0 text-14">
            Se borra el borrador automático, la foto y sus palabras. Usted escribe el Momento
            palabra por palabra.
          </p>
          <div className="flex flex-wrap gap-3">
            <BlockAction
              autoFocus
              disabled={pending}
              onClick={() =>
                act(
                  () => markHardAction(row.windowId),
                  () => setConfirm(null),
                )
              }
            >
              Escribirlo yo
            </BlockAction>
            <Button variant="text" onClick={() => setConfirm(null)}>
              Conservar el borrador
            </Button>
          </div>
        </div>
      ) : null}
      {confirm === "discard" ? (
        <form
          aria-labelledby={`${ids}-discard`}
          className="flex flex-col gap-3 bg-alert-bg p-4 text-alert-ink"
          onSubmit={(e) => {
            e.preventDefault();
            act(
              () => discardAction(row.windowId, reason),
              (r) => r.ok && setConfirm(null),
            );
          }}
        >
          <p id={`${ids}-discard`} className="m-0 font-semibold">
            ¿Descartar el Momento de {row.firstName}?
          </p>
          <p className="m-0 text-14">
            Esta semana su familia no recibirá Momento. El motivo queda en el registro.
          </p>
          <label
            htmlFor={`${ids}-reason`}
            className="font-mono text-11 font-medium tracking-[0.1em] uppercase"
          >
            Motivo
          </label>
          <textarea
            id={`${ids}-reason`}
            autoFocus
            required
            minLength={5}
            maxLength={200}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-block border border-line bg-paper px-4 py-3 text-16 text-night"
          />
          <div className="flex flex-wrap gap-3">
            <BlockAction type="submit" disabled={pending || reason.trim().length < 5}>
              Descartar el Momento
            </BlockAction>
            <Button variant="text" onClick={() => setConfirm(null)}>
              Conservarlo
            </Button>
          </div>
        </form>
      ) : null}

      {/* Phone: the approval is this screen's one primary action, in the thumb zone (D02).
          Sticky at the end of the detail, as ReviewBoard's bar: nothing hides under it. */}
      <div className="sticky bottom-0 z-10 -mx-6 flex flex-col gap-2 bg-ground px-6 pt-3 pb-6 empty:hidden md:hidden">
        {approvable ? (
          <Button disabled={pending} onClick={approve}>
            {approveLabel}
          </Button>
        ) : null}
        {onNext ? (
          <Button variant="secondary" onClick={onNext}>
            Siguiente estudiante
          </Button>
        ) : null}
      </div>
    </section>
  );
}

function StatusNote({ row, sendAt }: { row: ReviewRow; sendAt: string }) {
  if (row.state === "aprobada" && row.approval) {
    return (
      <div className="flex items-start gap-2 text-14 text-ey-deep">
        <span
          aria-hidden="true"
          className="mt-1 block size-3 shrink-0 border border-ey-deep bg-ey"
        />
        <span>
          Aprobado por {row.approval.by} · {formatDateTime(new Date(row.approval.at))}. Sale{" "}
          {row.scheduledFor ? formatDateTime(new Date(row.scheduledFor)) : sendAt}.
        </span>
      </div>
    );
  }
  if (row.state === "aprobar_de_nuevo") {
    return (
      <p className="m-0 bg-alert-bg p-4 text-14 text-alert-ink">
        <strong className="font-semibold">Lo editó después de aprobarlo.</strong> La aprobación
        anterior ya no vale: apruébelo de nuevo para que salga.
      </p>
    );
  }
  if (row.state === "la_escribe_usted") {
    return (
      <p className="m-0 text-14 text-muted">
        Semana difícil. No tiene borrador automático ni foto: lo escribe usted, palabra por palabra.
        {row.referral ? " Psicología está informada, según el protocolo de semana difícil." : ""}
      </p>
    );
  }
  if (row.state === "descartada") {
    return (
      <p className="m-0 text-14 text-muted">
        Descartada. Motivo: {row.discardReason ?? "sin motivo anotado"}.
      </p>
    );
  }
  if (row.carried) {
    return (
      <p className="m-0 text-14 text-muted">
        No se aprobó a tiempo la semana {row.weekNumber}. Si la aprueba hoy, sale en el próximo
        envío.
      </p>
    );
  }
  return null;
}

function EmptyWindow({
  row,
  weekId,
  pending,
  act,
}: {
  row: ReviewRow;
  weekId: string;
  pending: boolean;
  act: (fn: () => Promise<ActionResult>) => void;
}) {
  if (row.state === "ausente") {
    return (
      <div className="flex flex-col gap-2">
        <p className="m-0 font-voice text-24 leading-[1.15] font-semibold">
          Ausente toda la semana.
        </p>
        <p className="m-0 text-muted">
          Su familia no recibe Momento esta semana. Nada sale de forma automática.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 font-voice text-24 leading-[1.15] font-semibold">
        Sin momento esta semana.
      </p>
      <p className="m-0 text-muted">
        Si no hay un momento, no se envía nada: nunca un relleno. Puede grabarlo ahora, o escribir
        una semana difícil si fue una semana dura.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href={`/docente/captura?estudiante=${row.studentId}`}
          className="flex min-h-[48px] items-center justify-center rounded-pill border border-night px-6 text-[15px] font-medium transition-colors hover:bg-paper"
        >
          Grabar un momento
        </Link>
        <Button
          variant="text"
          disabled={pending}
          onClick={() =>
            act(() =>
              row.windowId ? markHardAction(row.windowId) : startHardAction(row.studentId, weekId),
            )
          }
        >
          Escribir una semana difícil
        </Button>
      </div>
    </div>
  );
}
