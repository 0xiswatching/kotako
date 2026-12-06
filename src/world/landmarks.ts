import type { PlaceId, Point } from "./map.ts";
import { PLACES, WALK_SPEED, isPlaceId, lineLength, routeLine } from "./map.ts";

/**
 * The landmarks: things that stand on the island away from the tracks. No
 * track leads to one and none is for anything. Each is a short walk over
 * open ground from one of the places, and Pikku knows of none of them until
 * a wander off the track from that place comes across it.
 */

export const LANDMARK_IDS = [
  "orchard",
  "hives",
  "cairn",
  "boat",
  "wall",
  "bench",
] as const;

export type LandmarkId = (typeof LANDMARK_IDS)[number];

const KNOWN_LANDMARKS = new Set<string>(LANDMARK_IDS);

/** Whether a word is the id of a landmark. */
export const isLandmarkId = (value: string): value is LandmarkId =>
  KNOWN_LANDMARKS.has(value);

/** A landmark. Its point on the map is where Pikku stands at it. */
export interface Landmark extends Point {
  id: LandmarkId;
  name: string;
  /** What it is, in a sentence, as Pikku is told on first coming across it. */
  blurb: string;
  /** The place it is a wander from. */
  near: PlaceId;
  /** Points the way out to it bends through, from the place. */
  via: readonly Point[];
}

export const LANDMARKS: Readonly<Record<LandmarkId, Landmark>> = {
  bench: {
    blurb: "A bench above the shore, on its own, looking out to sea.",
    id: "bench",
    name: "the bench above the shore",
    near: "jetty",
    via: [],
    x: 870.5,
    y: 523.5,
  },
  boat: {
    blurb: "An old blue boat, pulled up on the sand and left there.",
    id: "boat",
    name: "the beached boat",
    near: "cove",
    via: [],
    x: 252,
    y: 558,
  },
  cairn: {
    blurb: "A cairn: stones piled one on another, at the top of the hill.",
    id: "cairn",
    name: "the cairn",
    near: "lookout",
    // Round the north side of the flag, and not through it.
    via: [{ x: 608, y: 100 }],
    x: 626,
    y: 93,
  },
  hives: {
    blurb: "Three beehives, standing together in the grass.",
    id: "hives",
    name: "the beehives",
    near: "soak",
    via: [],
    x: 552,
    y: 369,
  },
  orchard: {
    blurb:
      "An old orchard: orange trees in rows, and what was left among them when the picking stopped.",
    id: "orchard",
    name: "the old orchard",
    near: "patch",
    via: [],
    x: 392,
    y: 284,
  },
  wall: {
    blurb: "A run of old stone wall, standing by itself in the grass.",
    id: "wall",
    name: "the old wall",
    near: "hollow",
    via: [],
    x: 277,
    y: 285,
  },
};

/** The landmark that is a wander from a place, or null if none is. */
export const landmarkNear = (place: PlaceId): LandmarkId | null =>
  LANDMARK_IDS.find((id) => LANDMARKS[id].near === place) ?? null;

/** The way out to a landmark from its place, as map points. */
export const wayOut = (id: LandmarkId): Point[] => {
  const landmark = LANDMARKS[id];

  return [PLACES[landmark.near], ...landmark.via, landmark];
};

/** A walk: the places it passes through, and any landmark at either end. */
export interface Walk {
  /** Every place passed through, first to last. */
  route?: readonly PlaceId[];
  /** The landmark it sets out from, off the track from the first place. */
  leaving?: LandmarkId;
  /** The landmark it ends at, off the track from the last place. */
  landmark?: LandmarkId;
}

/** The line Pikku walks along on a walk, as map points. */
export const walkLine = (walk: Walk): Point[] => {
  const back =
    walk.leaving === undefined
      ? []
      : wayOut(walk.leaving).toReversed().slice(0, -1);

  const out = walk.landmark === undefined ? [] : wayOut(walk.landmark).slice(1);

  return [...back, ...routeLine(walk.route ?? []), ...out];
};

const MS_PER_SECOND = 1000;

/** How long a walk takes, in milliseconds. */
export const walkDuration = (walk: Walk): number =>
  Math.round((lineLength(walkLine(walk)) / WALK_SPEED) * MS_PER_SECOND);

/** The name of a place or a landmark, by its id. Anything else is itself. */
export const nameOf = (id: string): string => {
  if (isLandmarkId(id)) {
    return LANDMARKS[id].name;
  }

  return isPlaceId(id) ? PLACES[id].name : id;
};
