import { describe, expect, it } from "vitest";

import {
  LANDMARKS,
  LANDMARK_IDS,
  landmarkNear,
  nameOf,
  walkDuration,
  walkLine,
  wayOut,
} from "../../src/world/landmarks.ts";
import {
  PLACES,
  PLACE_IDS,
  TRACK_LINES,
  findRoute,
  routeDuration,
} from "../../src/world/map.ts";
import type { Point } from "../../src/world/map.ts";

const SECONDS = 1000;

/** How far a point is from a piece of line between two others. */
const offPiece = (point: Point, from: Point, to: Point): number => {
  const along = Math.max(
    0,
    Math.min(
      1,
      ((point.x - from.x) * (to.x - from.x) +
        (point.y - from.y) * (to.y - from.y)) /
        ((to.x - from.x) ** 2 + (to.y - from.y) ** 2 || 1)
    )
  );

  return Math.hypot(
    point.x - (from.x + (to.x - from.x) * along),
    point.y - (from.y + (to.y - from.y) * along)
  );
};

/** How far a point is from the nearest track. */
const offTracks = (point: Point): number =>
  Math.min(
    ...TRACK_LINES.flatMap(({ points }) =>
      points.flatMap((from, index) => {
        const to = points[index + 1];

        return to ? [offPiece(point, from, to)] : [];
      })
    )
  );

describe("the landmarks", () => {
  it("stand off the tracks, each a short walk from one place", () => {
    for (const id of LANDMARK_IDS) {
      const seconds = walkDuration({
        landmark: id,
        route: [LANDMARKS[id].near],
      });

      expect(offTracks(LANDMARKS[id])).toBeGreaterThan(8);
      expect(seconds).toBeGreaterThan(8 * SECONDS);
      expect(seconds).toBeLessThan(60 * SECONDS);
    }
  });

  it("are one to a place at most, with none at the Shed or the Cafe", () => {
    const near = PLACE_IDS.map((place) => landmarkNear(place));
    const some = near.filter((id) => id !== null);

    expect(new Set(some).size).toBe(LANDMARK_IDS.length);
    expect(landmarkNear("patch")).toBe("orchard");
    expect(landmarkNear("shed")).toBeNull();
    expect(landmarkNear("cafe")).toBeNull();
  });

  it("are named, and say what they are in a sentence", () => {
    for (const id of LANDMARK_IDS) {
      expect(LANDMARKS[id].id).toBe(id);
      expect(LANDMARKS[id].name).toMatch(/^the /u);
      expect(LANDMARKS[id].blurb).toMatch(/^[A-Z].+\.$/u);
    }
  });
});

describe("walking to and from a landmark", () => {
  it("goes out from the place and comes back the same way", () => {
    const out = walkLine({ landmark: "cairn", route: ["lookout"] });
    const back = walkLine({ leaving: "cairn", route: ["lookout"] });

    expect(out).toStrictEqual(wayOut("cairn"));
    expect(out.at(0)).toStrictEqual(PLACES.lookout);
    expect(out.at(-1)).toStrictEqual(LANDMARKS.cairn);
    expect(back).toStrictEqual(out.toReversed());
  });

  it("goes back by way of the place to get anywhere else", () => {
    const route = findRoute("patch", "hollow");
    const line = walkLine({ leaving: "orchard", route });
    const spur = walkDuration({ landmark: "orchard", route: ["patch"] });

    expect(line.at(0)).toStrictEqual(LANDMARKS.orchard);
    expect(line).toContainEqual(PLACES.patch);
    expect(line.at(-1)).toStrictEqual(PLACES.hollow);
    expect(walkDuration({ leaving: "orchard", route })).toBeCloseTo(
      routeDuration(route) + spur,
      -1
    );
  });

  it("takes as long as a walk between places when no landmark is in it", () => {
    const route = findRoute("jetty", "lookout");

    expect(walkDuration({ route })).toBe(routeDuration(route));
    expect(walkLine({})).toStrictEqual([]);
  });
});

describe("naming where Pikku was", () => {
  it("names a place or a landmark by its id, and leaves anything else", () => {
    expect(nameOf("patch")).toBe(PLACES.patch.name);
    expect(nameOf("orchard")).toBe("the old orchard");
    expect(nameOf("nowhere")).toBe("nowhere");
  });
});
