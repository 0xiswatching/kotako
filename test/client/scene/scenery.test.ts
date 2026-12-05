import { describe, expect, it } from "vitest";

import {
  createGround,
  inlandOf,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import { SHED, SHOP } from "../../../src/client/scene/layout.ts";
import { TREES } from "../../../src/client/scene/planting.ts";
import { buildScenery } from "../../../src/client/scene/scenery.ts";
import { TRACK_LINES } from "../../../src/world/map.ts";

/** How close a tree's trunk may stand to a track, in map units. */
const CLEAR_OF_TRACK = 9;
/** A building keeps this far back from every track, in map units. */
const CLEAR_OF_WALLS = 4;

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
});

describe("what is built on the island", () => {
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
