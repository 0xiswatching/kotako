import type { PlaceId, Point } from "./map.ts";
import { PLACES, WALK_SPEED, isPlaceId, lineLength, routeLine } from "./map.ts";
import { belowFor, tideAt } from "./tide.ts";

/**
 * The landmarks: things that stand on the reef away from the tracks. No
 * track leads to one and none is for anything. Each is a short way over
 * open reef from one of the places, and Kotako knows of none of them until
 * a wander off the track from that place comes across it.
 *
 * One of them is the top of the reef, which the sea is over for most of the
 * day. It is only pools while the tide is low, and can only be come across,
 * or gone back out to, then: Kotako crawls out over the wet rock, as an
 * octopus will.
 */

export const LANDMARK_IDS = [
  "anemones",
  "vents",
  "fan",
  "anchor",
  "coral",
  "arch",
  "pools",
] as const;

export type LandmarkId = (typeof LANDMARK_IDS)[number];

const KNOWN_LANDMARKS = new Set<string>(LANDMARK_IDS);

/** Whether a word is the id of a landmark. */
export const isLandmarkId = (value: string): value is LandmarkId =>
  KNOWN_LANDMARKS.has(value);

/** A landmark. Its point on the map is where Kotako stops at it. */
export interface Landmark extends Point {
  id: LandmarkId;
  name: string;
  /** What it is, in a sentence, as Kotako is told on first coming across it. */
  blurb: string;
  /** The place it is a wander from. */
  near: PlaceId;
  /** Points the way out to it bends through, from the place. */
  via: readonly Point[];
  /**
   * How low the tide has to be for it to be out of the sea, from -1 to 1,
   * where the sea covers it at all.
   */
  uncoveredBelow?: number;
  /** What is seen of it from its place while it is out of the sea. */
  showing?: string;
}

/**
 * How low the tide has to be to leave the tide pools out of the sea. The
 * smallest tides only just get there, and the biggest leave them out for
 * some hours.
 */
const POOLS_BELOW = -0.6;

export const LANDMARKS: Readonly<Record<LandmarkId, Landmark>> = {
  anchor: {
    blurb:
      "An old anchor, lying on its side in the sand and grown over with weed and barnacles.",
    id: "anchor",
    name: "the old anchor",
    near: "shallows",
    via: [],
    x: 252,
    y: 558,
  },
  anemones: {
    blurb:
      "A field of anemones: a shelf of rock covered in them, all leaning the same way with the water.",
    id: "anemones",
    name: "the anemone field",
    near: "clams",
    via: [],
    x: 392,
    y: 284,
  },
  arch: {
    blurb:
      "A stone arch: the reef is worn right through here, and has left a doorway of rock with open water on both sides.",
    id: "arch",
    name: "the stone arch",
    near: "pass",
    via: [],
    x: 870.5,
    y: 523.5,
  },
  coral: {
    blurb:
      "A brain coral: one round boulder of coral, with grooves wandering all over it and never crossing.",
    id: "coral",
    name: "the brain coral",
    near: "den",
    via: [],
    x: 277,
    y: 285,
  },
  fan: {
    blurb:
      "A great sea fan: one flat fan of red lace, standing out from the lip of the drop and leaning with the current.",
    id: "fan",
    name: "the great sea fan",
    near: "dropoff",
    // Round the north side of the ledge, and not over it.
    via: [{ x: 608, y: 100 }],
    x: 626,
    y: 93,
  },
  pools: {
    blurb:
      "Tide pools: the top of the reef, out of the sea, with water left behind in the hollows of it. The sea is over them unless the tide is well out.",
    id: "pools",
    name: "the tide pools",
    near: "shallows",
    showing: "The top of the reef is out of the water near by, wet and dark.",
    uncoveredBelow: POOLS_BELOW,
    via: [],
    x: 320,
    y: 582,
  },
  vents: {
    blurb:
      "The bubble vents: cracks in the sand where threads of warm bubbles come up and wobble all the way to the top.",
    id: "vents",
    name: "the bubble vents",
    near: "seep",
    via: [],
    x: 552,
    y: 369,
  },
};

/** Whether the sea is ever over a landmark. */
export const isTidal = (id: LandmarkId): boolean =>
  LANDMARKS[id].uncoveredBelow !== undefined;

/**
 * The landmarks that are a wander from a place. Most places have one or
 * none. Where the sea covers one of them, it comes first: it is the one
 * there is not always the chance to go to.
 */
export const landmarksNear = (place: PlaceId): LandmarkId[] =>
  LANDMARK_IDS.filter((id) => LANDMARKS[id].near === place).toSorted(
    (one, other) => Number(isTidal(other)) - Number(isTidal(one))
  );

/** Whether a landmark is out of the sea at a moment. Most always are. */
export const isUncovered = (
  id: LandmarkId,
  at: number,
  seed: number
): boolean => {
  const below = LANDMARKS[id].uncoveredBelow;

  return below === undefined || tideAt(at, seed).level < below;
};

/**
 * How long a landmark the sea covers stays out of it from a moment on, in
 * milliseconds: 0 while it is under the water.
 */
export const dryFor = (id: LandmarkId, at: number, seed: number): number =>
  belowFor(at, seed, LANDMARKS[id].uncoveredBelow ?? Number.NEGATIVE_INFINITY);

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

/** The line Kotako walks along on a walk, as map points. */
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
