"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";

import { cn, Eyebrow, Record } from "@/components/ui";
import { METER_FLOOR } from "@/lib/audio/level-meter";
import { captureErrorCopy } from "@/lib/capture/errors";
import {
  createUploader,
  enqueue,
  listQueue,
  queueAvailable,
  removeFromQueue,
  retryNow,
  type QueuedCapture,
} from "@/lib/capture/queue";
import { DICTATION_LIMITS, LOW_STORAGE_BYTES } from "@/lib/capture/rules";
import type { CaptureSection, CaptureStudent } from "@/lib/capture/screen";
import { formatDuration, formatSection, formatTime, numberWord } from "@/lib/format";

import { markStudentAbsent } from "./actions";
import { CheckIcon, MicIcon, PauseIcon, PlayIcon } from "./icons";
import { shrinkPhoto } from "./image";
import { PhotoSlot, type PickedImage } from "./PhotoSlot";
import { QueueList } from "./QueueList";
import { recordingSupported, useRecorder, type RecorderError } from "./useRecorder";

type LocalSave = "en_cola" | "enviado";

/** The meter: 24 bars of 90 ms, about two seconds of voice (same as the family reply). */
const METER_BARS = 24;

export interface CaptureScreenProps {
  staffId: string;
  closesLabel: string;
  section: CaptureSection;
  sections: CaptureSection[];
  students: CaptureStudent[];
  counts: { withMoment: number; expected: number; absent: number; enrolled: number };
  /** The server's "now" (demo clock included): device timestamps are shifted to it. */
  serverNow: string;
  demo: boolean;
  /** `?estudiante=` from the review's "Volver a grabar": that student starts selected. */
  initialStudentId?: string | null;
}

const RECORDER_ERROR: Record<RecorderError, { title: string; help: string }> = {
  permission_denied: {
    title: "El micrófono está bloqueado.",
    help: "Toque el candado junto a la dirección, permita el micrófono para esta página y vuelva a intentarlo.",
  },
  no_microphone: {
    title: "No encontramos un micrófono.",
    help: "Revise que el teléfono tenga el micrófono libre (sin otra llamada o grabación) y vuelva a intentarlo.",
  },
  unsupported: {
    title: "Este navegador no puede grabar audio.",
    help: "Abra esta página en el navegador del teléfono, actualizado. Lo que ya grabó sigue guardado.",
  },
  failed: {
    title: "La grabación se interrumpió.",
    help: "No se guardó nada. Vuelva a grabar; treinta segundos bastan.",
  },
};

/** Device time shifted to the server's clock. */
function shiftedNow(offsetMs: number): Date {
  return new Date(Date.now() + offsetMs);
}

function subscribeOnline(cb: () => void): () => void {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

const noSubscribe = () => () => undefined;

function errorName(e: unknown): string {
  return e && typeof e === "object" && "name" in e ? String((e as { name: unknown }).name) : "";
}

export function CaptureScreen(props: CaptureScreenProps) {
  const { staffId, section, students, demo } = props;
  const router = useRouter();
  const early = section.stage === "early_years";

  // Device clock → server clock (demo time travel, or a phone whose clock is off).
  const offset = useRef(0);
  useEffect(() => {
    offset.current = new Date(props.serverNow).getTime() - Date.now();
  }, [props.serverNow]);

  // ── Who ────────────────────────────────────────────────────────────────────────────
  const [saved, setSaved] = useState<Map<string, LocalSave>>(new Map());
  // A student asked for again may already have a moment: show everyone so the chip is visible.
  const [showAll, setShowAll] = useState(
    () =>
      Boolean(props.initialStudentId) &&
      students.some((s) => s.id === props.initialStudentId && s.state !== "falta"),
  );
  const ordered = useMemo(
    () =>
      [...students].sort(
        (a, b) =>
          Number(b.weeksWithout ?? 0) - Number(a.weeksWithout ?? 0) ||
          a.shortName.localeCompare(b.shortName, "es"),
      ),
    [students],
  );
  const missing = ordered.filter((s) => s.state === "falta" && !saved.has(s.id));
  const [selectedId, setSelectedId] = useState<string | null>(
    () =>
      props.initialStudentId ??
      ordered.find((s) => s.state === "falta")?.id ??
      ordered.find((s) => s.state !== "ausente")?.id ??
      null,
  );
  const selected = students.find((s) => s.id === selectedId) ?? null;
  const chips = showAll
    ? ordered.filter((s) => s.state !== "ausente")
    : ordered.filter((s) => s.state === "falta" || saved.has(s.id));
  const absent = ordered.filter((s) => s.state === "ausente");
  const withMoment = students.filter(
    (s) => s.state === "con_momento" || (s.state === "falta" && saved.has(s.id)),
  ).length;
  const expected = props.counts.expected;
  const nudge =
    selected?.weeksWithout && selected.state !== "ausente"
      ? selected
      : (missing.find((s) => s.weeksWithout) ?? null);

  // ── What ───────────────────────────────────────────────────────────────────────────
  const rec = useRecorder();
  const child = useRecorder();
  const [phase, setPhase] = useState<"capture" | "saved">("capture");
  const [savedNote, setSavedNote] = useState<"online" | "queued">("online");
  const [photo, setPhoto] = useState<PickedImage | null>(null);
  const [photoOk, setPhotoOk] = useState(false);
  const [drawing, setDrawing] = useState<PickedImage | null>(null);
  const [drawingOk, setDrawingOk] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [dictationOpen, setDictationOpen] = useState(false);
  const [dictationText, setDictationText] = useState("");
  const [dictation, setDictation] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [lowStorage, setLowStorage] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  const [absenceAsk, setAbsenceAsk] = useState(false);
  const [absenceMessage, setAbsenceMessage] = useState<string | null>(null);
  const [absencePending, startAbsence] = useTransition();

  const [queue, setQueue] = useState<QueuedCapture[]>([]);
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const uploader = useRef<ReturnType<typeof createUploader> | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearPicked = useCallback(() => {
    setPhoto((p) => {
      if (p) URL.revokeObjectURL(p.url);
      return null;
    });
    setDrawing((d) => {
      if (d) URL.revokeObjectURL(d.url);
      return null;
    });
    setPhotoOk(false);
    setDrawingOk(false);
    setImageError(null);
  }, []);

  const resetCapture = useCallback(() => {
    rec.reset();
    child.reset();
    clearPicked();
    setDictation(null);
    setDictationOpen(false);
    setDictationText("");
    setPhase("capture");
    setPlaying(false);
    setAbsenceAsk(false);
    setAbsenceMessage(null);
    setStorageError(false);
  }, [rec, child, clearPicked]);

  // ── Queue and connection ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (!queueAvailable()) return;
    const u = createUploader(staffId, {
      onChange: setQueue,
      onSaved: (item, outcome) => {
        setSaved((m) => new Map(m).set(item.studentId, "enviado"));
        if (outcome.photoDropped) {
          setAnnounce(`${item.studentName}: se guardó sin foto.`);
        }
        if (refreshTimer.current) clearTimeout(refreshTimer.current);
        refreshTimer.current = setTimeout(() => router.refresh(), 600);
      },
    });
    uploader.current = u;
    void listQueue().then(setQueue);
    void u.kick();
    void navigator.storage
      ?.estimate?.()
      .then(({ quota, usage }) => {
        if (quota !== undefined && usage !== undefined && quota - usage < LOW_STORAGE_BYTES) {
          setLowStorage(true);
        }
      })
      .catch(() => undefined);
    return () => {
      u.stop();
      uploader.current = null;
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [staffId, router]);

  const mine = queue.filter((q) => q.staffId === staffId);
  const others = queue.length - mine.length;

  // ── Announcements (aria-live) ──────────────────────────────────────────────────────
  const recKind = rec.state.kind;
  const liveMessage =
    recKind === "recording"
      ? "Grabando. Toque el botón para terminar."
      : recKind === "done"
        ? "Grabación lista. Escúchela o guárdela."
        : recKind === "error"
          ? "La grabación no se pudo hacer."
          : announce;

  // ── Actions ────────────────────────────────────────────────────────────────────────
  async function pickImage(file: File, kind: "photo" | "drawing") {
    setImageError(null);
    setImageBusy(true);
    try {
      const blob = await shrinkPhoto(file);
      const url = URL.createObjectURL(blob);
      if (kind === "photo") {
        setPhoto((p) => {
          if (p) URL.revokeObjectURL(p.url);
          return { blob, url };
        });
        setPhotoOk(false);
      } else {
        setDrawing((d) => {
          if (d) URL.revokeObjectURL(d.url);
          return { blob, url };
        });
        setDrawingOk(false);
      }
    } catch {
      setImageError("No pudimos leer la foto. Tómela de nuevo.");
    } finally {
      setImageBusy(false);
    }
  }

  function choose(id: string) {
    if (rec.state.kind === "recording" || child.state.kind === "recording") return;
    setSelectedId(id);
    resetCapture();
  }

  async function save() {
    if (!selected) return;
    const done = rec.state.kind === "done" ? rec.state : null;
    if (!done && dictation === null) return;
    const childDone = child.state.kind === "done" ? child.state : null;
    const item: QueuedCapture = {
      clientId: crypto.randomUUID(),
      staffId,
      studentId: selected.id,
      studentName: selected.shortName,
      recordedAt: shiftedNow(offset.current).toISOString(),
      audio: done?.blob ?? null,
      audioMime: done?.mime ?? "audio/wav",
      audioSeconds: done ? Math.round(done.seconds * 100) / 100 : 0,
      photo: selected.imagen && photo && photoOk ? photo.blob : null,
      photoConfirmed: photoOk,
      childAudio: early && selected.voz && childDone ? childDone.blob : null,
      childAudioMime: early && childDone ? childDone.mime : null,
      childAudioSeconds: early && childDone ? Math.round(childDone.seconds * 100) / 100 : null,
      drawing: early && drawing && drawingOk ? drawing.blob : null,
      drawingConfirmed: drawingOk,
      dictation: done ? null : dictation,
      state: "pendiente",
      attempts: 0,
      lastCode: null,
      nextAttemptAt: 0,
      createdAt: shiftedNow(0).getTime(),
    };
    try {
      await enqueue(item);
    } catch (e) {
      if (errorName(e) === "QuotaExceededError") setStorageError(true);
      else setStorageError(true);
      return;
    }
    const droppedPhoto = photo !== null && !photoOk;
    setSaved((m) => new Map(m).set(selected.id, "en_cola"));
    setSavedNote(navigator.onLine ? "online" : "queued");
    rec.reset();
    child.reset();
    clearPicked();
    setDictation(null);
    setPhase("saved");
    setAnnounce(
      `${selected.shortName}: guardado${droppedPhoto ? " sin foto" : ""}.${
        navigator.onLine ? "" : " Se enviará cuando vuelva la señal."
      }`,
    );
    void uploader.current?.kick();
  }

  function markAbsent() {
    if (!selected) return;
    startAbsence(async () => {
      const r = await markStudentAbsent(selected.id);
      if (r.ok) {
        setAbsenceAsk(false);
        setAnnounce(`${selected.shortName}: ausente toda la semana.`);
        const next = missing.find((s) => s.id !== selected.id);
        setSelectedId(next?.id ?? null);
        router.refresh();
      } else {
        setAbsenceMessage(r.message);
      }
    });
  }

  function togglePlay() {
    const el = player.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  }

  // ── View ───────────────────────────────────────────────────────────────────────────
  const nextMissing = missing.find((s) => s.id !== selectedId) ?? null;
  const recording = rec.state.kind === "recording" || rec.state.kind === "starting";
  const reviewing = phase === "capture" && (rec.state.kind === "done" || dictation !== null);
  const supported = useSyncExternalStore(noSubscribe, recordingSupported, () => true);
  const recError: RecorderError | null =
    rec.state.kind === "error" ? rec.state.error : supported ? null : "unsupported";
  const photoReason = !selected
    ? null
    : !selected.imagen
      ? "Sin permiso de imagen · solo voz"
      : null;
  const elapsed = rec.state.kind === "recording" ? rec.state.elapsed : 0;

  // When a phase change removes the focused control (save, the 30-second stop, an error),
  // keyboard and screen-reader users would land on <body>. Move focus to the new row's
  // main control instead (WCAG 2.4.3). Focus that is still on the page is left alone.
  const rowStage =
    phase === "saved"
      ? "saved"
      : recError
        ? "error"
        : reviewing
          ? "review"
          : recording
            ? "recording"
            : "idle";
  const recordRow = useRef<HTMLDivElement>(null);
  const lastStage = useRef(`${rowStage}:${selectedId}`);
  useEffect(() => {
    // Only on a change: on page load focus starts at the top of the page, as everywhere else.
    const key = `${rowStage}:${selectedId}`;
    if (lastStage.current === key) return;
    lastStage.current = key;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const row = recordRow.current;
    if (!row) return;
    (row.querySelector<HTMLElement>("[data-autofocus]") ?? row).focus();
  }, [rowStage, selectedId]);

  return (
    <div className="flex flex-1 flex-col text-on-night">
      <p aria-live="polite" role="status" className="sr-only">
        {liveMessage}
      </p>

      {/* The section and date sit on the room's threshold (page.tsx); other sections, if any, here. */}
      {props.sections.length > 1 ? (
        <div className="flex flex-wrap items-center gap-x-4 px-6 pt-4">
          <nav aria-label="Secciones" className="flex gap-4">
            {props.sections.map((s) => (
              <Link
                key={s.id}
                href={`/docente/captura?seccion=${s.id}`}
                aria-current={s.id === section.id ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] items-center font-mono text-12 tracking-[0.06em] uppercase underline-offset-4",
                  s.id === section.id ? "text-on-night underline" : "text-on-night-muted",
                )}
              >
                {formatSection(s.name)}
              </Link>
            ))}
          </nav>
        </div>
      ) : null}

      {selected ? (
        <section aria-labelledby="capture-name" className="flex flex-col gap-2 px-6 pt-6">
          <Eyebrow tone="on-night">
            {early ? "Un momento y sus palabras" : "Un momento, ahora"}
          </Eyebrow>
          <h1
            id="capture-name"
            className="m-0 font-voice text-48 leading-none font-semibold tracking-[-0.02em]"
          >
            {selected.shortName}
          </h1>
          <p className="m-0 text-16 text-on-night-muted">
            {early
              ? "Diga lo que vio. Después, si quiere, grabe sus palabras y fotografíe su dibujo."
              : "Diga lo que vio, en treinta segundos. El borrador se arma solo."}
          </p>
        </section>
      ) : (
        <section className="flex flex-col gap-2 px-6 pt-4">
          <Eyebrow tone="on-night">Esta semana</Eyebrow>
          <h1 className="m-0 font-voice text-48 leading-none font-semibold tracking-[-0.02em]">
            Todos tienen su momento.
          </h1>
          <p className="m-0 text-16 text-on-night-muted">
            Si vio algo más, elija a un estudiante en «Ver toda la sección».
          </p>
        </section>
      )}

      {selected && phase === "capture" ? (
        <div className="px-6 pt-6">
          <PhotoSlot
            label="Foto opcional"
            confirmLabel="Solo aparece este estudiante o su trabajo"
            picked={photo}
            confirmed={photoOk}
            disabledReason={photoReason}
            busy={imageBusy || recording}
            onPick={(f) => void pickImage(f, "photo")}
            onConfirm={setPhotoOk}
            onRemove={() => {
              if (photo) URL.revokeObjectURL(photo.url);
              setPhoto(null);
              setPhotoOk(false);
            }}
            inputTestId="foto"
          />
          {photo && !photoOk ? (
            <p className="m-0 pt-1 text-14 text-gs-tint">
              Sin esta confirmación, el momento se guarda sin foto.
            </p>
          ) : null}
        </div>
      ) : null}

      {imageError ? <Notice title={imageError} /> : null}
      {storageError ? (
        <Notice
          title="No hay espacio para guardar la grabación en este teléfono."
          help="Libere espacio (fotos o videos que ya no necesite) y vuelva a tocar «Guardar el momento»."
        />
      ) : lowStorage && phase === "capture" ? (
        <Notice
          title="Queda poco espacio en este teléfono."
          help="Puede grabar; si no se guarda, libere espacio y vuelva a intentarlo."
        />
      ) : null}

      {/* The record row: idle → recording → review → saved. */}
      {selected ? (
        <div ref={recordRow} tabIndex={-1} className="px-6 pt-6 outline-none">
          {phase === "saved" ? (
            <SavedRow
              queued={savedNote === "queued"}
              next={nextMissing}
              onNext={() => nextMissing && choose(nextMissing.id)}
            />
          ) : recError ? (
            <RecorderErrorRow
              error={recError}
              onRetry={supported ? () => rec.reset() : undefined}
            />
          ) : reviewing ? (
            <div className="flex flex-col gap-6">
              {rec.state.kind === "done" ? (
                <div className="flex min-h-[88px] flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? "Pausar" : "Escuchar la grabación"}
                    aria-pressed={playing}
                    className="flex size-[88px] flex-none items-center justify-center rounded-full border-2 border-on-night text-on-night transition-colors hover:bg-night-soft"
                  >
                    {playing ? <PauseIcon /> : <PlayIcon />}
                  </button>
                  <div className="flex flex-col gap-1">
                    <div className="text-20 font-semibold">Escúchelo si quiere</div>
                    <Record tone="on-night">{formatDuration(rec.state.seconds)} grabados</Record>
                  </div>
                  <audio
                    ref={player}
                    src={rec.state.url}
                    preload="metadata"
                    onEnded={() => setPlaying(false)}
                    className="hidden"
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-2 bg-night-soft p-4">
                  <Record tone="on-night">Dictado escrito · solo demo</Record>
                  <p className="m-0 text-16">{dictation}</p>
                </div>
              )}

              {early ? (
                <EarlyYearsExtras
                  student={selected}
                  child={child}
                  drawing={drawing}
                  drawingOk={drawingOk}
                  busy={imageBusy}
                  onPickDrawing={(f) => void pickImage(f, "drawing")}
                  onConfirmDrawing={setDrawingOk}
                  onRemoveDrawing={() => {
                    if (drawing) URL.revokeObjectURL(drawing.url);
                    setDrawing(null);
                    setDrawingOk(false);
                  }}
                />
              ) : null}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  data-autofocus
                  onClick={() => void save()}
                  disabled={child.state.kind === "recording" || imageBusy}
                  className="flex min-h-[56px] w-full items-center justify-center rounded-pill bg-on-night px-8 text-16 leading-none font-semibold text-night transition-colors hover:bg-on-night-muted disabled:opacity-60"
                >
                  Guardar el momento
                </button>
                <button
                  type="button"
                  onClick={() => {
                    rec.reset();
                    setDictation(null);
                    setPlaying(false);
                  }}
                  className="flex min-h-[48px] items-center justify-center text-[15px] font-medium text-on-night underline underline-offset-4"
                >
                  Grabar de nuevo
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex min-h-[88px] flex-wrap items-center gap-4">
                {recording ? (
                  <button
                    type="button"
                    data-autofocus
                    onClick={rec.stop}
                    aria-label="Terminar la grabación"
                    className="flex size-[88px] flex-none items-center justify-center rounded-full border-2 border-stage bg-transparent"
                  >
                    <span className="block size-6 bg-stage" />
                  </button>
                ) : (
                  <button
                    type="button"
                    data-autofocus
                    onClick={() => void rec.start()}
                    aria-label="Grabar un momento"
                    className="flex size-[88px] flex-none items-center justify-center rounded-full bg-stage text-night transition-transform active:scale-95"
                  >
                    <MicIcon />
                  </button>
                )}
                {recording ? (
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    {/* At 320 px the row is narrower than the meter: the oldest bars give way. */}
                    <div
                      aria-hidden="true"
                      className="flex h-8 max-w-full items-center justify-end gap-1 self-start overflow-hidden"
                    >
                      {Array.from({ length: METER_BARS }, (_, i) => (
                        <span
                          key={i}
                          ref={(el) => {
                            rec.bars.current[i] = el;
                          }}
                          className="block h-8 w-1 origin-center bg-stage"
                          style={{ transform: `scaleY(${METER_FLOOR})` }}
                        />
                      ))}
                    </div>
                    <Record tone="on-night" className="text-12">
                      {formatDuration(elapsed)} de 0:30 · toque para terminar
                    </Record>
                  </div>
                ) : (
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="text-20 font-semibold">Toque y hable</div>
                    <div className="text-14 text-on-night-muted">
                      Qué hizo, cuándo y con qué. Sin adjetivos.
                    </div>
                  </div>
                )}
              </div>
              {!recording ? (
                <SecondaryLinks
                  demo={demo}
                  dictationOpen={dictationOpen}
                  onDictation={() => setDictationOpen((v) => !v)}
                  canMarkAbsent={selected.state === "falta" && !saved.has(selected.id)}
                  onAbsent={() => setAbsenceAsk(true)}
                />
              ) : null}
            </div>
          )}

          {demo && dictationOpen && phase === "capture" && !reviewing && !recording ? (
            <DictationBox
              value={dictationText}
              onChange={setDictationText}
              onUse={() => {
                setDictation(dictationText.trim());
                setDictationOpen(false);
              }}
            />
          ) : null}

          {recError === "unsupported" && demo && !dictationOpen && !reviewing ? (
            <button
              type="button"
              onClick={() => setDictationOpen(true)}
              className="mt-2 min-h-[44px] text-14 font-medium text-on-night underline underline-offset-4"
            >
              Dictar por escrito · solo demo
            </button>
          ) : null}

          {absenceAsk ? (
            <div
              role="group"
              aria-labelledby="absence-q"
              className="mt-4 flex flex-col gap-3 bg-night-soft p-4"
            >
              <p id="absence-q" className="m-0 font-semibold">
                ¿{selected.firstName} faltó toda la semana?
              </p>
              <p className="m-0 text-14 text-on-night-muted">
                Su familia no recibirá Momento esta semana. Solo la oficina puede deshacerlo.
              </p>
              {absenceMessage ? <p className="m-0 text-14 text-gs-tint">{absenceMessage}</p> : null}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={markAbsent}
                  disabled={absencePending}
                  className="flex min-h-[48px] items-center justify-center rounded-pill border border-on-night px-6 text-[15px] font-medium transition-colors hover:bg-night disabled:opacity-60"
                >
                  Marcar ausente
                </button>
                <button
                  type="button"
                  onClick={() => setAbsenceAsk(false)}
                  className="min-h-[48px] px-2 text-[15px] font-medium underline underline-offset-4"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Les falta esta semana (E2-03) and the equity nudge (E2-04). */}
      <section aria-labelledby="missing-label" className="flex flex-col gap-3 px-6 pt-8">
        <Eyebrow as="h2" tone="on-night">
          <span id="missing-label">
            {showAll
              ? `Toda la sección · ${students.length}`
              : missing.length === 0
                ? "Todos tienen su momento"
                : `Les falta esta semana · ${missing.length} de ${expected}`}
          </span>
        </Eyebrow>
        {chips.length > 0 ? (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {chips.map((s) => {
              const isSel = s.id === selectedId;
              const done = saved.has(s.id) || s.state === "con_momento";
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-pressed={isSel}
                    onClick={() => choose(s.id)}
                    disabled={recording}
                    className={cn(
                      "inline-flex min-h-[44px] items-center rounded-pill border px-4 text-14 font-medium transition-colors disabled:opacity-60",
                      isSel
                        ? "border-on-night bg-on-night text-night"
                        : done
                          ? "border-ey bg-transparent text-ey-tint hover:bg-night-soft"
                          : "border-on-night bg-transparent text-on-night hover:bg-night-soft",
                    )}
                  >
                    {s.shortName}
                    {saved.get(s.id) === "en_cola"
                      ? " · por enviar"
                      : saved.has(s.id)
                        ? " · guardado"
                        : s.state === "con_momento"
                          ? " · tiene momento"
                          : ""}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {nudge ? (
          <p className="m-0 flex items-baseline gap-2 text-14 text-gs-tint">
            <span aria-hidden="true" className="block size-2 flex-none bg-gs" />
            {nudge.firstName} no tiene un Momento desde hace {numberWord(nudge.weeksWithout!)}{" "}
            semanas.
          </p>
        ) : null}
        {absent.length > 0 ? (
          <Record tone="on-night">
            Ausentes esta semana: {absent.map((s) => s.shortName).join(", ")}
          </Record>
        ) : null}
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="flex min-h-[44px] w-fit items-center text-14 font-medium text-on-night underline underline-offset-4"
        >
          {showAll ? "Ver solo a quienes les falta" : "Ver toda la sección"}
        </button>
      </section>

      <QueueList
        items={mine}
        others={others}
        online={online}
        onRetry={async (id) => {
          await retryNow(id);
          void uploader.current?.kick();
        }}
        onDiscard={async (id) => {
          await removeFromQueue(id);
          setQueue(await listQueue());
        }}
        timeOf={(iso) => formatTime(iso)}
        copyFor={captureErrorCopy}
      />

      <footer className="mt-auto flex flex-col gap-3 px-6 pt-12 pb-8">
        <div
          role="progressbar"
          aria-label="Estudiantes con momento esta semana"
          aria-valuemin={0}
          aria-valuemax={expected}
          aria-valuenow={withMoment}
          className="h-1 bg-night-soft"
        >
          <div
            className="h-1 bg-on-night transition-[width]"
            style={{ width: `${expected ? Math.round((withMoment / expected) * 100) : 0}%` }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-3">
          <Record tone="on-night">
            {withMoment} de {expected} con momento
          </Record>
          <Record tone="on-night">{props.closesLabel}</Record>
        </div>
      </footer>
    </div>
  );
}

function Notice({ title, help }: { title: string; help?: string }) {
  return (
    <div
      role="alert"
      className="mx-6 mt-4 flex flex-col gap-1 rounded-block bg-alert-bg p-4 text-alert-ink"
    >
      <div className="font-semibold">{title}</div>
      {help ? <div className="text-14">{help}</div> : null}
    </div>
  );
}

function RecorderErrorRow({ error, onRetry }: { error: RecorderError; onRetry?: () => void }) {
  const copy = RECORDER_ERROR[error];
  return (
    <div role="alert" className="flex flex-col gap-3 bg-night-soft p-4">
      <Record tone="on-night">No se pudo grabar</Record>
      <p className="m-0 font-voice text-24 leading-[1.15] font-semibold">{copy.title}</p>
      <p className="m-0 text-14 text-on-night-muted">{copy.help}</p>
      {onRetry ? (
        <button
          type="button"
          data-autofocus
          onClick={onRetry}
          className="flex min-h-[48px] w-fit items-center justify-center rounded-pill border border-on-night px-6 text-[15px] font-medium transition-colors hover:bg-night"
        >
          Intentar de nuevo
        </button>
      ) : null}
    </div>
  );
}

function SavedRow({
  queued,
  next,
  onNext,
}: {
  queued: boolean;
  next: CaptureStudent | null;
  onNext(): void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-[88px] flex-wrap items-center gap-4">
        <div className="flex size-[88px] flex-none items-center justify-center rounded-full bg-ey text-night">
          <CheckIcon />
        </div>
        <div className="flex flex-col gap-1">
          <div className="text-20 font-semibold">Guardado</div>
          <div className="text-14 text-on-night-muted">
            {queued
              ? "Quedó en este teléfono. Se enviará solo cuando vuelva la señal."
              : "Usted lo revisa el viernes antes de enviarlo."}
          </div>
        </div>
      </div>
      {next ? (
        <button
          type="button"
          data-autofocus
          onClick={onNext}
          className="flex min-h-[48px] items-center justify-center rounded-pill border border-on-night px-6 text-[15px] font-medium transition-colors hover:bg-night-soft"
        >
          Siguiente: {next.shortName}
        </button>
      ) : null}
    </div>
  );
}

function SecondaryLinks({
  demo,
  dictationOpen,
  onDictation,
  canMarkAbsent,
  onAbsent,
}: {
  demo: boolean;
  dictationOpen: boolean;
  onDictation(): void;
  canMarkAbsent: boolean;
  onAbsent(): void;
}) {
  if (!demo && !canMarkAbsent) return null;
  return (
    <div className="flex flex-wrap gap-x-6">
      {canMarkAbsent ? (
        <button
          type="button"
          onClick={onAbsent}
          className="min-h-[44px] text-14 font-medium text-on-night-muted underline underline-offset-4"
        >
          Faltó toda la semana
        </button>
      ) : null}
      {demo ? (
        <button
          type="button"
          onClick={onDictation}
          aria-expanded={dictationOpen}
          className="min-h-[44px] text-14 font-medium text-on-night-muted underline underline-offset-4"
        >
          Dictar por escrito · solo demo
        </button>
      ) : null}
    </div>
  );
}

function DictationBox({
  value,
  onChange,
  onUse,
}: {
  value: string;
  onChange(v: string): void;
  onUse(): void;
}) {
  const length = value.trim().length;
  const ok = length >= DICTATION_LIMITS.min && length <= DICTATION_LIMITS.max;
  return (
    <div className="mt-4 flex flex-col gap-2 bg-night-soft p-4">
      <label
        htmlFor="dictado"
        className="font-mono text-11 tracking-[0.1em] text-on-night-muted uppercase"
      >
        Lo que vio, escrito · solo demo
      </label>
      <textarea
        id="dictado"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        maxLength={DICTATION_LIMITS.max}
        className="w-full rounded-block border border-on-night-muted bg-night p-3 text-16 text-on-night"
      />
      <p className="m-0 text-14 text-on-night-muted">
        Pasa por el mismo camino que una grabación: se transcribe y se arma el borrador.
      </p>
      <button
        type="button"
        onClick={onUse}
        disabled={!ok}
        className="flex min-h-[48px] w-fit items-center justify-center rounded-pill border border-on-night px-6 text-[15px] font-medium transition-colors hover:bg-night disabled:opacity-60"
      >
        Usar este dictado
      </button>
    </div>
  );
}

function EarlyYearsExtras({
  student,
  child,
  drawing,
  drawingOk,
  busy,
  onPickDrawing,
  onConfirmDrawing,
  onRemoveDrawing,
}: {
  student: CaptureStudent;
  child: ReturnType<typeof useRecorder>;
  drawing: PickedImage | null;
  drawingOk: boolean;
  busy: boolean;
  onPickDrawing(f: File): void;
  onConfirmDrawing(v: boolean): void;
  onRemoveDrawing(): void;
}) {
  const s = child.state;
  return (
    <div className="flex flex-col gap-6 border-t border-night-soft pt-6">
      <div className="flex flex-col gap-3">
        <Eyebrow as="h2" tone="on-night">
          En sus palabras · opcional
        </Eyebrow>
        {!student.voz ? (
          <p className="m-0 text-14 text-on-night-muted">
            Su familia no autorizó grabar su voz. El momento se guarda sin sus palabras.
          </p>
        ) : s.kind === "recording" || s.kind === "starting" ? (
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={child.stop}
              aria-label="Terminar sus palabras"
              className="flex size-12 flex-none items-center justify-center rounded-full border-2 border-stage"
            >
              <span className="block size-4 bg-stage" />
            </button>
            <Record tone="on-night" className="text-12">
              {formatDuration(s.kind === "recording" ? s.elapsed : 0)} de 0:30 · toque para terminar
            </Record>
          </div>
        ) : s.kind === "done" ? (
          <div className="flex flex-wrap items-center gap-4">
            <audio
              src={s.url}
              controls
              preload="metadata"
              aria-label={`Sus palabras, ${formatDuration(s.seconds)}`}
              className="h-[44px] max-w-full"
            />
            <button
              type="button"
              onClick={child.reset}
              className="min-h-[44px] text-14 font-medium underline underline-offset-4"
            >
              Grabar sus palabras de nuevo
            </button>
          </div>
        ) : s.kind === "error" ? (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-14 text-gs-tint">{RECORDER_ERROR[s.error].title}</p>
            <button
              type="button"
              onClick={child.reset}
              className="min-h-[44px] w-fit text-14 font-medium underline underline-offset-4"
            >
              Intentar de nuevo
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void child.start()}
            className="flex min-h-[48px] w-fit items-center gap-3 rounded-pill border border-on-night px-4 text-[15px] font-medium transition-colors hover:bg-night-soft"
          >
            <MicIcon size={20} />
            Grabar lo que dice {student.firstName}
          </button>
        )}
      </div>
      <div className="flex flex-col gap-3">
        <Eyebrow as="h2" tone="on-night">
          Su dibujo · opcional
        </Eyebrow>
        <PhotoSlot
          label="Fotografiar su dibujo"
          confirmLabel="Solo se ve su dibujo"
          picked={drawing}
          confirmed={drawingOk}
          disabledReason={null}
          busy={busy}
          onPick={onPickDrawing}
          onConfirm={onConfirmDrawing}
          onRemove={onRemoveDrawing}
          height={144}
          inputTestId="dibujo"
        />
      </div>
    </div>
  );
}
