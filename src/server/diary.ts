/**
 * One thing Pikku thought, with what Pikku did about it and how Pikku felt
 * then. The diary is these, in order.
 */
// A type alias, not an interface, so it fits the row type SQLite expects.
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Thought = {
  heartbeat: number;
  /** The day of Pikku's life it was thought on. */
  day: number;
  at: number;
  place: string;
  text: string;
  /** What Pikku did, in a few words, if anything. */
  action: string | null;
  /** Whether the world let Pikku do it: 1 or 0, or null if nothing was tried. */
  accepted: number | null;
  mood: number;
  energy: number;
};
