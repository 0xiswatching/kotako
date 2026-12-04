import type { ActionResult } from "../world/actions.ts";
import { act, putToBed } from "../world/actions.ts";
import type { Activity } from "../world/activities.ts";
import { MINUTE, SECOND, isSleepTime } from "../world/clock.ts";
import { energyOf } from "../world/feelings.ts";
import type { World, WorldEvent } from "../world/world.ts";
import { advanceWorld } from "../world/world.ts";
import type { ActionCall, Mind } from "./mind/mind.ts";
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
}

export const createLoop = (at: number): LoopState => ({
  failures: 0,
  inbox: [],
  nextBeatAt: at,
  thought: null,
  turns: 0,
});

export interface Beat {
  world: World;
  loop: LoopState;
  /** Everything that happened during this heartbeat, oldest first. */
  events: WorldEvent[];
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

const backoff = (failures: number): number =>
  Math.min(FAILURE_BACKOFF_CAP_MS, FAILURE_BACKOFF_MS * 2 ** (failures - 1));

const isUnderWay = (activity: Activity, at: number): boolean =>
  activity.endsAt !== null && activity.endsAt > at;

export const beat = async (
  world: World,
  loop: LoopState,
  mind: Mind,
  at: number
): Promise<Beat> => {
  const advanced = advanceWorld(world, at);
  let current = advanced.world;
  const events = [...advanced.events];

  // Bedtime is the world's rule, not the mind's choice.
  if (isSleepTime(at) || current.creature.activity.kind === "sleeping") {
    const bed = putToBed(current, at);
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
      world: current,
    };
  }

  const turns = loop.turns + 1;
  let acted = false;
  const perform = (call: ActionCall): ActionResult => {
    if (acted) {
      return { ok: false, reason: "You can only do one thing each turn." };
    }
    acted = true;
    const outcome = act(current, call.action, at);
    current = outcome.world;
    events.push(...outcome.events);
    return outcome.result;
  };

  try {
    const turn = await mind.takeTurn(
      observe(current, at, turns, inbox),
      perform
    );
    const next = current.creature.activity;
    return {
      events,
      loop: {
        failures: 0,
        // The mind has now seen everything, including how its action went.
        inbox: [],
        nextBeatAt: isUnderWay(next, at)
          ? (next.endsAt ?? at)
          : at + beatDelay(energyOf(current.creature)),
        thought: turn.thought ?? loop.thought,
        turns,
      },
      world: current,
    };
  } catch {
    // A turn that goes wrong is a blank moment. Try again later, and wait
    // longer each time it keeps happening.
    const failures = loop.failures + 1;
    return {
      events,
      loop: {
        ...loop,
        failures,
        inbox,
        nextBeatAt: at + backoff(failures),
        turns,
      },
      world: current,
    };
  }
};
