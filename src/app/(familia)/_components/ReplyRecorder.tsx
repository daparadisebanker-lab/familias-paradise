"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { AudioPlayButton, Button, ButtonLink, Record } from "@/components/ui";

/**
 * V02 · Reply after dinner (E7-01 voice up to 60 s, E7-02 text). Four steps: idle →
 * recording → review (listen, re-record) → sent. One action per step. The only loop on
 * the screen is the waveform while the microphone is live (DESIGN_GUIDE §4).
 */
const MAX_SECONDS = 60;
const MAX_TEXT = 1000;
const BARS = 8;
const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/ogg;codecs=opus",
  "audio/mp4",
  "audio/aac",
  "audio/webm",
];

type Step =
  | "idle"
  | "recording"
  | "review"
  | "sending"
  | "sent"
  | "denied"
  | "unsupported"
  | "mic_error"
  | "write";

type SendError = "offline" | "failed" | "consent" | "gone" | "too_long";

export interface ReplyCopy {
  /** "Enviar a su tutora" */
  send: string;
  /** "Lo escucha solo su tutora." */
  privacy: string;
  /** "La Prof. Lucía M." */
  tutorName: string;
  /** "Proponerle a Valentina sumarlo a su Mapa Personal" */
  mapaLabel: string;
  /** "Si Valentina está de acuerdo, queda en su Mapa Personal." */
  mapaSent: string;
  /** "Ver el hilo de Valentina" */
  threadLabel: string;
  /** "lo leerá el lunes" / "lo leerá en las próximas 24 horas" (computed on the server). */
  readsWhen: string;
}

const fmt = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported?.(m));
}

export function ReplyRecorder({
  windowId,
  canVoice,
  threadHref,
  copy,
}: {
  windowId: string;
  canVoice: boolean;
  threadHref: string;
  copy: ReplyCopy;
}) {
  const [step, setStep] = useState<Step>(canVoice ? "idle" : "write");
  const [mode, setMode] = useState<"voz" | "texto">(canVoice ? "voz" : "texto");
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0.3));
  const [audio, setAudio] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const [text, setText] = useState("");
  const [mapa, setMapa] = useState(false);
  const [error, setError] = useState<SendError | null>(null);
  const [announce, setAnnounce] = useState("");

  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const raf = useRef<number | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Each step's heading takes focus, so screen readers and keyboards follow the flow.
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    if (step !== "sending") heading.current?.focus();
  }, [step]);

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    if (raf.current) cancelAnimationFrame(raf.current);
    timer.current = null;
    raf.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void audioCtx.current?.close().catch(() => undefined);
    audioCtx.current = null;
  }, []);

  useEffect(() => release, [release]);
  useEffect(() => () => (audio ? URL.revokeObjectURL(audio.url) : undefined), [audio]);

  const stop = useCallback(() => {
    const r = recorder.current;
    if (r && r.state !== "inactive") r.stop();
  }, []);

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStep("unsupported");
      return;
    }
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
    } catch (e) {
      const name = (e as DOMException).name;
      setStep(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "mic_error");
      return;
    }
    stream.current = media;
    const mimeType = pickMime();
    let r: MediaRecorder;
    try {
      r = new MediaRecorder(media, { mimeType, audioBitsPerSecond: 32_000 });
    } catch {
      release();
      setStep("unsupported");
      return;
    }
    recorder.current = r;
    chunks.current = [];
    r.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.current.push(ev.data);
    };
    r.onstop = () => {
      const elapsed = Math.min(MAX_SECONDS, (performance.now() - started.current) / 1000);
      release();
      const blob = new Blob(chunks.current, { type: r.mimeType || mimeType || "audio/webm" });
      if (blob.size === 0 || elapsed < 0.5) {
        setStep("idle");
        setAnnounce("La grabación quedó vacía. Puede intentarlo de nuevo.");
        return;
      }
      setAudio({ blob, url: URL.createObjectURL(blob), seconds: Math.max(1, Math.round(elapsed)) });
      setStep("review");
      setAnnounce(`Grabación lista, ${fmt(elapsed)}. Puede escucharla antes de enviarla.`);
    };
    started.current = performance.now();
    r.start(1000);
    setSeconds(0);
    setStep("recording");
    setAnnounce("Grabando. Toque Detener cuando termine.");
    timer.current = setInterval(() => {
      const s = (performance.now() - started.current) / 1000;
      setSeconds(s);
      if (s >= MAX_SECONDS) stop();
    }, 250);
    // Live level meter (the one loop the guide allows). Static with reduced motion.
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      try {
        const ctx = new AudioContext();
        audioCtx.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        ctx.createMediaStreamSource(media).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          const per = Math.floor(data.length / BARS) || 1;
          setLevels(
            Array.from({ length: BARS }, (_, i) => {
              let sum = 0;
              for (let k = 0; k < per; k += 1) sum += data[i * per + k] ?? 0;
              return Math.max(0.15, Math.min(1, sum / per / 160));
            }),
          );
          raf.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        // No analyser: the bars stay still; recording works the same.
      }
    }
  }

  function reset() {
    if (audio) URL.revokeObjectURL(audio.url);
    setAudio(null);
    setError(null);
    setSeconds(0);
    setStep(mode === "voz" ? "idle" : "write");
  }

  function switchToText() {
    release();
    setMode("texto");
    setError(null);
    setStep("write");
  }

  async function send() {
    if (!navigator.onLine) {
      setError("offline");
      return;
    }
    const form = new FormData();
    form.set("kind", mode);
    form.set("mapa", mapa ? "1" : "0");
    if (mode === "voz" && audio) {
      form.set("seconds", String(audio.seconds));
      const ext = audio.blob.type.includes("mp4")
        ? "m4a"
        : audio.blob.type.includes("ogg")
          ? "ogg"
          : "webm";
      form.set("audio", new File([audio.blob], `respuesta.${ext}`, { type: audio.blob.type }));
    } else {
      form.set("text", text.trim());
    }
    setError(null);
    setStep("sending");
    setAnnounce("Enviando su respuesta.");
    try {
      const res = await fetch(`/ventana/${windowId}/responder/enviar`, {
        method: "POST",
        body: form,
        credentials: "same-origin",
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && body.ok) {
        setStep("sent");
        setAnnounce("Respuesta enviada.");
        return;
      }
      setStep(mode === "voz" ? "review" : "write");
      setError(
        body.error === "consentimiento_voz"
          ? "consent"
          : body.error === "no_encontrada"
            ? "gone"
            : body.error === "audio_largo"
              ? "too_long"
              : "failed",
      );
    } catch {
      setStep(mode === "voz" ? "review" : "write");
      setError(navigator.onLine ? "failed" : "offline");
    }
  }

  const totalSteps = mode === "voz" ? 4 : 3;
  const stepNumber =
    step === "sent"
      ? totalSteps
      : step === "review" || step === "sending"
        ? totalSteps - 1
        : step === "recording"
          ? 2
          : 1;
  const trimmed = text.trim();

  return (
    <div className="flex flex-1 flex-col">
      <div className="sr-only" aria-live="polite" role="status">
        {announce}
      </div>
      <div
        key={step === "sending" ? "review" : step}
        className="flex flex-1 flex-col justify-center p-6 transition-opacity duration-150 ease-out motion-reduce:transition-none starting:opacity-0"
      >
        {step === "idle" ? (
          <div className="flex flex-col items-center gap-6 text-center">
            <h2 ref={heading} tabIndex={-1} className="sr-only">
              Grabar su respuesta
            </h2>
            <button
              type="button"
              onClick={start}
              className="flex size-[128px] items-center justify-center rounded-sm bg-night text-on-night transition-colors hover:bg-night-soft"
              aria-label="Grabar mi respuesta"
            >
              <MicIcon size={40} />
            </button>
            <div className="flex flex-col gap-1">
              <p className="m-0 text-20 font-semibold">Toque y cuéntenos cómo les fue</p>
              <p className="m-0 text-[15px] text-muted">Hasta un minuto. {copy.privacy}</p>
            </div>
            <button
              type="button"
              onClick={switchToText}
              className="min-h-[44px] text-[15px] font-medium underline underline-offset-4 transition-colors hover:text-stage-deep"
            >
              Prefiero escribir
            </button>
          </div>
        ) : null}

        {step === "recording" ? (
          <div className="flex flex-col items-center gap-8">
            <h2 ref={heading} tabIndex={-1} className="sr-only">
              Grabando
            </h2>
            <div className="font-mono text-48 font-medium tracking-[-0.02em]" aria-hidden="true">
              {fmt(seconds)}
            </div>
            <div className="sr-only">Máximo {MAX_SECONDS} segundos.</div>
            <div aria-hidden="true" className="flex h-[72px] items-center gap-[6px]">
              {levels.map((l, i) => (
                <span
                  key={i}
                  className="block h-[72px] w-[6px] origin-center bg-stage"
                  style={{ transform: `scaleY(${l})` }}
                />
              ))}
            </div>
            <Record>
              {fmt(seconds)} de {fmt(MAX_SECONDS)}
            </Record>
            <Button variant="secondary" className="min-h-[56px] px-8 font-semibold" onClick={stop}>
              Detener
            </Button>
          </div>
        ) : null}

        {(step === "review" || step === "sending") && mode === "voz" && audio ? (
          <div className="flex flex-col gap-4">
            <section className="flex flex-col gap-3 bg-paper p-6">
              <h2 ref={heading} tabIndex={-1} className="m-0">
                <Record>Lo que usted grabó · {fmt(audio.seconds)}</Record>
              </h2>
              <AudioPlayButton src={audio.url} seconds={audio.seconds} label="Escucharla" />
            </section>
            <MapaCheck label={copy.mapaLabel} checked={mapa} onChange={setMapa} />
            <SendErrorLine error={error} />
            <Button onClick={send} disabled={step === "sending"} aria-busy={step === "sending"}>
              {step === "sending" ? "Enviando…" : copy.send}
            </Button>
            <Button
              variant="text"
              onClick={reset}
              disabled={step === "sending"}
              className="min-h-[44px]"
            >
              Grabar de nuevo
            </Button>
          </div>
        ) : null}

        {step === "write" ? (
          <div className="flex flex-col gap-4">
            <h2 ref={heading} tabIndex={-1} className="sr-only">
              Escribir su respuesta
            </h2>
            {!canVoice ? (
              <p className="m-0 text-muted">
                Puede escribirnos su respuesta. Para responder con su voz hace falta su autorización
                de voz, que se registra en su cuenta.
              </p>
            ) : null}
            <label htmlFor="respuesta" className="text-14 font-medium">
              Su respuesta
            </label>
            <textarea
              id="respuesta"
              value={text}
              maxLength={MAX_TEXT}
              rows={6}
              onChange={(e) => setText(e.target.value)}
              aria-describedby="respuesta-ayuda"
              className="w-full rounded-sm border border-muted bg-paper p-4 text-16 leading-[1.5] text-night"
            />
            <Record className="text-right">
              <span id="respuesta-ayuda">
                {[...text].length} de {MAX_TEXT} caracteres · {copy.privacy}
              </span>
            </Record>
            <SendErrorLine error={error} />
            <Button
              onClick={() => {
                setError(null);
                setStep("review");
              }}
              disabled={trimmed.length === 0}
            >
              Revisar antes de enviar
            </Button>
            {canVoice ? (
              <Button
                variant="text"
                className="min-h-[44px]"
                onClick={() => {
                  setMode("voz");
                  setStep("idle");
                }}
              >
                Prefiero grabar mi voz
              </Button>
            ) : null}
          </div>
        ) : null}

        {(step === "review" || step === "sending") && mode === "texto" ? (
          <div className="flex flex-col gap-4">
            <section className="flex flex-col gap-3 bg-paper p-6">
              <h2 ref={heading} tabIndex={-1} className="m-0">
                <Record>Lo que usted escribió</Record>
              </h2>
              <p className="m-0 font-voice text-24 leading-[1.2] font-medium break-words whitespace-pre-line italic">
                «{trimmed}»
              </p>
            </section>
            <MapaCheck label={copy.mapaLabel} checked={mapa} onChange={setMapa} />
            <SendErrorLine error={error} />
            <Button onClick={send} disabled={step === "sending"} aria-busy={step === "sending"}>
              {step === "sending" ? "Enviando…" : copy.send}
            </Button>
            <Button
              variant="text"
              className="min-h-[44px]"
              disabled={step === "sending"}
              onClick={() => setStep("write")}
            >
              Cambiar el texto
            </Button>
          </div>
        ) : null}

        {step === "sent" ? (
          <div className="flex flex-col gap-4">
            <h2
              ref={heading}
              tabIndex={-1}
              className="m-0 font-voice text-76 leading-[0.95] font-semibold tracking-[-0.03em]"
            >
              Recibido.
            </h2>
            <p className="m-0 text-20 leading-[1.4]">
              {copy.tutorName} {mode === "voz" ? "lo escuchará" : "lo leerá"} {copy.readsWhen}.
              {mapa ? ` ${copy.mapaSent}` : ""}
            </p>
            <ButtonLink href={threadHref}>{copy.threadLabel}</ButtonLink>
            <ButtonLink href="/" variant="text">
              Volver al inicio
            </ButtonLink>
          </div>
        ) : null}

        {step === "denied" ? (
          <Problem
            heading={heading}
            title="No tenemos permiso para usar el micrófono."
            action={<Button onClick={switchToText}>Escribir mi respuesta</Button>}
            secondary={
              <Button variant="text" className="min-h-[44px]" onClick={() => void start()}>
                Intentar de nuevo
              </Button>
            }
          >
            Puede darlo en la configuración del navegador, junto a la dirección de esta página. O
            escriba su respuesta: le llega igual.
          </Problem>
        ) : null}
        {step === "unsupported" ? (
          <Problem
            heading={heading}
            title="Este navegador no puede grabar audio."
            action={<Button onClick={switchToText}>Escribir mi respuesta</Button>}
          >
            Escriba su respuesta: le llega igual. Si prefiere su voz, abra el enlace en Chrome o
            Safari actualizados.
          </Problem>
        ) : null}
        {step === "mic_error" ? (
          <Problem
            heading={heading}
            title="No pudimos encender el micrófono."
            action={<Button onClick={() => void start()}>Intentar de nuevo</Button>}
            secondary={
              <Button variant="text" className="min-h-[44px]" onClick={switchToText}>
                Escribir mi respuesta
              </Button>
            }
          >
            Puede que otra aplicación lo esté usando. Ciérrela e intente de nuevo.
          </Problem>
        ) : null}
      </div>
      <div className="px-6 pb-8">
        <Record>
          Paso {stepNumber} de {totalSteps}
        </Record>
      </div>
    </div>
  );
}

function MapaCheck({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-[44px] items-center gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-[20px] shrink-0 accent-night"
      />
      <span>{label}</span>
    </label>
  );
}

const ERROR_COPY: Record<SendError, string> = {
  offline:
    "No hay conexión en este momento. Su respuesta sigue aquí: envíela cuando vuelva la señal.",
  failed: "No pudimos enviar su respuesta. Sigue aquí: intente de nuevo en unos minutos.",
  consent:
    "Para responder con su voz hace falta su autorización de voz. Puede escribir su respuesta.",
  gone: "Esta ventana ya no está disponible para responder.",
  too_long: "La grabación es demasiado larga. Grabe de nuevo, hasta un minuto.",
};

function SendErrorLine({ error }: { error: SendError | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="m-0 bg-alert-bg p-4 text-alert-ink">
      {ERROR_COPY[error]}
    </p>
  );
}

function Problem({
  heading,
  title,
  children,
  action,
  secondary,
}: {
  heading: React.RefObject<HTMLHeadingElement | null>;
  title: string;
  children: ReactNode;
  action: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <h2
        ref={heading}
        tabIndex={-1}
        className="m-0 font-voice text-30 leading-[1.15] font-semibold tracking-[-0.01em]"
      >
        {title}
      </h2>
      <p className="m-0 text-muted">{children}</p>
      {action}
      {secondary}
    </div>
  );
}

function MicIcon({ size }: { size: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="7" y="2" width="6" height="10" rx="3" />
      <path d="M4 9a6 6 0 0 0 12 0M10 15v3" />
    </svg>
  );
}
