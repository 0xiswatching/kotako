import {
  BROWSE_KEY,
  MAKE_KEY,
  cooldownKeyFor,
  THINK_KEY,
  inspectKeyFor,
  wanderKeyFor,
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
import { landmarkNear, walkDuration } from "../../world/landmarks.ts";
import type { PlaceId } from "../../world/map.ts";
import { PLACE_IDS, findRoute } from "../../world/map.ts";
import type { NeedId, Needs } from "../../world/needs.ts";
import { tideSeenFrom } from "../../world/surroundings.ts";
import type { TideState } from "../../world/tide.ts";
import type { Weather } from "../../world/weather.ts";
import { weatherAt } from "../../world/weather.ts";
import type { World, WorldEvent } from "../../world/world.ts";

/**
 * What the mind is shown at the start of a turn: how Pikku is, where Pikku is,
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
  /** How the tide is, where Pikku is near enough to the sea to see it. */
  tide: TideState | null;
  secondsUntilBedtime: number;
  place: PlaceId;
  /** The landmark Pikku is out at, off the track from the place, if any. */
  landmark: LandmarkId | null;
  activity: ActivityKind;
  needs: Needs;
  mood: number;
  energy: number;
  /** What this place is for, and how long until it can be used again. */
  use: { kind: UseKind; serves: NeedId; readyInSeconds: number };
  /** How long until looking around this place would turn up anything new. */
  lookReadyInSeconds: number;
  /** How long until Pikku can sit down for another long think. */
  thinkReadyInSeconds: number;
  /**
   * A question of Pikku's own that this moment brings back to mind, with
   * what Pikku has come to think about it, if anything. Memory fills it in.
   */
  wondering: { text: string; view: string | null } | null;
  /** The questions Pikku carries, for a session that has not heard them. */
  wonders: string[];
  /** The animals that live beside this place, if any, and when they will sit for Pikku again. */
  animals: { kind: AnimalKind; readyInSeconds: number } | null;
  /** The old computer, if Pikku is where it is, and when it can be used. */
  computer: { readyInSeconds: number } | null;
  /** The workbench, if Pikku is where it is, and when it can be used. */
  workbench: { readyInSeconds: number } | null;
  /**
   * A wander off the track from this place: when one can next be had, and
   * the landmark it leads to, where there is one that Pikku has found. Null
   * out at a landmark, where there is no further to go.
   */
  wander: {
    readyInSeconds: number;
    to: { landmark: LandmarkId; walkSeconds: number } | null;
  } | null;
  /** Every landmark Pikku has come across, in the order they were found. */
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
  /** What Pikku remembers best, for a mind that is starting afresh. */
  known: string[];
  /** What Pikku has been curious about lately, keenest first. */
  curious: string[];
  /** What Pikku keeps coming back to, for a mind that is starting afresh. */
  lasting: string[];
  /** What the last few things Pikku made are called, newest first. */
  made: string[];
}

/** What memory adds to an observation. */
export type Remembered = Pick<Observation, "recalled" | "known"> &
  Partial<
    Pick<Observation, "curious" | "lasting" | "made" | "wondering" | "wonders">
  >;

const toSeconds = (ms: number): number => Math.max(0, Math.ceil(ms / SECOND));

/** A walk along a route, setting out from a landmark if Pikku is at one. */
const walkBack = (
  route: readonly PlaceId[],
  leaving: LandmarkId | undefined
): Walk => (leaving === undefined ? { route } : { leaving, route });

/** How the tide is, if Pikku is near enough to the sea to see it. */
const tideSeenBy = (world: World, at: number): TideState | null => {
  const { landmark, placeId } = world.creature.activity;

  const tide = tideSeenFrom(
    landmark === undefined ? { placeId } : { landmark, placeId },
    at,
    world.seed
  );

  return tide === null ? null : tide.state;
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
  const near = landmarkNear(place);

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
    wander: away
      ? null
      : {
          readyInSeconds: toSeconds(
            (world.cooldowns[wanderKeyFor(place)] ?? 0) - at
          ),
          to:
            near !== null && world.found.includes(near)
              ? {
                  landmark: near,
                  walkSeconds: toSeconds(
                    walkDuration({ landmark: near, route: [place] })
                  ),
                }
              : null,
        },
    thinkReadyInSeconds: toSeconds((world.cooldowns[THINK_KEY] ?? 0) - at),
    tide: tideSeenBy(world, at),
    weather: weatherAt(at, world.seed),
    wondering: null,
    wonders: [],
    workbench:
      place === MAKE_PLACE && !away
        ? { readyInSeconds: toSeconds((world.cooldowns[MAKE_KEY] ?? 0) - at) }
        : null,
  };
};
