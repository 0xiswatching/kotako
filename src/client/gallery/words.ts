import type { MadeThing } from "../../world/pages.ts";

/** When a thing was made, and what Pikku set out to make, in a line. */
export const describeMade = (thing: MadeThing): string =>
  `Day ${thing.day}. Pikku set out to make “${thing.what}”.`;

/** How many things there are, in a line. */
export const countMade = (count: number): string =>
  count === 1 ? "One thing so far." : `${count} things so far.`;
