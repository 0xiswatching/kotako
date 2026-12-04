/**
 * Pikku's five needs. Each is a number from 0 (desperate) to 1 (content), and
 * each runs down over time until Pikku does something about it.
 */

export const NEED_IDS = [
  "belly",
  "rest",
  "company",
  "curiosity",
  "comfort",
] as const;

export type NeedId = (typeof NEED_IDS)[number];

export type Needs = Record<NeedId, number>;

export const NEED_LABELS: Readonly<Record<NeedId, string>> = {
  belly: "Belly",
  comfort: "Comfort",
  company: "Company",
  curiosity: "Curiosity",
  rest: "Rest",
};

const MS_PER_SECOND = 1000;

/**
 * How much of each need is lost per second while Pikku is awake and not doing
 * anything about it. Pikku gets hungry and lonely quickly; tiredness builds
 * slowly over the whole day.
 */
export const BASE_DRAIN: Readonly<Needs> = {
  belly: 1 / 700,
  comfort: 1 / 2400,
  company: 1 / 900,
  curiosity: 1 / 800,
  rest: 1 / 4000,
};

export const clampUnit = (value: number): number =>
  Math.min(1, Math.max(0, value));

/** Needs after changing at the given rates per second for a length of time. */
export const driftNeeds = (
  needs: Needs,
  ratesPerSecond: Needs,
  ms: number
): Needs => {
  const seconds = ms / MS_PER_SECOND;
  const next = { ...needs };
  for (const id of NEED_IDS) {
    next[id] = clampUnit(needs[id] + ratesPerSecond[id] * seconds);
  }
  return next;
};
