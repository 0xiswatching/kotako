import type { ActionResult } from "../world/actions.ts";
import { act, labelAction, putToBed } from "../world/actions.ts";
import type { Activity } from "../world/activities.ts";
import { MINUTE, SECOND, isSleepTime } from "../world/clock.ts";
import { energyOf } from "../world/feelings.ts";
import type { World, WorldEvent } from "../world/world.ts";
import { advanceWorld } from "../world/world.ts";
import type { ActionCall, Mind, Spend } from "./mind/mind.ts";
import { TurnError } from "./mind/mind.ts";
import { isFitToShow } from "./mind/moderation.ts";
import { observe } from "./mind/observation.ts";

/**
 * One heartbeat: bring the world up to date, then either let it be, send
 * Pikku to bed, or give the mind a turn. It takes the current state and
 * returns the next one, and leaves saving to the caller.
 */

/** What the loop remembers between heartbeats. */
export interface LoopState {
  /** How many turns the mind has been given. */
  turns: number;
  /** The earliest moment the next heartbeat should do anything. */
  nextBeatAt: number;
  /** Things that have happened since the mind last looked, oldest first. */
  inbox: WorldEvent[];
  /** Pikku's latest thought, for the "right now" line. */
  thought: string | null;
  /** How many turns in a row have gone wrong. */
  failures: number;
  /** How much recent input came from the prompt cache. */
  cache: CacheTally;
}

/**
 * Input tokens over the last few turns and how many of them were cached,
 * with each turn counting for a little less than the one after it.
 */
export interface CacheTally {
  input: number;
  cached: number;
}

export const createLoop = (at: number): LoopState => ({
  cache: { cached: 0, input: 0 },
  failures: 0,
  inbox: [],
  nextBeatAt: at,
  thought: null,
  turns: 0,
});

/** How a turn went, for the log. */
export interface TurnRecord {
  heartbeat: number;
  at: number;
  ok: boolean;
  /** What went wrong, if the turn failed. */
  error: string | null;
  /** What Pikku tried to do, in a few words. */
  action: string | null;
  /** Whether the world let Pikku do it. */
  accepted: boolean | null;
  spend: Spend | null;
}

export interface Beat {
  world: World;
  loop: LoopState;
  /** Everything that happened during this heartbeat, oldest first. */
  events: WorldEvent[];
  /** The turn the mind was given, if this heartbeat gave it one. */
  turn: TurnRecord | null;
}

export interface BeatOptions {
  /**
   * Pikku must stay in bed until this moment, whatever the time of day. It
   * is how the day's spending limit stops the mind.
   */
  restUntil?: number | null;
}

/** The gap between turns when Pikku is full of energy, and when worn out. */
const QUICKEST_BEAT_MS = 4 * SECOND;
const SLOWEST_BEAT_MS = 15 * SECOND;

/** After a failed turn, wait this long, doubling each time up to the cap. */
const FAILURE_BACKOFF_MS = 5 * SECOND;
const FAILURE_BACKOFF_CAP_MS = 10 * MINUTE;

/** The inbox never holds more than this, however long the mind is away. */
const INBOX_LIMIT = 20;

/** How long until the next turn: shorter the livelier Pikku feels. */
const beatDelay = (energy: number): number => {
  const liveliness = (energy + 1) / 2;
  return Math.round(
    SLOWEST_BEAT_MS - (SLOWEST_BEAT_MS - QUICKEST_BEAT_MS) * liveliness
  );
};

/** Each older turn counts for this much of the one after it. */
const CACHE_MEMORY = 0.9;
/** Fewer recent tokens than this is too little to judge the cache by. */
const CACHE_MIN_TOKENS = 20_000;
/** The share of input the prompt cache is expected to cover. */
const EXPECTED_CACHED_SHARE = 0.6;
/** With no help from the cache, the gaps between turns grow by this much. */
const SLOWEST_PACE = 4;

const tally = (cache: CacheTally, spend: Spend | null): CacheTally =>
  spend === null
    ? cache
    : {
        cached: cache.cached * CACHE_MEMORY + spend.usage.cached,
        input: cache.input * CACHE_MEMORY + spend.usage.input,
      };

/**
 * How much longer than usual to leave between turns: 1 when the prompt cache
 * is doing its job, more as it does less. Uncached input costs many times
 * more, so a mind that has lost its cache should think less often.
 */
export const paceOf = (cache: CacheTally): number => {
  if (cache.input < CACHE_MIN_TOKENS) {
    return 1;
  }
  const share = cache.cached / cache.input;
  const shortfall =
    Math.max(0, EXPECTED_CACHED_SHARE - share) / EXPECTED_CACHED_SHARE;
  return 1 + (SLOWEST_PACE - 1) * shortfall;
};

const backoff = (failures: number): number =>
  Math.min(FAILURE_BACKOFF_CAP_MS, FAILURE_BACKOFF_MS * 2 ** (failures - 1));

const isUnderWay = (activity: Activity, at: number): boolean =>
  activity.endsAt !== null && activity.endsAt > at;

/** What the mind is told when its words did not pass the check. */
const UNSAYABLE =
  "The words would not come out. Say something else, or nothing.";

/** The thought as it may be shown: one that fails the check is kept to Pikku. */
const shownThought = async (
  mind: Mind,
  thought: string | null
): Promise<string | null> =>
  thought !== null && (await isFitToShow(mind.moderate, thought))
    ? thought
    : null;

const describe = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const beat = async (
  world: World,
  loop: LoopState,
  mind: Mind,
  at: number,
  options: BeatOptions = {}
): Promise<Beat> => {
  const advanced = advanceWorld(world, at);
  let current = advanced.world;
  const events = [...advanced.events];
  const restUntil = options.restUntil ?? null;
  const resting = restUntil !== null && at < restUntil;

  // Bedtime is the world's rule, not the mind's choice.
  if (
    isSleepTime(at) ||
    resting ||
    current.creature.activity.kind === "sleeping"
  ) {
    const bed = putToBed(current, at, resting ? restUntil : at);
    events.push(...bed.events);
    const { activity } = bed.world.creature;
    return {
      events,
      loop: {
        ...loop,
        inbox: [...loop.inbox, ...events].slice(-INBOX_LIMIT),
        nextBeatAt: activity.endsAt ?? at + QUICKEST_BEAT_MS,
        thought: activity.kind === "sleeping" ? null : loop.thought,
      },
      turn: null,
      world: bed.world,
    };
  }

  const inbox = [...loop.inbox, ...events].slice(-INBOX_LIMIT);

  // Part-way through something with nothing new to react to: leave Pikku be.
  const { activity } = current.creature;
  if (isUnderWay(activity, at) && events.length === 0) {
    return {
      events,
      loop: { ...loop, inbox, nextBeatAt: activity.endsAt ?? at },
      turn: null,
      world: current,
    };
  }

  const turns = loop.turns + 1;
  const record: TurnRecord = {
    accepted: null,
    action: null,
    at,
    error: null,
    heartbeat: turns,
    ok: false,
    spend: null,
  };
  const perform = async (call: ActionCall): Promise<ActionResult> => {
    if (record.action !== null) {
      return { ok: false, reason: "You can only do one thing each turn." };
    }
    const { action } = call;
    record.action = labelAction(action);
    record.accepted = false;
    // Words that fail the check are never said, so nobody sees them.
    if (
      action.type === "say" &&
      !(await isFitToShow(mind.moderate, action.text))
    ) {
      return { ok: false, reason: UNSAYABLE };
    }
    const outcome = act(current, action, at);
    current = outcome.world;
    events.push(...outcome.events);
    record.accepted = outcome.result.ok;
    return outcome.result;
  };

  try {
    const turn = await mind.takeTurn(
      observe(current, at, turns, inbox),
      perform
    );
    const spend = turn.spend ?? null;
    const cache = tally(loop.cache, spend);
    const thought = await shownThought(mind, turn.thought);
    const next = current.creature.activity;
    const delay = beatDelay(energyOf(current.creature));
    // A mind that is costing more than it should gets its turns further apart.
    const extra = Math.round((paceOf(cache) - 1) * delay);
    return {
      events,
      loop: {
        cache,
        failures: 0,
        // The mind has now seen everything, including how its action went.
        inbox: [],
        nextBeatAt:
          (isUnderWay(next, at) ? (next.endsAt ?? at) : at + delay) + extra,
        thought: thought ?? loop.thought,
        turns,
      },
      turn: { ...record, ok: true, spend },
      world: current,
    };
  } catch (error) {
    // A turn that goes wrong is a blank moment. Try again later, and wait
    // longer each time it keeps happening.
    const failures = loop.failures + 1;
    const spend = error instanceof TurnError ? error.spend : null;
    return {
      events,
      loop: {
        ...loop,
        cache: tally(loop.cache, spend),
        failures,
        inbox,
        nextBeatAt: at + backoff(failures),
        turns,
      },
      turn: { ...record, error: describe(error), spend },
      world: current,
    };
  }
};
