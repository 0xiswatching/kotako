import { areSettled } from "./daylight.ts";
import type { PlaceId } from "./map.ts";
import { PLACE_IDS } from "./map.ts";

/**
 * The other animals on the reef. They have no minds of their own and the
 * world never moves them: each lot keeps to its own corner, beside one of
 * the places, and Kotako can go and sit with them for the company. What they
 * are seen getting up to is in `sights.ts`.
 */

export const ANIMAL_KINDS = ["eels", "crabs", "shrimp", "fish"] as const;

export type AnimalKind = (typeof ANIMAL_KINDS)[number];

/**
 * Which animals live beside each place. Some places have none. The garden
 * eels stand in the sand at the Clam Garden, the hermit crabs keep to the
 * Wreck and the Den, the cleaner shrimp to the Warm Seep and the Mooring,
 * and the small silver fish school over the Shallows and off the Drop-off.
 * Nobody lives at the Pass: too much comes through it.
 */
const LIVING_AT: Readonly<Partial<Record<PlaceId, AnimalKind>>> = {
  clams: "eels",
  den: "crabs",
  dropoff: "fish",
  mooring: "shrimp",
  seep: "shrimp",
  shallows: "fish",
  wreck: "crabs",
};

/** The animals that live beside a place, or null if none do. */
export const animalsAt = (place: PlaceId): AnimalKind | null =>
  LIVING_AT[place] ?? null;

/** Every place that has animals living beside it. */
export const ANIMAL_PLACES: readonly PlaceId[] = PLACE_IDS.filter(
  (place) => animalsAt(place) !== null
);

/**
 * The animals that settle when the light goes: the eels draw down into
 * their burrows and the fish tuck in among the coral. The crabs and the
 * shrimp are up all night.
 */
const SLEEPERS: ReadonlySet<AnimalKind> = new Set(["eels", "fish"]);

/** Whether a kind of animal is one that sleeps the night through. */
export const isSleeper = (kind: AnimalKind): boolean => SLEEPERS.has(kind);

/** Whether a kind of animal has settled for the night at a moment. */
export const isAsleep = (kind: AnimalKind, at: number): boolean =>
  isSleeper(kind) && areSettled(at);
