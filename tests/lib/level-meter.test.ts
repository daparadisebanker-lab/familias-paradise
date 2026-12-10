import { describe, expect, it } from "vitest";

import { envelopeStep, levelFromRms, METER_FLOOR, pushLevel, rms } from "@/lib/audio/level-meter";

describe("recording meter", () => {
  it("measures loudness as RMS on a decibel scale", () => {
    expect(rms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5);
    expect(levelFromRms(0)).toBe(METER_FLOOR);
    expect(levelFromRms(0.0001)).toBe(METER_FLOOR); // −80 dB: silence
    expect(levelFromRms(0.5)).toBe(1); // −6 dB: a full bar
    const speech = levelFromRms(0.05); // −26 dB
    expect(speech).toBeGreaterThan(0.5);
    expect(speech).toBeLessThan(1);
  });
  it("rises fast and falls slowly", () => {
    const up = envelopeStep(0.1, 1, 1 / 60);
    expect(up).toBeGreaterThan(0.5);
    const down = envelopeStep(1, METER_FLOOR, 1 / 60);
    expect(down).toBeGreaterThan(0.9);
    expect(envelopeStep(1, METER_FLOOR, 2)).toBeLessThan(0.1);
  });
  it("keeps a rolling history, newest last", () => {
    let h: number[] = [];
    h = pushLevel(h, 0.5, 4);
    expect(h).toEqual([METER_FLOOR, METER_FLOOR, METER_FLOOR, 0.5]);
    for (const v of [0.6, 0.7, 0.8, 0.9]) h = pushLevel(h, v, 4);
    expect(h).toEqual([0.6, 0.7, 0.8, 0.9]);
  });
});
