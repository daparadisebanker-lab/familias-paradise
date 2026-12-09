"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { AUDIO_LIMITS, RECORDER_MIME_CANDIDATES } from "@/lib/capture/rules";

/**
 * One voice recording of up to 30 s with MediaRecorder (spec §5): webm/opus where the
 * device supports it, mp4/aac otherwise. The microphone is released as soon as recording
 * stops. Live levels drive the waveform through `bars` (DOM writes, no re-render per frame).
 */
export type RecorderError = "permission_denied" | "no_microphone" | "unsupported" | "failed";

export type RecorderState =
  | { kind: "idle" }
  | { kind: "starting" }
  | { kind: "recording"; elapsed: number }
  | { kind: "done"; blob: Blob; mime: string; seconds: number; url: string }
  | { kind: "error"; error: RecorderError };

export function recordingSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof MediaRecorder !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function pickMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const m of RECORDER_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

export function useRecorder(maxSeconds: number = AUDIO_LIMITS.maxSeconds) {
  const [state, setState] = useState<RecorderState>({ kind: "idle" });
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const live = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    audio: AudioContext | null;
    raf: number;
    tick: ReturnType<typeof setInterval>;
    stopAt: ReturnType<typeof setTimeout>;
    started: number;
  } | null>(null);
  const urlRef = useRef<string | null>(null);

  const release = useCallback(() => {
    const l = live.current;
    if (!l) return;
    cancelAnimationFrame(l.raf);
    clearInterval(l.tick);
    clearTimeout(l.stopAt);
    l.stream.getTracks().forEach((t) => t.stop());
    void l.audio?.close().catch(() => undefined);
    live.current = null;
  }, []);

  const stop = useCallback(() => {
    const l = live.current;
    if (l && l.recorder.state !== "inactive") l.recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (live.current) return;
    if (!recordingSupported()) {
      setState({ kind: "error", error: "unsupported" });
      return;
    }
    setState({ kind: "starting" });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
    } catch (error) {
      const name = (error as DOMException).name;
      setState({
        kind: "error",
        error:
          name === "NotAllowedError" || name === "SecurityError"
            ? "permission_denied"
            : name === "NotFoundError" || name === "OverconstrainedError"
              ? "no_microphone"
              : "failed",
      });
      return;
    }
    const mime = pickMime();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(
        stream,
        mime ? { mimeType: mime, audioBitsPerSecond: 32_000 } : undefined,
      );
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      setState({ kind: "error", error: "unsupported" });
      return;
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = () => {
      release();
      setState({ kind: "error", error: "failed" });
    };
    recorder.onstop = () => {
      const l = live.current;
      const seconds = l ? Math.min(maxSeconds, (performance.now() - l.started) / 1000) : 0;
      release();
      const type = (recorder.mimeType || mime || "audio/webm").split(";")[0]!;
      const blob = new Blob(chunks, { type });
      if (blob.size === 0 || seconds < AUDIO_LIMITS.minSeconds) {
        setState({ kind: "error", error: "failed" });
        return;
      }
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setState({ kind: "done", blob, mime: type, seconds, url });
    };

    // Live levels for the waveform (the only loop the guide allows, while the mic is live).
    let audio: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    try {
      audio = new AudioContext();
      analyser = audio.createAnalyser();
      analyser.fftSize = 64;
      audio.createMediaStreamSource(stream).connect(analyser);
    } catch {
      audio = null;
      analyser = null;
    }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const data = new Uint8Array(analyser?.frequencyBinCount ?? 0);
    const draw = () => {
      const l = live.current;
      if (!l) return;
      if (analyser && !reduce) {
        analyser.getByteFrequencyData(data);
        bars.current.forEach((el, i) => {
          if (!el) return;
          const v = data[(i * 2 + 1) % data.length] ?? 0;
          el.style.transform = `scaleY(${Math.max(0.15, Math.min(1, v / 200)).toFixed(2)})`;
        });
      }
      l.raf = requestAnimationFrame(draw);
    };

    const started = performance.now();
    recorder.start(250);
    live.current = {
      recorder,
      stream,
      audio,
      raf: requestAnimationFrame(draw),
      tick: setInterval(() => {
        setState({ kind: "recording", elapsed: (performance.now() - started) / 1000 });
      }, 250),
      // Hard stop at 30 s.
      stopAt: setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, maxSeconds * 1000),
      started,
    };
    setState({ kind: "recording", elapsed: 0 });
  }, [maxSeconds, release]);

  const reset = useCallback(() => {
    release();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setState({ kind: "idle" });
  }, [release]);

  useEffect(
    () => () => {
      const l = live.current;
      if (l && l.recorder.state !== "inactive") {
        l.recorder.onstop = null;
        l.recorder.stop();
      }
      release();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [release],
  );

  return { state, start, stop, reset, bars };
}
