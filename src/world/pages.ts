import type { WorldEventKind } from "./world.ts";

/**
 * What the pages beside the map are sent: the diary, what Pikku remembers,
 * and who Pikku is. Each is asked for when its page is opened.
 */

/** One line of a day: a thought of Pikku's, or something that happened. */
export interface DiaryEntry {
  at: number;
  kind: "thought" | WorldEventKind;
  text: string;
  /** Where Pikku was when Pikku thought it. Null for something that happened. */
  place: string | null;
  /** How Pikku felt then, from -1 to 1. Null for something that happened. */
  mood: number | null;
  /** The page it is about, for something Pikku read on the web. */
  link: string | null;
}

export interface DiaryPage {
  /** The day of Pikku's life these lines are from. */
  day: number;
  /** The day it is now. */
  today: number;
  /** Oldest first. */
  entries: DiaryEntry[];
}

/** A line Pikku has added to who Pikku is, or to what Pikku knows. */
export interface NoteView {
  text: string;
  /** The day Pikku added it. */
  madeOn: number;
}

export interface BrainPage {
  /** The persona Pikku began with, which never changes. */
  persona: string;
  /** How Pikku has changed since. */
  traits: NoteView[];
  /** What Pikku has worked out. */
  skills: NoteView[];
}

export interface MemoryView {
  id: string;
  /** A recent memory, which fades in days, or a lasting one. */
  tier: "short" | "long";
  text: string;
  /** How firmly it is held today, from 0 to 1. */
  strength: number;
  madeOn: number;
  /** On how many days it has come to mind. */
  recalls: number;
}

export interface MemoriesPage {
  today: number;
  /** How many memories of each kind there is room for. */
  slots: { short: number; long: number };
  /** Firmest first. */
  memories: MemoryView[];
}
