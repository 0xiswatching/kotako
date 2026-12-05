import { describe, expect, it } from "vitest";

import {
  FERRY_BERTH,
  LAMPS,
  SHORE,
  WAVES,
} from "../../src/client/map/scenery.ts";
import { SPOTS } from "../../src/client/map/staging.ts";
import { distanceToLine, isInside } from "../../src/client/scene/shapes.ts";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  PLACES,
  PLACE_IDS,
  TRACK_LINES,
} from "../../src/world/map.ts";

/** How far in from the shore the tracks should keep, to stay off the water. */
const TRACK_MARGIN = 12;

describe("the island's shape", () => {
  it("has every place on dry land", () => {
    const ashore = PLACE_IDS.filter((id) => isInside(SHORE, PLACES[id]));

    expect(ashore).toStrictEqual([...PLACE_IDS]);
  });

  it("keeps every track on land, clear of the water", () => {
    const wet = TRACK_LINES.flatMap((track) =>
      track.points.filter(
        (point) =>
          !isInside(SHORE, point) ||
          distanceToLine(SHORE, point, true) < TRACK_MARGIN
      )
    );

    expect(wet).toStrictEqual([]);
  });

  it("fits on the map", () => {
    const off = SHORE.filter(
      (point) =>
        point.x < 0 ||
        point.x > MAP_WIDTH ||
        point.y < 0 ||
        point.y > MAP_HEIGHT
    );

    expect(off).toStrictEqual([]);
  });
});

describe("what is at sea", () => {
  it("puts Pikku in the water to paddle and out on the jetty for the ferry", () => {
    expect(isInside(SHORE, SPOTS.paddle ?? PLACES.cove)).toBeFalsy();
    expect(isInside(SHORE, SPOTS.greet ?? PLACES.jetty)).toBeFalsy();
  });

  it("ties the ferry up off the shore, on the map", () => {
    expect(isInside(SHORE, FERRY_BERTH)).toBeFalsy();
    expect(FERRY_BERTH.x).toBeLessThan(MAP_WIDTH);
    expect(FERRY_BERTH.y).toBeLessThan(MAP_HEIGHT);
  });

  it("keeps the waves out at sea", () => {
    expect(WAVES.length).toBeGreaterThan(10);
    expect(WAVES.filter((wave) => isInside(SHORE, wave))).toStrictEqual([]);
  });

  it("stands a lantern at the end of the jetty", () => {
    const lantern = LAMPS.at(-1);

    expect(isInside(SHORE, lantern ?? PLACES.jetty)).toBeFalsy();
  });
});
