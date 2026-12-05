/** Small sums the scene uses everywhere. */

export const TAU = Math.PI * 2;

export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

/** Eases from 0 to 1 as `value` goes from 0 to 1, slow at both ends. */
export const smoothstep = (value: number): number => {
  const t = clamp(value, 0, 1);

  return t * t * (3 - 2 * t);
};

/** A number part of the way from one to another: 0 is `from`, 1 is `to`. */
export const mix = (from: number, to: number, amount: number): number =>
  from + (to - from) * amount;

/** The shortest turn from one angle to another, between -π and π. */
export const turnBetween = (from: number, to: number): number => {
  const turn = (to - from) % TAU;

  if (turn > Math.PI) {
    return turn - TAU;
  }

  return turn < -Math.PI ? turn + TAU : turn;
};

/**
 * How much of the way to close in one frame, so that a value chasing another
 * gets there just as quickly whatever the frame rate. `rate` is how much of
 * the gap closes each second, more or less.
 */
export const approach = (rate: number, seconds: number): number =>
  1 - Math.exp(-rate * seconds);
