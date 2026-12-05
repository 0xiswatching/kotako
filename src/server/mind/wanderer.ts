import type { Action } from "../../world/actions.ts";
import { HOME } from "../../world/actions.ts";
import { USES, USE_KINDS } from "../../world/activities.ts";
import type { AnimalKind } from "../../world/animals.ts";
import { ANIMAL_PLACES } from "../../world/animals.ts";
import type { PlaceId } from "../../world/map.ts";
import type { NeedId } from "../../world/needs.ts";
import { NEED_IDS } from "../../world/needs.ts";
import { createRandom, hash32 } from "../../world/random.ts";
import type { Mind, Turn } from "./mind.ts";
import { trustWords } from "./moderation.ts";
import type { Observation } from "./observation.ts";

/**
 * A stand-in mind with no AI in it. It looks after whichever need is lowest,
 * wanders when all is well, and heads home before bed. It exists so the world
 * and the viewer can run, and be tested, before the real mind is connected.
 */

/** A need below this is worth doing something about. */
const ACT_BELOW = 0.45;
/**
 * Start for home when bedtime is this close. It is longer than anything
 * Pikku might be in the middle of, plus the longest walk home.
 */
const HOME_MARGIN_SECONDS = 30 * 60;
/** With bedtime this close, a belly less full than this wants supper. */
const SUPPER_MARGIN_SECONDS = 60 * 60;
const SUPPER_BELOW = 0.7;

type Motive = NeedId | AnimalKind | "bed" | "wander" | "idle";

const THOUGHTS: Readonly<Record<Motive, string[]>> = {
  bed: ["Getting late. Home time.", "Nearly bedtime. Better head back."],
  belly: ["Tummy's rumbling.", "Could really go a leaf or two."],
  birds: [
    "What are the birds squabbling about now?",
    "Might say hello to the birds.",
  ],
  comfort: ["Bit much, this weather.", "Could do with cooling off."],
  company: ["Wonder who's about.", "It's gone a bit quiet."],
  curiosity: ["What's over there?", "Feels like finding something out."],
  frogs: ["Wonder what the frogs are up to.", "Frogs are good listeners."],
  idle: ["Nice just sitting here.", "No rush."],
  rabbits: [
    "Might sit with the rabbits a while.",
    "Let's see how the rabbits are getting on.",
  ],
  rest: ["Legs are tired.", "Could do with a lie down."],
  wander: ["Feels like a wander.", "Haven't been that way in a while."],
};

interface Choice {
  action: Action;
  thought: string;
}

type Random = () => number;

const pick = <T>(items: readonly T[], random: Random): T | undefined =>
  items[Math.floor(random() * items.length)];

const thoughtFor = (motive: Motive, random: Random): string =>
  pick(THOUGHTS[motive], random) ?? "";

/** Makes a close place more likely to be picked without ruling out a far one. */
const NEARNESS_SECONDS = 60;

/**
 * Somewhere else that is for the given need. Closer places are more likely,
 * so Pikku mostly takes the short walk but still turns up everywhere.
 */
const placeFor = (
  need: NeedId,
  observation: Observation,
  random: Random
): PlaceId | undefined => {
  const serving = new Set<PlaceId>([
    ...USE_KINDS.filter((kind) => USES[kind].serves === need).map(
      (kind) => USES[kind].place
    ),
    // The animals are company too, wherever they live.
    ...(need === "company" ? ANIMAL_PLACES : []),
  ]);
  const options = observation.elsewhere.filter((other) =>
    serving.has(other.place)
  );
  const weights = options.map(
    (other) => 1 / (other.walkSeconds + NEARNESS_SECONDS)
  );
  let roll = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [index, option] of options.entries()) {
    roll -= weights[index] ?? 0;
    if (roll <= 0) {
      return option.place;
    }
  }
  return options.at(-1)?.place;
};

const lowestNeed = (observation: Observation): NeedId => {
  let lowest: NeedId = "belly";
  for (const id of NEED_IDS) {
    if (observation.needs[id] < observation.needs[lowest]) {
      lowest = id;
    }
  }
  return lowest;
};

const headHome = (observation: Observation, random: Random): Choice =>
  observation.place === HOME
    ? {
        action: { minutes: 2, type: "wait" },
        thought: thoughtFor("bed", random),
      }
    : {
        action: { place: HOME, type: "go_to" },
        thought: thoughtFor("bed", random),
      };

const tendTo = (
  need: NeedId,
  observation: Observation,
  random: Random
): Choice | null => {
  const thought = thoughtFor(need, random);
  const helpsHere = USES[observation.use.kind].gains[need] !== undefined;
  if (helpsHere && observation.use.readyInSeconds === 0) {
    return { action: { type: "use_place" }, thought };
  }
  if (need === "company" && observation.animals?.readyInSeconds === 0) {
    return {
      action: { type: "watch" },
      thought: thoughtFor(observation.animals.kind, random),
    };
  }
  const place = placeFor(need, observation, random);
  return place === undefined
    ? null
    : { action: { place, type: "go_to" }, thought };
};

const WANDER_CHANCE = 0.4;
const ENJOY_CHANCE = 0.25;
const WATCH_CHANCE = 0.1;
const LOOK_CHANCE = 0.15;
const WAIT_MIN_MINUTES = 2;
const WAIT_SPREAD_MINUTES = 8;

const passTheTime = (observation: Observation, random: Random): Choice => {
  const roll = random();
  const somewhere = pick(observation.elsewhere, random);
  if (roll < WANDER_CHANCE && somewhere) {
    return {
      action: { place: somewhere.place, type: "go_to" },
      thought: thoughtFor("wander", random),
    };
  }
  if (
    roll < WANDER_CHANCE + ENJOY_CHANCE &&
    observation.use.readyInSeconds === 0
  ) {
    return {
      action: { type: "use_place" },
      thought: thoughtFor(observation.use.serves, random),
    };
  }
  if (
    roll < WANDER_CHANCE + ENJOY_CHANCE + WATCH_CHANCE &&
    observation.animals?.readyInSeconds === 0
  ) {
    return {
      action: { type: "watch" },
      thought: thoughtFor(observation.animals.kind, random),
    };
  }
  if (
    roll < WANDER_CHANCE + ENJOY_CHANCE + WATCH_CHANCE + LOOK_CHANCE &&
    observation.lookReadyInSeconds === 0
  ) {
    return {
      action: { type: "inspect" },
      thought: thoughtFor("curiosity", random),
    };
  }
  return {
    action: {
      minutes: WAIT_MIN_MINUTES + Math.floor(random() * WAIT_SPREAD_MINUTES),
      type: "wait",
    },
    thought: thoughtFor("idle", random),
  };
};

/** Close to bedtime, have something to eat if there's room for it. */
const wantsSupper = (observation: Observation): boolean =>
  observation.secondsUntilBedtime < SUPPER_MARGIN_SECONDS &&
  observation.needs.belly < SUPPER_BELOW;

/** The need most worth doing something about right now, if there is one. */
const pressingNeed = (observation: Observation): NeedId | null => {
  if (wantsSupper(observation)) {
    return "belly";
  }
  const lowest = lowestNeed(observation);
  return observation.needs[lowest] < ACT_BELOW ? lowest : null;
};

const choose = (observation: Observation, random: Random): Choice => {
  if (observation.secondsUntilBedtime < HOME_MARGIN_SECONDS) {
    return headHome(observation, random);
  }
  const need = pressingNeed(observation);
  const tended = need === null ? null : tendTo(need, observation, random);
  return tended ?? passTheTime(observation, random);
};

export const createWanderer = (seed: number): Mind => ({
  moderate: trustWords,
  takeTurn: async (observation, act): Promise<Turn> => {
    const random = createRandom(hash32(seed, observation.heartbeat));
    const { action, thought } = choose(observation, random);
    const result = await act({
      action,
      id: `wanderer-${observation.heartbeat}`,
    });
    return { thought: result.ok ? thought : null };
  },
});
