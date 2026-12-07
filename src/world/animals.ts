import { areSettled } from "./daylight.ts";
import type { PlaceId } from "./map.ts";
import { PLACE_IDS } from "./map.ts";
import { hashUnit } from "./random.ts";

/**
 * The other animals on the island. They have no minds of their own and the
 * world never moves them: each lot keeps to its own corner, beside one of
 * the places, and Pikku can go and sit with them for the company.
 */

export const ANIMAL_KINDS = ["rabbits", "frogs", "birds", "fish"] as const;

export type AnimalKind = (typeof ANIMAL_KINDS)[number];

/**
 * Which animals live beside each place. Some places have none. The fish
 * are in the shallows off the Cove, and are sat with from the water's edge.
 */
const LIVING_AT: Readonly<Partial<Record<PlaceId, AnimalKind>>> = {
  cafe: "birds",
  cove: "fish",
  hollow: "frogs",
  lookout: "birds",
  patch: "rabbits",
  shed: "rabbits",
  soak: "frogs",
};

/** The animals that live beside a place, or null if none do. */
export const animalsAt = (place: PlaceId): AnimalKind | null =>
  LIVING_AT[place] ?? null;

/** Every place that has animals living beside it. */
export const ANIMAL_PLACES: readonly PlaceId[] = PLACE_IDS.filter(
  (place) => animalsAt(place) !== null
);

/** The animals that go to ground when the light goes. The rest stay up. */
const SLEEPERS: ReadonlySet<AnimalKind> = new Set(["birds", "rabbits"]);

/** Whether a kind of animal is one that sleeps the night through. */
export const isSleeper = (kind: AnimalKind): boolean => SLEEPERS.has(kind);

/** Whether a kind of animal has gone to ground for the night at a moment. */
export const isAsleep = (kind: AnimalKind, at: number): boolean =>
  isSleeper(kind) && areSettled(at);

/** What each kind of animal might be seen getting up to. */
const SIGHTS: Readonly<Record<AnimalKind, readonly string[]>> = {
  birds: [
    "They squabbled over one crumb, then all lost interest in it.",
    "One hopped right up close, had a look and hopped off again.",
    "They took off all at once and came straight back down.",
    "The smallest one sang the same three notes over and over.",
  ],
  fish: [
    "They all turned at once, as if one of them had given the word.",
    "One jumped clean out of the water and looked surprised to have done it.",
    "A little one came right up to the edge, had a look and shot off.",
    "They went round and round the same patch of nothing, quite content.",
  ],
  frogs: [
    "Two shared a stone and neither would budge.",
    "One croaked and the rest answered, a beat behind.",
    "The big one sat as still as a pebble, until it didn't.",
    "One missed a jump and looked about to see who had noticed.",
  ],
  rabbits: [
    "One sat bolt upright the whole time, keeping an eye out.",
    "Two chased each other in circles and then forgot why.",
    "The smallest one fell asleep halfway through a mouthful.",
    "They all froze at once, then carried on as if nothing had happened.",
  ],
};

/**
 * What there is to see of the ones that sleep, once they have gone to
 * ground. The picture has each of them down on its own spot then, and none
 * of what they get up to by day would be true of it.
 */
const SIGHTS_ASLEEP: Readonly<Record<AnimalKind, readonly string[]>> = {
  ...SIGHTS,
  birds: [
    "They were asleep, each on its own spot with its head tucked down.",
    "One opened an eye, shuffled a little and went back to sleep.",
    "The smallest one gave a single peep without waking.",
    "They slept on, fluffed up against the night.",
  ],
  rabbits: [
    "They were asleep, each tucked down on its own spot.",
    "One ear twitched, and the rabbit under it slept on.",
    "One woke, had a look round and settled down again.",
    "They slept on without stirring, flat to the grass.",
  ],
};

const MS_PER_SECOND = 1000;

/** Keeps the choice of sight apart from everything else that is hashed. */
const SIGHT_SALT = 4703;

/**
 * What the animals were up to while Pikku watched. It goes by when the
 * watching began, so the same visit is always told the same way.
 */
export const sightOf = (kind: AnimalKind, startedAt: number): string => {
  const sights = (isAsleep(kind, startedAt) ? SIGHTS_ASLEEP : SIGHTS)[kind];
  const roll = hashUnit(Math.floor(startedAt / MS_PER_SECOND), SIGHT_SALT);

  return sights[Math.floor(roll * sights.length)] ?? "";
};
