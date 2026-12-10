/**
 * The recording meter (DESIGN_GUIDE §4: the one loop allowed, while the microphone is live).
 * Honest loudness, not a spectrum: every animation frame reads the time-domain signal and
 * takes its RMS; an envelope follows it with a fast attack and a slow release; every 90 ms
 * the envelope becomes one bar, newest on the right, so the row is the last few seconds of
 * the voice. Bars are written straight to the DOM (transform: scaleY), never through React
 * state, so a live meter costs no re-render.
 *
 * With reduced motion nothing scrolls: every bar shows the latest level, refreshed once a
 * second, so the person still sees that the microphone hears them.
 *
 * Shared by the family reply (ReplyRecorder) and the teacher capture screen. Client only.
 */

/** One bar per this many milliseconds. */
export const METER_STEP_MS = 90;
/** Quietest bar height (a fraction of the full bar), so silence still reads as a row. */
export const METER_FLOOR = 0.08;

const ATTACK = 0.6; // share of the gap closed per frame when the voice gets louder
const RELEASE_PER_SECOND = 0.12; // the envelope keeps this share after one second of silence
const DB_FLOOR = -56; // at or below: the floor
const DB_CEIL = -12; // at or above: a full bar

/** RMS of a time-domain block, in [0, 1]. */
export function rms(block: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < block.length; i += 1) sum += block[i]! * block[i]!;
  return Math.sqrt(sum / (block.length || 1));
}

/** Loudness in [METER_FLOOR, 1] from an RMS value, on a decibel scale. */
export function levelFromRms(value: number): number {
  if (value <= 0) return METER_FLOOR;
  const db = 20 * Math.log10(value);
  const t = (db - DB_FLOOR) / (DB_CEIL - DB_FLOOR);
  return Math.min(1, Math.max(METER_FLOOR, METER_FLOOR + t * (1 - METER_FLOOR)));
}

/** One envelope step: fast up, slow down (`dt` in seconds). */
export function envelopeStep(previous: number, input: number, dt: number): number {
  if (input >= previous) return previous + (input - previous) * ATTACK;
  return Math.max(input, previous * Math.pow(RELEASE_PER_SECOND, dt));
}

/** Push a level onto the rolling history (oldest first, newest last), keeping `size`. */
export function pushLevel(history: number[], level: number, size: number): number[] {
  const next = history.length >= size ? history.slice(history.length - size + 1) : history.slice();
  next.push(level);
  while (next.length < size) next.unshift(METER_FLOOR);
  return next;
}

export interface LevelMeterOptions {
  stream: MediaStream;
  /** The bar elements, left to right (read on every write, so a ref array works). */
  bars: () => readonly (HTMLElement | null)[];
  /** Defaults to the user's prefers-reduced-motion setting. */
  reduceMotion?: boolean;
}

/** Start the meter on a live stream. Returns stop(): cancels the loop and closes audio. */
export function startLevelMeter({ stream, bars, reduceMotion }: LevelMeterOptions): () => void {
  const reduce =
    reduceMotion ?? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let context: AudioContext;
  let analyser: AnalyserNode;
  try {
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
  } catch {
    // No Web Audio: the bars rest at the floor; recording works the same.
    return () => undefined;
  }
  const block = new Float32Array(analyser.fftSize);
  let envelope = METER_FLOOR;
  let history: number[] = [];
  let lastFrame = performance.now();
  let lastStep = lastFrame;
  let raf = 0;

  const write = (levels: readonly number[]) => {
    const els = bars();
    els.forEach((el, i) => {
      if (el) el.style.transform = `scaleY(${(levels[i] ?? METER_FLOOR).toFixed(3)})`;
    });
  };

  const frame = (now: number) => {
    analyser.getFloatTimeDomainData(block);
    envelope = envelopeStep(envelope, levelFromRms(rms(block)), (now - lastFrame) / 1000);
    lastFrame = now;
    const count = bars().length;
    if (reduce) {
      if (now - lastStep >= 1000) {
        lastStep = now;
        write(Array(count).fill(envelope));
      }
    } else if (now - lastStep >= METER_STEP_MS) {
      lastStep = now;
      history = pushLevel(history, envelope, count);
      write(history);
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    void context.close().catch(() => undefined);
  };
}
