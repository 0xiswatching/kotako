/**
 * What the admin page is shown and may ask for. Only whoever holds the
 * admin secret ever sees any of it.
 */

/** The longest thing that can be made to happen on the island, in characters. */
export const HAPPENING_MAX_LENGTH = 200;

/** How many days of spending the admin page is shown. */
export const SPEND_DAYS_SHOWN = 14;

/** How many turns that went wrong the admin page is shown. */
export const FAILURES_SHOWN = 5;

/** What one real day cost, in dollars, by what the money went on. */
export interface SpendDay {
  /** The real time the day began, at midnight UTC. */
  dayStart: number;
  /** The mind's turns. */
  mind: number;
  /** Going over each day while Pikku sleeps. */
  sleep: number;
  /** Looking things up on the web. */
  reading: number;
  /** Looking at what visitors left. */
  gifts: number;
  /** Making things at the workbench. */
  making: number;
  total: number;
  /** How many turns the mind took that day. */
  turns: number;
}

/** A turn the mind was given, as the turn log has it. */
export interface TurnSeen {
  /** The real time it began. */
  realAt: number;
  ok: boolean;
  error: string | null;
  /** How long it took, in real milliseconds. */
  ms: number;
  action: string | null;
}

/** Work beside the mind that can be under way. */
export type Busy = "heartbeat" | "sleep" | "read" | "gift" | "make";

export interface AdminPage {
  /** The real time this was read. */
  now: number;
  island: {
    /** The island's time. */
    at: number;
    /** The day of Pikku's life. */
    day: number;
    /** How many of the island's milliseconds pass for each real one. */
    clockScale: number;
    /** What Pikku is doing, in a few words. */
    doing: string;
  };
  /** Since when Pikku has been paused, in real time, if Pikku is. */
  paused: { since: number } | null;
  loop: {
    /** The real time of the last tick, if there has been one since a restart. */
    tickedAt: number | null;
    /** How many turns the mind has been given, ever. */
    turns: number;
    /** The island time of the next heartbeat. */
    nextBeatAt: number;
    /** How many turns in a row have gone wrong. */
    failures: number;
    /** The turn that is under way, and how many times it has been started. */
    pending: { heartbeat: number; attempts: number } | null;
    /** The share of recent input that came from the prompt cache. */
    cachedShare: number | null;
    lastTurn: TurnSeen | null;
    /** The latest turns that went wrong, newest first. */
    failed: TurnSeen[];
    busy: Busy[];
    /** Whether the scripted stand-in is running in place of a model. */
    standIn: boolean;
  };
  money: {
    /** The most that may be spent in a day, in dollars, if there is a limit. */
    budget: number | null;
    spentToday: number;
    /** Whether Pikku is in bed because the day's money is spent. */
    spent: boolean;
    /** The real time the spending day ends. */
    dayEndsAt: number;
    /** The latest days, newest first. */
    days: SpendDay[];
    /** Everything spent since Pikku was born. */
    ever: number;
  };
  sessions: {
    /** The session the mind is in, and the day of Pikku's it was opened on. */
    mind: { id: string; day: number | null; stale: boolean } | null;
    /** The session that is making something, and what. */
    making: { id: string; what: string } | null;
  };
  models: {
    mind: string;
    sleep: string;
    reader: string;
    judge: string;
    maker: string;
  };
}

/** What comes of asking for something to happen on the island. */
export type HappeningAnswer =
  | { ok: true; text: string }
  | { ok: false; why: "empty" | "unfit" };
