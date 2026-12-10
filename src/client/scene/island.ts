import type { Point } from "../../world/map.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../world/map.ts";
import { roundedLoop } from "./shapes.ts";

/**
 * The lie of the land: where the shore runs and where the island's features
 * sit, as points on the world's flat map. The world itself knows only the
 * places and the tracks; everything here is how the island looks.
 */

/** How many metres one unit of the map is. Kotako ambles at 0.8 m a second. */
export const METRES_PER_UNIT = 0.2;

/** A spot on the ground, in metres: x runs east and z runs south. */
export interface Spot {
  x: number;
  z: number;
}

/** A point on the map as a spot on the ground. The map's middle is 0, 0. */
export const toGround = (point: Point): Spot => ({
  x: (point.x - MAP_WIDTH / 2) * METRES_PER_UNIT,
  z: (point.y - MAP_HEIGHT / 2) * METRES_PER_UNIT,
});

/** A spot on the ground as a point on the map. */
export const toMap = (x: number, z: number): Point => ({
  x: x / METRES_PER_UNIT + MAP_WIDTH / 2,
  y: z / METRES_PER_UNIT + MAP_HEIGHT / 2,
});

/** The corners the shoreline is rounded off inside, going clockwise. */
const SHORE_CORNERS: readonly Point[] = [
  { x: 140, y: 195 },
  { x: 275, y: 118 },
  { x: 415, y: 92 },
  { x: 525, y: 36 },
  { x: 655, y: 38 },
  { x: 770, y: 100 },
  { x: 850, y: 215 },
  { x: 884, y: 345 },
  { x: 904, y: 470 },
  { x: 896, y: 578 },
  { x: 806, y: 632 },
  { x: 640, y: 646 },
  { x: 482, y: 644 },
  { x: 396, y: 630 },
  { x: 352, y: 584 },
  { x: 300, y: 568 },
  { x: 248, y: 584 },
  { x: 204, y: 630 },
  { x: 136, y: 596 },
  { x: 94, y: 470 },
  { x: 88, y: 345 },
  { x: 102, y: 255 },
];

/** Where the land meets the sea. */
export const SHORE: readonly Point[] = roundedLoop(SHORE_CORNERS);

export interface Oval extends Point {
  radiusX: number;
  radiusY: number;
}

/** The hill the Drop-off stands on. */
export const HILL: Oval = { radiusX: 150, radiusY: 96, x: 590, y: 132 };

/** The freshwater pool at the Warm Seep. */
export const POOL: Oval = { radiusX: 33, radiusY: 18, x: 512, y: 424 };

/** The bed of leaves at the Clam Garden. */
export const PATCH: Oval = { radiusX: 36, radiusY: 18, x: 372, y: 188 };

/** The clear ground in the Den that Kotako's bed lies on. */
export const BED: Oval = { radiusX: 21, radiusY: 10, x: 198, y: 297 };

/**
 * The anemone field, west of the middle of the reef: the anemones stand in
 * it in rows, and the sea grass under them is kept thick.
 */
export const ANEMONE_FIELD: Oval = { radiusX: 46, radiusY: 54, x: 382, y: 336 };

/** The sand of the Shallows, which runs down into the water with no step. */
export const COVE: Oval = { radiusX: 84, radiusY: 44, x: 300, y: 540 };

/**
 * The spur at the Pass: a long ledge of the reef's own rock, worn flat on
 * top, that runs out from the wall into the gap. This is where it leaves
 * the reef, and the way it heads out.
 */
const SPUR_FROM: Point = { x: 862, y: 578 };
const SPUR_ANGLE = Math.atan2(35, 34);

export const SPUR = {
  /** The angle it heads out at, on the map. */
  angle: SPUR_ANGLE,
  /** How high its flat top is, in metres. */
  top: 0.62,
  halfWidth: 8,
  length: 96,
  /** How far along its top starts, where the reef is as high as it is. */
  start: 6,
} as const;

/** A point given along and across the spur, as a point on the map. */
export const onSpur = (along: number, across: number): Point => ({
  x: SPUR_FROM.x + along * Math.cos(SPUR_ANGLE) - across * Math.sin(SPUR_ANGLE),
  y: SPUR_FROM.y + along * Math.sin(SPUR_ANGLE) + across * Math.cos(SPUR_ANGLE),
});

/** A place on the spur: how far out from the shore, and how far to one side. */
export interface SpurSpot {
  along: number;
  across: number;
}

/** How far along and across the spur a point on the map is. */
export const alongSpur = (point: Point): SpurSpot => {
  const dx = point.x - SPUR_FROM.x;
  const dy = point.y - SPUR_FROM.y;

  return {
    across: -dx * Math.sin(SPUR_ANGLE) + dy * Math.cos(SPUR_ANGLE),
    along: dx * Math.cos(SPUR_ANGLE) + dy * Math.sin(SPUR_ANGLE),
  };
};

/** Whether a point on the map is on the flat top of the spur. */
export const isOnSpur = (point: Point): boolean => {
  const { along, across } = alongSpur(point);

  return (
    along >= SPUR.start &&
    along <= SPUR.length &&
    Math.abs(across) <= SPUR.halfWidth
  );
};

/** How far out from an oval's middle a point is: 1 is on its edge. */
export const reachIn = (oval: Oval, point: Point): number =>
  Math.hypot(
    (point.x - oval.x) / oval.radiusX,
    (point.y - oval.y) / oval.radiusY
  );
