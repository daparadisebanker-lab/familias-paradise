"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { startLevelMeter } from "@/lib/audio/level-meter";
import { AUDIO_LIMITS, RECORDER_MIME_CANDIDATES } from "@/lib/capture/rules";

/**
 * One voice recording of up to 30 s with MediaRecorder (spec §5): webm/opus where the
 * device supports it, mp4/aac otherwise. The microphone is released as soon as recording
 * stops. The shared honest meter (@/lib/audio/level-meter, as in the family reply) drives the
 * bars through `bars` (DOM writes, no re-render per frame).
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
    stopMeter: () => void;
    tick: ReturnType<typeof setInterval>;
    stopAt: ReturnType<typeof setTimeout>;
    started: number;
  } | null>(null);
  const urlRef = useRef<string | null>(null);

  const release = useCallback(() => {
    const l = live.current;
    if (!l) return;
    l.stopMeter();
    clearInterval(l.tick);
    clearTimeout(l.stopAt);
    l.stream.getTracks().forEach((t) => t.stop());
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

    const started = performance.now();
    recorder.start(250);
    live.current = {
      recorder,
      stream,
      // Live loudness (the one loop the guide allows); still with reduced motion.
      stopMeter: startLevelMeter({ stream, bars: () => bars.current }),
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
