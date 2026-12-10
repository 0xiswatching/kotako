import { describe, expect, it } from "bun:test";

import { ANEMONES_AT } from "../../../src/client/scene/anemones.ts";
import {
  createGround,
  inlandOf,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import { ANEMONE_FIELD, reachIn } from "../../../src/client/scene/island.ts";
import {
  LANDMARK_STANDS,
  SHED,
  CAFE,
} from "../../../src/client/scene/layout.ts";
import { lushAt } from "../../../src/client/scene/meadow.ts";
import { TREES, WILD_TREES } from "../../../src/client/scene/planting.ts";
import { buildScenery } from "../../../src/client/scene/scenery.ts";
import {
  STOPS,
  cameraFor,
  focusFor,
  offLine,
  offSight,
  offWays,
} from "../../../src/client/scene/sight.ts";
import { TRACK_LINES } from "../../../src/world/map.ts";
import type { Point } from "../../../src/world/map.ts";
import { yearOf } from "../../../src/world/year.ts";

/** How close a tree's trunk may stand to a track, in map units. */
const CLEAR_OF_TRACK = 9;

/** A building keeps this far back from every track, in map units. */
const CLEAR_OF_WALLS = 4;

/** How close a trunk may come to the camera's line of sight, in map units. */
const CLEAR_OF_SIGHT = 5;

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

  it("leaves the camera a clear sight of Kotako wherever Kotako stops", () => {
    const blocked = TREES.filter((tree) => offSight(tree) < CLEAR_OF_SIGHT);

    expect(blocked).toStrictEqual([]);
  });

  it("has no anemone between the camera and Kotako at the anemone field", () => {
    const stand = LANDMARK_STANDS.anemones;
    const camera = cameraFor(stand);

    const between = ANEMONES_AT.filter(
      (tree) => offLine(tree, camera, stand.at) < CLEAR_OF_SIGHT * 2
    );

    expect(between).toStrictEqual([]);
  });

  it("grows nothing as big as a tree on the ways out to the landmarks", () => {
    const onTheWay = TREES.filter((tree) => offWays(tree) < CLEAR_OF_TRACK);

    expect(onTheWay).toStrictEqual([]);
  });

  it("grows trees of every kind, and many of them", () => {
    const kinds = new Set(TREES.map((tree) => tree.kind));

    expect(TREES.length).toBeGreaterThan(90);
    expect([...kinds].toSorted()).toStrictEqual([
      "cypress",
      "olive",
      "pine",
      "tea-tree",
    ]);
  });
});

describe("where the camera looks", () => {
  it("looks a little ahead of Kotako, from off to one side", () => {
    const [stop] = STOPS;
    const focus = stop && focusFor(stop);
    const camera = stop && cameraFor(stop);

    const lead =
      stop && focus && Math.hypot(focus.x - stop.at.x, focus.y - stop.at.y);

    const back =
      camera && focus && Math.hypot(camera.x - focus.x, camera.y - focus.y);

    expect(lead).toBeCloseTo(6.5, 1);
    expect(back).toBeGreaterThan(30);
  });

  it("counts what stands between it and Kotako as in the way", () => {
    const [stop] = STOPS;
    const camera = stop && cameraFor(stop);
    const focus = stop && focusFor(stop);

    const between = camera &&
      focus && { x: (camera.x + focus.x) / 2, y: (camera.y + focus.y) / 2 };

    expect(between && offSight(between)).toBeLessThan(0);
    expect(offSight({ x: 20, y: 20 })).toBeGreaterThan(50);
  });
});

describe("what is built on the island", () => {
  it("leaves the camera outside, wherever Kotako stops", () => {
    const indoors = STOPS.map((stop) => cameraFor(stop)).filter(
      (camera) => isInside(SHED, camera) || isInside(CAFE, camera)
    );

    expect(indoors).toStrictEqual([]);
  });

  it("keeps the tracks out of the buildings", () => {
    const inside = [SHED, CAFE].flatMap((building) =>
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

  // Building the whole island is the slowest thing the tests do: a second or
  // two alone, and more than the usual five when the machine is busy.
  it(
    "builds the scenery, with the one lamp, on the buoy's panel",
    { timeout: 30_000 },
    () => {
      const scenery = buildScenery(createGround(), yearOf(0));
      const corners = scenery.solid.getAttribute("position").count;

      expect(corners % 3).toBe(0);
      expect(corners).toBeGreaterThan(20_000);
      expect(scenery.glass.getAttribute("position").count).toBeGreaterThan(0);
      expect(scenery.lamps).toHaveLength(1);
    }
  );

  it("knows how far each corner of what grows may move in the wind", () => {
    const { growing, rooted } = buildScenery(createGround(), yearOf(6));
    const corners = growing.getAttribute("position").count;

    expect(growing.getAttribute("sway").count).toBe(corners);
    expect(rooted % 3).toBe(0);
    expect(rooted).toBeGreaterThan(0);
    expect(rooted).toBeLessThan(corners);
  });
});

describe("the anemone field", () => {
  it("is a dozen anemones, each with room about it", () => {
    const others = [...TREES, ...ANEMONES_AT];

    const nearest = ANEMONES_AT.map((anemone) =>
      Math.min(
        ...others.flatMap((other) =>
          other === anemone
            ? []
            : [Math.hypot(other.x - anemone.x, other.y - anemone.y)]
        )
      )
    );

    expect(ANEMONES_AT).toHaveLength(12);
    expect(Math.min(...nearest)).toBeGreaterThan(15);
  });

  it("stands in thick sea grass, with no wild coral among its rows", () => {
    const thin = ANEMONES_AT.filter((anemone) => lushAt(anemone) < 0.9);

    const among = WILD_TREES.filter(
      (tree) => reachIn(ANEMONE_FIELD, tree) < 1.2
    );

    expect(thin).toStrictEqual([]);
    expect(among).toStrictEqual([]);
  });

  it("is out of the way of every track", () => {
    const near = ANEMONES_AT.filter(
      (thing) => nearestOnTracks(thing).distance < 40
    );

    expect(near).toStrictEqual([]);
  });
});
