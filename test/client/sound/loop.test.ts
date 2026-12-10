import { describe, expect, it } from "bun:test";

import { FOLD, TRIM, folded } from "../../../src/client/sound/loop.ts";

const RATE = 8000;

/** A steady note, which shows any jump in it at once. */
const note = (seconds: number, pitch = 50): Float32Array =>
  new Float32Array(Math.round(seconds * RATE)).map((_, index) =>
    Math.sin((index / RATE) * pitch * Math.PI * 2)
  );

/** The biggest step from one sample to the next, all the way round. */
const biggestStep = (round: Float32Array): number => {
  let biggest = 0;

  for (const [index, sample] of round.entries()) {
    const next = round[(index + 1) % round.length] ?? 0;
    biggest = Math.max(biggest, Math.abs(next - sample));
  }

  return biggest;
};

describe("a recording made to go round", () => {
  it("loses a little off each end, and the length of the fold", () => {
    const round = folded(note(4), RATE);

    expect(round).toHaveLength((4 - 2 * TRIM - FOLD) * RATE);
  });

  it("is left as it was recorded, past where the fold ends", () => {
    const recording = note(4);
    const round = folded(recording, RATE);
    const trim = TRIM * RATE;
    const fold = FOLD * RATE;

    expect([...round.subarray(fold, fold + 200)]).toStrictEqual([
      ...recording.subarray(trim + fold, trim + fold + 200),
    ]);
    expect(round.at(-1)).toBe(recording[recording.length - trim - fold - 1]);
  });

  it("has its last sample lead on to its first with no jump", () => {
    // A recording that ends nowhere near where it began.
    const recording = note(3, 50.37);
    // A second of a note that fits it a whole number of times has no join.
    const within = biggestStep(note(1));
    const round = folded(recording, RATE);

    // Played as it was recorded, the join is a jump many times the size of
    // any step within it.
    expect(
      Math.abs((recording.at(-1) ?? 0) - (recording[0] ?? 0))
    ).toBeGreaterThan(within * 5);
    expect(biggestStep(round)).toBeLessThan(within * 1.6);
  });

  it("begins as the end of the recording, and comes round to its start", () => {
    const recording = new Float32Array(4 * RATE).map((_, index) =>
      index < 2 * RATE ? 0.5 : -0.5
    );

    const round = folded(recording, RATE);

    // The first of it is nearly all the last of the recording, which is low.
    expect(round[0]).toBeLessThan(-0.45);
    // By the end of the fold it is all the first of the recording.
    expect(round[FOLD * RATE - 1]).toBeGreaterThan(0.45);
  });

  it("folds only a share of a recording too short to spare the whole fold", () => {
    const recording = note(0.4);
    const round = folded(recording, RATE);

    expect(round.length).toBeGreaterThan(recording.length * 0.6);
    expect(round.length).toBeLessThan(recording.length);
    expect(round.filter((sample) => !Number.isFinite(sample))).toHaveLength(0);
  });

  it("makes nothing of a recording with nothing in it", () => {
    expect(folded(new Float32Array(0), RATE)).toHaveLength(0);
  });
});
