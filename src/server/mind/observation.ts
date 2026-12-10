import {
  BROWSE_KEY,
  MAKE_KEY,
  cooldownKeyFor,
  THINK_KEY,
  inspectKeyFor,
  wanderKeyFor,
  wanderLeadsTo,
  watchKeyFor,
} from "../../world/actions.ts";
import type { ActivityKind, UseKind } from "../../world/activities.ts";
import {
  BROWSE_PLACE,
  MAKE_PLACE,
  USES,
  offeredAt,
} from "../../world/activities.ts";
import type { AnimalKind } from "../../world/animals.ts";
import { animalsAt } from "../../world/animals.ts";
import type { DayPhase } from "../../world/clock.ts";
import { SECOND, bedtimeAt, dayPhase, formatClock } from "../../world/clock.ts";
import { dayNumber } from "../../world/creature.ts";
import { energyOf, moodOf } from "../../world/feelings.ts";
import type { LandmarkId, Walk } from "../../world/landmarks.ts";
import {
  dryFor,
  isTidal,
  landmarksNear,
  walkDuration,
} from "../../world/landmarks.ts";
import type { PlaceId } from "../../world/map.ts";
import { PLACE_IDS, findRoute } from "../../world/map.ts";
import type { NeedId, Needs } from "../../world/needs.ts";
import { tideSeenFrom } from "../../world/surroundings.ts";
import type { TideState } from "../../world/tide.ts";
import type { Weather } from "../../world/weather.ts";
import { weatherAt } from "../../world/weather.ts";
import type { World, WorldEvent } from "../../world/world.ts";

/**
 * What the mind is shown at the start of a turn: how Kotako is, where Kotako is,
 * what can be done from here, and what has happened since the last look.
 */
export interface Observation {
  /** Which heartbeat this is, counting up from 1. */
  heartbeat: number;
  at: number;
  day: number;
  clock: string;
  phase: DayPhase;
  weather: Weather;
  /** How the tide is, where Kotako is near enough to the sea to see it. */
  tide: TideState | null;
  /**
   * A landmark near by that the sea covers, once Kotako has come across it:
   * how long it stays out of the water, which is 0 while it is under it.
   */
  tidal: { landmark: LandmarkId; drySeconds: number } | null;
  secondsUntilBedtime: number;
  place: PlaceId;
  /** The landmark Kotako is out at, off the track from the place, if any. */
  landmark: LandmarkId | null;
  activity: ActivityKind;
  needs: Needs;
  mood: number;
  energy: number;
  /** What this place is for, and how long until it can be used again. */
  use: { kind: UseKind; serves: NeedId; readyInSeconds: number };
  /** How long until looking around this place would turn up anything new. */
  lookReadyInSeconds: number;
  /** How long until Kotako can sit down for another long think. */
  thinkReadyInSeconds: number;
  /**
   * A question of Kotako's own that this moment brings back to mind, with
   * what Kotako has come to think about it, if anything. Memory fills it in.
   */
  wondering: { text: string; view: string | null } | null;
  /** The questions Kotako carries, for a session that has not heard them. */
  wonders: string[];
  /** The animals that live beside this place, if any, and when they will sit for Kotako again. */
  animals: { kind: AnimalKind; readyInSeconds: number } | null;
  /** The panel, if Kotako is where it is, and when it can be used. */
  computer: { readyInSeconds: number } | null;
  /**
   * What there is to do on X, on the phone Kotako carries, if Kotako has a
   * name there. The world knows nothing of X, so the server fills it in.
   */
  x: {
    /** How many more posts of its own Kotako may write today. */
    postsLeft: number;
    /** How long until Kotako may write another. */
    postReadyInSeconds: number;
    /** How long ago Kotako's last post of its own was, or null if it has written none. */
    lastPostSeconds?: number | null;
    /** How many more answers Kotako may give today. */
    repliesLeft: number;
    /** Who has written to Kotako and not been answered, oldest first. */
    waiting: { from: string; text: string }[];
  } | null;
  /**
   * The fish visitors swim as, about Kotako: how many are close by, and
   * what they did by Kotako since the last look, in the world's words. The
   * world knows nothing of visitors, so the server fills it in.
   */
  fish: { near: number; did: string[] } | null;
  /** The workbench, if Kotako is where it is, and when it can be used. */
  workbench: { readyInSeconds: number } | null;
  /**
   * A wander off the track from this place: when one can next be had, and
   * the landmark it leads to, where there is one that Kotako has found. Null
   * out at a landmark, where there is no further to go.
   */
  wander: {
    readyInSeconds: number;
    to: { landmark: LandmarkId; walkSeconds: number } | null;
  } | null;
  /** Every landmark Kotako has come across, in the order they were found. */
  found: LandmarkId[];
  /**
   * Every other place, with how long the walk there takes. Out at a
   * landmark, the place it is off the track from is among them.
   */
  elsewhere: { place: PlaceId; walkSeconds: number }[];
  /** What has happened since the mind last looked, oldest first. */
  news: WorldEvent[];
  /** Memories that what is going on brings to mind. */
  recalled: string[];
  /** What Kotako remembers best, for a mind that is starting afresh. */
  known: string[];
  /** What Kotako has been curious about lately, keenest first. */
  curious: string[];
  /** What Kotako keeps coming back to, for a mind that is starting afresh. */
  lasting: string[];
  /** What the last few things Kotako made are called, newest first. */
  made: string[];
  /**
   * What the thing Kotako made today is called, if today's thing is made.
   * It is told wherever Kotako is, and memory fills it in.
   */
  madeToday: string | null;
}

/** What memory adds to an observation. */
export type Remembered = Pick<Observation, "recalled" | "known"> &
  Partial<
    Pick<
      Observation,
      | "curious"
      | "lasting"
      | "made"
      | "madeToday"
      | "wondering"
      | "wonders"
      | "x"
      | "fish"
    >
  >;

const toSeconds = (ms: number): number => Math.max(0, Math.ceil(ms / SECOND));

/** A walk along a route, setting out from a landmark if Kotako is at one. */
const walkBack = (
  route: readonly PlaceId[],
  leaving: LandmarkId | undefined
): Walk => (leaving === undefined ? { route } : { leaving, route });

/** How the tide is, if Kotako is near enough to the sea to see it. */
const tideSeenBy = (world: World, at: number): TideState | null => {
  const { landmark, placeId } = world.creature.activity;

  const tide = tideSeenFrom(
    landmark === undefined ? { placeId } : { landmark, placeId },
    at,
    world.seed
  );

  return tide === null ? null : tide.state;
};

/** What is near by that the sea covers and Kotako knows of, if anything. */
const tidalNear = (world: World, at: number): Observation["tidal"] => {
  const known = landmarksNear(world.creature.activity.placeId).find(
    (id) => isTidal(id) && world.found.includes(id)
  );

  return known === undefined
    ? null
    : {
        drySeconds: toSeconds(dryFor(known, at, world.seed)),
        landmark: known,
      };
};

/**
 * What a wander from here would be. Only a turn about the ground waits for
 * the one before it: a wander that leads out to a landmark, one Kotako knows
 * or one Kotako is about to come across, sets off whenever it is asked for,
 * and is said to be ready.
 */
const wanderFrom = (
  world: World,
  place: PlaceId,
  at: number
): NonNullable<Observation["wander"]> => {
  const lead = wanderLeadsTo(world, place, at);

  if (lead === null) {
    return {
      readyInSeconds: toSeconds(
        (world.cooldowns[wanderKeyFor(place)] ?? 0) - at
      ),
      to: null,
    };
  }

  return {
    readyInSeconds: 0,
    // What Kotako has not come across is not named before it is found.
    to: lead.finding
      ? null
      : {
          landmark: lead.landmark,
          walkSeconds: toSeconds(
            walkDuration({ landmark: lead.landmark, route: [place] })
          ),
        },
  };
};

/** Builds the observation for a world that has already been brought up to `at`. */
export const observe = (
  world: World,
  at: number,
  heartbeat: number,
  news: WorldEvent[]
): Observation => {
  const { creature } = world;
  const place = creature.activity.placeId;
  const out = creature.activity.landmark;
  const away = out !== undefined;
  const kind = offeredAt(place);
  const living = animalsAt(place);

  return {
    activity: creature.activity.kind,
    animals:
      living === null || away
        ? null
        : {
            kind: living,
            readyInSeconds: toSeconds(
              (world.cooldowns[watchKeyFor(place)] ?? 0) - at
            ),
          },
    at,
    clock: formatClock(at),
    computer:
      place === BROWSE_PLACE && !away
        ? {
            readyInSeconds: toSeconds((world.cooldowns[BROWSE_KEY] ?? 0) - at),
          }
        : null,
    curious: [],
    day: dayNumber(creature, at),
    lasting: [],
    elsewhere: PLACE_IDS.filter((other) => away || other !== place).map(
      (other) => ({
        place: other,
        walkSeconds: toSeconds(
          walkDuration(walkBack(findRoute(place, other), out))
        ),
      })
    ),
    energy: energyOf(creature),
    found: [...world.found],
    heartbeat,
    known: [],
    landmark: out ?? null,
    made: [],
    madeToday: null,
    lookReadyInSeconds: toSeconds(
      (world.cooldowns[inspectKeyFor(out ?? place)] ?? 0) - at
    ),
    mood: moodOf(creature),
    needs: { ...creature.needs },
    news,
    phase: dayPhase(at),
    place,
    recalled: [],
    secondsUntilBedtime: toSeconds(bedtimeAt(at) - at),
    use: {
      kind,
      readyInSeconds: toSeconds(
        (world.cooldowns[cooldownKeyFor(kind)] ?? 0) - at
      ),
      serves: USES[kind].serves,
    },
    wander: away ? null : wanderFrom(world, place, at),
    thinkReadyInSeconds: toSeconds((world.cooldowns[THINK_KEY] ?? 0) - at),
    tidal: tidalNear(world, at),
    tide: tideSeenBy(world, at),
    weather: weatherAt(at, world.seed),
    fish: null,
    wondering: null,
    wonders: [],
    x: null,
    workbench:
      place === MAKE_PLACE && !away
        ? { readyInSeconds: toSeconds((world.cooldowns[MAKE_KEY] ?? 0) - at) }
        : null,
  };
};
