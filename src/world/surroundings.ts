import type { AnimalKind } from "./animals.ts";
import { animalsAt } from "./animals.ts";
import type { DayPhase } from "./clock.ts";
import { SECOND, dayPhase } from "./clock.ts";
import type { PlaceId } from "./map.ts";
import { createRandom, hash32 } from "./random.ts";
import type { Weather } from "./weather.ts";
import { WEATHER_SLOT_MS, weatherAt } from "./weather.ts";

/**
 * What there is to see from where Pikku stands. The mind is told where it
 * is and what can be done there, and nothing of what the place looks like.
 * Having a look round tells it: a few of the things that stand there, how
 * the light is, what the weather has left and what the animals are up to.
 *
 * All of it is worked out from the place, the time and the world's seed, so
 * it is true of the island as anyone watching sees it. These are plain
 * statements of what is there. What Pikku makes of them is Pikku's own.
 */

/**
 * What stands at each place, as the scene draws it. Each is said as it
 * would follow "There is": a change to what is drawn there belongs here too.
 */
const STANDING: Readonly<Record<PlaceId, readonly string[]>> = {
  cafe: [
    "a hatch to serve from, with a radio, a coffee machine and a cake on the counter",
    "a table and two stools out the front, under a parasol",
    "a chalkboard on the wall behind the table",
    "a sign with a cup on it, hanging by the door",
    "an old computer under a lean-to round the side",
    "barrels and crates stacked along the far wall",
  ],
  cove: [
    "a parasol stuck in the sand, with a towel under it",
    "an old blue boat pulled up at the west end of the sand",
    "a log of driftwood lying on the sand",
    "boulders at either end of the beach",
    "a buoy bobbing a little way off the beach",
    "a small crate by the parasol",
  ],
  hollow: [
    "the round bed under its tarp",
    "a striped mat on the ground in front of the bed",
    "a crate by the bed, with a mug and two books on it",
    "a lantern hung from the pole at the front of the tarp",
    "a stump with a plant in a pot on it",
    "tea-trees leaning in over the camp",
    "a run of old stone wall beside the track to the Leafy Patch",
  ],
  jetty: [
    "planks running out over the shallows on squared posts",
    "a boat moored alongside",
    "a bench above the shore, looking out to sea",
    "barrels and crates stacked where the jetty leaves the shore",
    "a signpost where the two tracks meet",
    "a buoy out past the end of the planks",
    "rocky islets a long way out",
  ],
  lookout: [
    "the flag on its post at the top of the hill",
    "a shelter a little way down the hill: a tiled roof on four posts, with a bench under it",
    "a cairn of piled stones off to the east",
    "the whole island laid out below, as far as the sea on every side",
  ],
  patch: [
    "a bed of soft leaves inside a fence",
    "berry bushes along the fence",
    "cabbages and gourds growing in the bed",
    "a pot hung over a small fire, in a ring of stones",
    "a signpost where the tracks meet",
    "rows of orange trees a way off to the south",
  ],
  shed: [
    "a tiled roof on timber posts, open at the front",
    "the workbench, and shelves of pots against the back wall",
    "a woodpile round the back",
    "a washing line with cloths on it",
    "a signpost where the tracks meet",
  ],
  soak: [
    "a ring of stones round the pool",
    "a bench on the bank",
    "a signpost where the tracks meet",
    "three beehives over to the east",
    "a run of old stone wall beyond the beehives",
    "orange trees over to the west",
  ],
};

/** How many of the things that stand at a place one look takes in. */
const SEEN_AT_ONCE = 3;

/** How the light is at each time of day. */
const LIGHT: Readonly<Record<DayPhase, string>> = {
  afternoon: "The afternoon light is warm, and the shadows are getting longer.",
  dawn: "The sun is only just up, and the light is thin.",
  dusk: "The sun is low, the shadows are long and the lamps are coming on.",
  midday: "The sun is high, and the shadows are short.",
  morning: "The morning light is clear.",
  night: "It is dark, and the lamps are lit.",
};

/** What each kind of weather does to what can be seen. */
const AIR: Readonly<Record<Weather, string | null>> = {
  breezy: "The wind is moving the grass and the trees.",
  clear: null,
  hot: "The heat has everything very still.",
  rain: "Rain is coming down on all of it.",
};

/** The animals that go to ground when the light goes. The rest stay up. */
const SETTLES: ReadonlySet<AnimalKind> = new Set(["birds", "rabbits"]);
const AFTER_DARK: ReadonlySet<DayPhase> = new Set(["dusk", "night"]);

/** Where each kind of animal is to be seen while it is up and about. */
const ABOUT: Readonly<Record<AnimalKind, string>> = {
  birds: "The birds are hopping about on the ground.",
  fish: "Fish are moving in the shallows.",
  frogs: "The frogs are sitting about in the damp.",
  rabbits: "The rabbits are out in the grass.",
};

/** Keeps the choice of what is seen apart from everything else that is hashed. */
const LOOK_SALT = 9133;

/** `count` of some things, chosen by a seed, in the order they were given. */
const some = <Thing>(
  things: readonly Thing[],
  count: number,
  seed: number
): Thing[] => {
  const random = createRandom(seed);
  const left = things.map((_thing, index) => index);
  const chosen: number[] = [];

  while (chosen.length < count && left.length > 0) {
    const [index] = left.splice(Math.floor(random() * left.length), 1);

    if (index !== undefined) {
      chosen.push(index);
    }
  }

  return chosen
    .toSorted((first, second) => first - second)
    .flatMap((index) => things[index] ?? []);
};

/** A few things as one list in words: "a, b and c". */
export const listed = (things: readonly string[]): string => {
  const last = things.at(-1) ?? "";

  return things.length < 2
    ? last
    : `${things.slice(0, -1).join(", ")} and ${last}`;
};

/** What the weather has left behind, if the last change was out of the rain. */
const leftBehind = (at: number, seed: number): string | null => {
  const wasRaining = weatherAt(at - WEATHER_SLOT_MS, seed) === "rain";

  return wasRaining && weatherAt(at, seed) !== "rain"
    ? "Everything is still wet from the rain."
    : null;
};

/** What the animals that live beside a place are doing at a time of day. */
const animalsSeen = (place: PlaceId, phase: DayPhase): string | null => {
  const animals = animalsAt(place);

  if (animals === null) {
    return null;
  }

  return SETTLES.has(animals) && AFTER_DARK.has(phase)
    ? `The ${animals} have gone to ground for the night.`
    : ABOUT[animals];
};

/** The sky and the weather as they are at a moment, and what they have left. */
export const skySeen = (at: number, seed: number): string[] => {
  const phase = dayPhase(at);
  const weather = weatherAt(at, seed);
  const clear = weather !== "rain";

  return [
    phase === "night" && clear
      ? `${LIGHT.night} The stars are out.`
      : LIGHT[phase],
    AIR[weather],
    leftBehind(at, seed),
  ].flatMap((line) => line ?? []);
};

/** A few of some things that stand somewhere, as one sentence. */
export const standingSeen = (
  standing: readonly string[],
  at: number,
  seed: number
): string => {
  const moment = hash32(Math.floor(at / SECOND), seed + LOOK_SALT);

  return `There is ${listed(some(standing, SEEN_AT_ONCE, moment))}.`;
};

/**
 * What Pikku sees on having a look round a place. It goes by when the look
 * began, so the same look is always told the same way, and a look at
 * another hour or in other weather is told differently.
 */
export const lookAround = (place: PlaceId, at: number, seed: number): string =>
  [
    standingSeen(STANDING[place], at, seed),
    ...skySeen(at, seed),
    animalsSeen(place, dayPhase(at)),
  ]
    .flatMap((line) => line ?? [])
    .join(" ");
