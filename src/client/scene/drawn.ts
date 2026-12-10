import type { PlaceId } from "../../world/map.ts";
import { PLACE_IDS } from "../../world/map.ts";

/**
 * Where the picture still goes by the names of the island Kotako's world was
 * forked from.
 *
 * The picture is a reef now, as the world is: hermit crabs, garden eels,
 * cleaner shrimp and silver fish live on it. What draws them was the
 * island's, though, and kept the island's names when it was given the
 * reef's animals to draw: its `rabbits` are the hermit crabs, its `frogs`
 * the garden eels and its `birds` the cleaner shrimp. This file says which
 * is which. It is the picture's alone: nothing the mind is told comes from
 * here. The year is drawn as the reef keeps it (`world/year.ts`), with no
 * other names for it.
 */

/** The animals the picture draws, by the names it has for them. */
export const DRAWN_KINDS = ["rabbits", "frogs", "birds", "fish"] as const;

export type Drawn = (typeof DRAWN_KINDS)[number];

/** Which of them is drawn beside each place. Some places have none. */
const DRAWN_AT: Readonly<Partial<Record<PlaceId, Drawn>>> = {
  clams: "frogs",
  den: "rabbits",
  dropoff: "fish",
  mooring: "birds",
  seep: "birds",
  shallows: "fish",
  wreck: "rabbits",
};

/** The animals drawn beside a place, or null if none are. */
export const drawnAt = (place: PlaceId): Drawn | null =>
  DRAWN_AT[place] ?? null;

/** Every place that has animals drawn beside it. */
export const DRAWN_PLACES: readonly PlaceId[] = PLACE_IDS.filter(
  (place) => drawnAt(place) !== null
);

/**
 * The ones the picture settles for the night: the eels, which draw down into
 * their burrows, and the fish. The crabs and the shrimp it keeps up.
 */
const SETTLERS: ReadonlySet<Drawn> = new Set(["frogs", "fish"]);

/** Whether the picture settles a kind of animal for the night. */
export const settlesAtNight = (kind: Drawn): boolean => SETTLERS.has(kind);
