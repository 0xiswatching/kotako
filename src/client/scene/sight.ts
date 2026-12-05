import type { Point } from "../../world/map.ts";
import { PLACES, PLACE_IDS } from "../../world/map.ts";
import { USUAL, sideAt } from "./camera.ts";
import { METRES_PER_UNIT } from "./island.ts";
import { OUTLOOK, SPOTS } from "./layout.ts";
import type { Stand } from "./layout.ts";

/**
 * What the camera must be able to see. Wherever Pikku stops, the camera
 * stands off to one side and looks across at Pikku; nothing tall may grow
 * in between. Whatever plants the island asks here first.
 */

/** Everywhere Pikku stops: at each place, and at the spot for each thing. */
export const STOPS: readonly Stand[] = [
  ...PLACE_IDS.map((id) => ({ at: PLACES[id], facing: OUTLOOK[id] })),
  ...Object.values(SPOTS),
];

/** Where the camera stands, left alone, to look at Pikku at a stop. */
export const cameraFor = (stop: Stand): Point => {
  const heading = Math.atan2(
    stop.facing.y - stop.at.y,
    stop.facing.x - stop.at.x
  );
  const side = sideAt(stop.at, heading, false);
  const back = USUAL / METRES_PER_UNIT;
  return {
    x: stop.at.x + Math.cos(side) * back,
    y: stop.at.y + Math.sin(side) * back,
  };
};

/** How far a point is from the straight line between two others. */
export const offLine = (point: Point, from: Point, to: Point): number => {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const along = Math.max(
    0,
    Math.min(
      1,
      ((point.x - from.x) * (to.x - from.x) +
        (point.y - from.y) * (to.y - from.y)) /
        (length * length)
    )
  );
  return Math.hypot(
    point.x - (from.x + (to.x - from.x) * along),
    point.y - (from.y + (to.y - from.y) * along)
  );
};

const SIGHTS: readonly (readonly [Point, Point])[] = STOPS.map((stop) => [
  stop.at,
  cameraFor(stop),
]);

/**
 * How near a point comes to any line of sight, in map units: the least of
 * its distances from the lines between Pikku and the camera at each stop.
 */
export const offSight = (point: Point): number => {
  let least = Number.POSITIVE_INFINITY;
  for (const [from, to] of SIGHTS) {
    least = Math.min(least, offLine(point, from, to));
  }
  return least;
};
