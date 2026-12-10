import { dayStartAt } from "./clock.ts";

/**
 * The slow year. What is growing, breeding and drawn in on the reef follows
 * the calendar the reef keeps its clock by, a month at a time. It is a pure
 * function of the time with no chance in it, so every world has the same
 * year, and the server and every viewer agree on it without asking.
 *
 * Nothing here is for anything. The anemones, the sea grass, the young
 * clams and the fry each keep their own months, so that something on the
 * reef has changed in most months of the year.
 */

export const MONTHS = 12;

/**
 * The month on the reef's calendar, with 0 for January. A day on the reef
 * runs from one waking to the next, so the small hours of the first of a
 * month still belong to the month before.
 */
export const monthAt = (at: number): number =>
  new Date(dayStartAt(at)).getUTCMonth();

/**
 * The anemones out at the anemone field: budding off small new ones, wide
 * open, thinning out, or drawn in tight against the cold.
 */
export type Anemones = "budding" | "open" | "thinning" | "closed";

/** The sea grass at the Clam Garden: in flower, in seed, or neither. */
export type Grass = "flower" | "seed" | "over";

/** This year's young clams: not yet settled, small in the sand, or grown. */
export type Spat = "none" | "settling" | "grown";

/** The fry over the bubble vents: thick, a few of them, or none at all. */
export type Fry = "thick" | "few" | "none";

/** How everything that keeps the year is, at one time of it. */
export interface Year {
  anemones: Anemones;
  grass: Grass;
  spat: Spat;
  fry: Fry;
}

/**
 * Each of them month by month, from January. The anemones bud in spring,
 * stand open through the warm months and draw in over the winter. The sea
 * grass flowers in late spring and seeds in summer, the young clams settle
 * in summer and are grown by autumn, and the fry keep away through the
 * cold.
 */
const ANEMONES: readonly Anemones[] = [
  "closed",
  "closed",
  "budding",
  "budding",
  "open",
  "open",
  "open",
  "open",
  "open",
  "thinning",
  "thinning",
  "closed",
];

const GRASS: readonly Grass[] = [
  "over",
  "over",
  "over",
  "flower",
  "flower",
  "seed",
  "seed",
  "seed",
  "over",
  "over",
  "over",
  "over",
];

const SPAT: readonly Spat[] = [
  "none",
  "none",
  "none",
  "none",
  "none",
  "settling",
  "settling",
  "settling",
  "grown",
  "grown",
  "grown",
  "none",
];

const FRY: readonly Fry[] = [
  "none",
  "none",
  "thick",
  "thick",
  "thick",
  "thick",
  "thick",
  "thick",
  "thick",
  "few",
  "few",
  "none",
];

/** How the year is in a month, counted from 0 for January. */
export const yearOf = (month: number): Year => {
  const index = ((Math.floor(month) % MONTHS) + MONTHS) % MONTHS;

  return {
    anemones: ANEMONES[index] ?? "closed",
    fry: FRY[index] ?? "none",
    grass: GRASS[index] ?? "over",
    spat: SPAT[index] ?? "none",
  };
};

/** How the year is at a moment. */
export const yearAt = (at: number): Year => yearOf(monthAt(at));
