import {
  BROWSE_KEY,
  MAKE_KEY,
  cooldownKeyFor,
  inspectKeyFor,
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
import type { PlaceId } from "../../world/map.ts";
import { PLACE_IDS, findRoute, routeDuration } from "../../world/map.ts";
import type { NeedId, Needs } from "../../world/needs.ts";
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
  secondsUntilBedtime: number;
  place: PlaceId;
  activity: ActivityKind;
  needs: Needs;
  mood: number;
  energy: number;
  /** What this place is for, and how long until it can be used again. */
  use: { kind: UseKind; serves: NeedId; readyInSeconds: number };
  /** How long until looking around this place would turn up anything new. */
  lookReadyInSeconds: number;
  /** The animals that live beside this place, if any, and when they will sit for Pikku again. */
  animals: { kind: AnimalKind; readyInSeconds: number } | null;
  /** The old computer, if Pikku is where it is, and when it can be used. */
  computer: { readyInSeconds: number } | null;
  /** The workbench, if Pikku is where it is, and when it can be used. */
  workbench: { readyInSeconds: number } | null;
  /** Every other place, with how long the walk there takes. */
  elsewhere: { place: PlaceId; walkSeconds: number }[];
  /** What has happened since the mind last looked, oldest first. */
  news: WorldEvent[];
  /** Memories that what is going on brings to mind. */
  recalled: string[];
  /** What Pikku remembers best, for a mind that is starting afresh. */
  known: string[];
  /** What Pikku has been reading about lately, keenest first. */
  curious: string[];
  /** What the last few things Pikku made are called, newest first. */
  made: string[];
}

/** What memory adds to an observation. */
export type Remembered = Pick<Observation, "recalled" | "known"> &
  Partial<Pick<Observation, "curious" | "made">>;

const toSeconds = (ms: number): number => Math.max(0, Math.ceil(ms / SECOND));

/** Builds the observation for a world that has already been brought up to `at`. */
export const observe = (
  world: World,
  at: number,
  heartbeat: number,
  news: WorldEvent[]
): Observation => {
  const { creature } = world;
  const place = creature.activity.placeId;
  const kind = offeredAt(place);
  const living = animalsAt(place);

  return {
    activity: creature.activity.kind,
    animals:
      living === null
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
      place === BROWSE_PLACE
        ? {
            readyInSeconds: toSeconds((world.cooldowns[BROWSE_KEY] ?? 0) - at),
          }
        : null,
    curious: [],
    day: dayNumber(creature, at),
    elsewhere: PLACE_IDS.filter((other) => other !== place).map((other) => ({
      place: other,
      walkSeconds: toSeconds(routeDuration(findRoute(place, other))),
    })),
    energy: energyOf(creature),
    heartbeat,
    known: [],
    made: [],
    lookReadyInSeconds: toSeconds(
      (world.cooldowns[inspectKeyFor(place)] ?? 0) - at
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
    weather: weatherAt(at, world.seed),
    workbench:
      place === MAKE_PLACE
        ? { readyInSeconds: toSeconds((world.cooldowns[MAKE_KEY] ?? 0) - at) }
        : null,
  };
};
