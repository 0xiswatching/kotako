/**
 * What everything laid over the island is made of: white, with a little of
 * the island showing through. It is not frosted. Blurring what is behind it
 * has to be done again for every frame the island draws, which cost frames
 * and could not be seen through this much white.
 */
export const SURFACE = "bg-white/85 shadow-sm ring-1 ring-stone-950/5";

/** An icon on it. */
export const ICON = "size-5 shrink-0 stroke-stone-600";

/** Shown round a button that has been reached by the keyboard. */
export const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600";
