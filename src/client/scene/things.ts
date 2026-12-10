import type { Point } from "../../world/map.ts";

/**
 * The few spots on the reef that are kept for something small. What grows
 * keeps back from them.
 */

/** Where the fry gather, in three clouds close together. */
export const FRY_CLOUDS: readonly Point[] = [
  { x: 566, y: 372 },
  { x: 574, y: 366 },
  { x: 579, y: 375 },
];

/**
 * How far a point is from the nearest spot that is kept, in map units. What
 * grows keeps back from them.
 */
export const clearOfThings = (point: Point): number =>
  Math.min(
    ...FRY_CLOUDS.map((thing) =>
      Math.hypot(point.x - thing.x, point.y - thing.y)
    )
  );
