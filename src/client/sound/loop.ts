/**
 * Makes a recording into something that can go round and round with no
 * join to be heard. A recording that was made to loop still does not, once
 * it has been packed small: the packing leaves a moment of nothing at each
 * end. So a little is taken off both ends, and the last of what is left is
 * folded into the first of it, each fading as the other comes up.
 */

/** How much is taken off each end of a recording, in seconds. */
export const TRIM = 0.05;

/** How long the end of a recording is folded into its start, in seconds. */
export const FOLD = 0.5;

/** The most of a recording that is folded away, however short it is. */
const MOST_FOLDED = 0.25;

/** The most of a recording that is taken off its two ends together. */
const MOST_TRIMMED = 0.1;

const QUARTER_TURN = Math.PI / 2;

/**
 * One ear's worth of a recording, shorter by what was trimmed and folded,
 * whose last sample leads straight on to its first.
 */
export const folded = (samples: Float32Array, rate: number): Float32Array => {
  const trim = Math.min(
    Math.round(TRIM * rate),
    Math.floor((samples.length * MOST_TRIMMED) / 2)
  );

  const kept = samples.subarray(trim, samples.length - trim);

  const fold = Math.min(
    Math.round(FOLD * rate),
    Math.floor(kept.length * MOST_FOLDED)
  );

  const length = kept.length - fold;
  const round = kept.slice(0, length);

  // The two are no more alike than two stretches of the sea are, so they
  // are crossed at even loudness, not at even height.
  for (let index = 0; index < fold; index += 1) {
    const through = ((index + 0.5) / fold) * QUARTER_TURN;

    round[index] =
      (kept[index] ?? 0) * Math.sin(through) +
      (kept[length + index] ?? 0) * Math.cos(through);
  }

  return round;
};
