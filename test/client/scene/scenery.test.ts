import { describe, expect, it } from "vitest";

import { USUAL, sideAt } from "../../../src/client/scene/camera.ts";
import {
  createGround,
  inlandOf,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import { METRES_PER_UNIT } from "../../../src/client/scene/island.ts";
import {
  OUTLOOK,
  SHED,
  SHOP,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import type { Stand } from "../../../src/client/scene/layout.ts";
import { TREES } from "../../../src/client/scene/planting.ts";
import { buildScenery } from "../../../src/client/scene/scenery.ts";
import { PLACES, PLACE_IDS, TRACK_LINES } from "../../../src/world/map.ts";
import type { Point } from "../../../src/world/map.ts";

/** How close a tree's trunk may stand to a track, in map units. */
const CLEAR_OF_TRACK = 9;
/** A building keeps this far back from every track, in map units. */
const CLEAR_OF_WALLS = 4;
/** How close a trunk may come to the camera's line of sight, in map units. */
const CLEAR_OF_SIGHT = 5;

/** Everywhere Pikku stops: at each place, and at the spot for each thing. */
const STOPS: readonly Stand[] = [
  ...PLACE_IDS.map((id) => ({ at: PLACES[id], facing: OUTLOOK[id] })),
  ...Object.values(SPOTS),
];

/** Where the camera stands, left alone, to look at Pikku at a stop. */
const cameraFor = (stop: Stand): Point => {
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
const offLine = (point: Point, from: Point, to: Point): number => {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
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

const isInside = (
  building: { at: Point; front: Point; width: number; depth: number },
  point: Point
): boolean => {
  const dx = point.x - building.at.x;
  const dy = point.y - building.at.y;
  const forward = dx * building.front.x + dy * building.front.y;
  const across = -dx * building.front.y + dy * building.front.x;
  return (
    Math.abs(forward) < building.depth / 2 &&
    Math.abs(across) < building.width / 2
  );
};

describe("what grows on the island", () => {
  it("stands every tree on dry land", () => {
    const wet = TREES.filter((tree) => inlandOf(tree) < 8);

    expect(wet).toStrictEqual([]);
  });

  it("keeps every tree off the tracks", () => {
    const inTheWay = TREES.filter(
      (tree) => nearestOnTracks(tree).distance < CLEAR_OF_TRACK
    );

    expect(inTheWay).toStrictEqual([]);
  });

  it("leaves the camera a clear sight of Pikku wherever Pikku stops", () => {
    const blocked = STOPS.flatMap((stop) =>
      TREES.filter(
        (tree) => offLine(tree, stop.at, cameraFor(stop)) < CLEAR_OF_SIGHT
      )
    );

    expect(blocked).toStrictEqual([]);
  });
});

describe("what is built on the island", () => {
  it("leaves the camera outside, wherever Pikku stops", () => {
    const indoors = STOPS.map((stop) => cameraFor(stop)).filter(
      (camera) => isInside(SHED, camera) || isInside(SHOP, camera)
    );

    expect(indoors).toStrictEqual([]);
  });

  it("keeps the tracks out of the buildings", () => {
    const inside = [SHED, SHOP].flatMap((building) =>
      TRACK_LINES.flatMap((track) =>
        track.points.filter((point) => {
          const dx = point.x - building.at.x;
          const dy = point.y - building.at.y;
          const forward = dx * building.front.x + dy * building.front.y;
          const across = -dx * building.front.y + dy * building.front.x;
          return (
            Math.abs(forward) < building.depth / 2 + CLEAR_OF_WALLS &&
            Math.abs(across) < building.width / 2 + CLEAR_OF_WALLS
          );
        })
      )
    );

    expect(inside).toStrictEqual([]);
  });

  it("builds the scenery, with a lamp at each place that has one", () => {
    const scenery = buildScenery(createGround());
    const corners = scenery.solid.getAttribute("position").count;

    expect(corners % 3).toBe(0);
    expect(corners).toBeGreaterThan(20_000);
    expect(scenery.glass.getAttribute("position").count).toBeGreaterThan(0);
    expect(scenery.lamps).toHaveLength(4);
  });
});
