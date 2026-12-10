import { describe, expect, it } from "bun:test";

import { Box3 } from "three";

import { BED_AT } from "../../../src/client/scene/bed.ts";
import {
  createGround,
  inlandOf,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import {
  METRES_PER_UNIT,
  PATCH,
  isOnSpur,
  reachIn,
  toGround,
} from "../../../src/client/scene/island.ts";
import { createKotako } from "../../../src/client/scene/kotako.ts";
import {
  CAFE,
  CAFE_TABLE_AT,
  COVERS,
  EAVES,
  ROOFS,
  SEATS,
  SHED,
  SHELTER,
  SPOTS,
  TARP,
  clearOf,
  fromBuilding,
} from "../../../src/client/scene/layout.ts";
import { lushAt } from "../../../src/client/scene/meadow.ts";
import { TREES } from "../../../src/client/scene/planting.ts";
import { PLACES, PLACE_IDS } from "../../../src/world/map.ts";
import type { Point } from "../../../src/world/map.ts";

const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Whether a point on the map has something of the reef over it. */
const isUnderRoof = (point: Point): boolean =>
  ROOFS.some((roof) => clearOf(roof, point) < EAVES);

/** How far Kotako reaches behind and ahead of where it sits, in metres. */
const satDown = () => {
  const kotako = createKotako();
  const frame = 1 / 60;

  // Long enough for Kotako to have settled down onto its rump.
  for (let step = 0; step < 600; step += 1) {
    kotako.update(
      { kind: "waiting", slope: 0, stance: "sat" },
      step * frame,
      frame
    );
  }

  kotako.group.updateMatrixWorld(true);
  const room = new Box3().setFromObject(kotako.group, true);

  return { ahead: room.max.x, behind: -room.min.x };
};

describe("where Kotako sits down at each place", () => {
  it("is on dry ground, or out on the spur, and off every track", () => {
    const wet = PLACE_IDS.filter(
      (id) => inlandOf(SEATS[id].at) < 2 && !isOnSpur(SEATS[id].at)
    );

    const inTheRoad = PLACE_IDS.filter(
      (id) => nearestOnTracks(SEATS[id].at).distance < 12
    );

    expect(wet).toStrictEqual([]);
    expect(isOnSpur(SEATS.pass.at)).toBeTruthy();
    expect(inTheRoad).toStrictEqual([]);
  });

  it("is a short walk from the place, and not on top of what is done there", () => {
    const far = PLACE_IDS.filter((id) => apart(SEATS[id].at, PLACES[id]) > 65);

    const crowded = PLACE_IDS.filter((id) =>
      Object.entries(SPOTS).some(
        ([kind, spot]) =>
          kind !== "nap" &&
          kind !== "sleeping" &&
          apart(SEATS[id].at, spot.at) < 6
      )
    );

    expect(far).toStrictEqual([]);
    expect(crowded).toStrictEqual([]);
  });

  it("is at the Mooring's table, out the front, facing it", () => {
    const seat = SEATS.mooring;

    const out =
      (seat.at.x - CAFE.at.x) * CAFE.front.x +
      (seat.at.y - CAFE.at.y) * CAFE.front.y;

    expect(apart(seat.at, CAFE_TABLE_AT)).toBeGreaterThan(3.5);
    expect(apart(seat.at, CAFE_TABLE_AT)).toBeLessThan(6);
    expect(seat.facing).toStrictEqual(CAFE_TABLE_AT);
    expect(out).toBeGreaterThan(CAFE.depth / 2 + 4);
    expect(clearOf(CAFE, seat.at)).toBeLessThan(10);
  });

  it("is in front of the bed in the Den, and at the edge of the sand at the Clam Garden", () => {
    expect(clearOf(TARP, SEATS.den.at)).toBe(0);
    expect(SEATS.den.at.y).toBeGreaterThan(BED_AT.y + 6);
    expect(reachIn(PATCH, SEATS.clams.at)).toBeGreaterThan(0.8);
    expect(reachIn(PATCH, SEATS.clams.at)).toBeLessThan(1.2);
    expect(SEATS.clams.facing).toStrictEqual(PATCH);
  });

  it("has something overhead at five places, and the open sky at three", () => {
    const covered = PLACE_IDS.filter((id) => SEATS[id].covered).toSorted();
    const dry = PLACE_IDS.filter((id) => isUnderRoof(SEATS[id].at)).toSorted();

    expect(covered).toStrictEqual([
      "den",
      "dropoff",
      "mooring",
      "shallows",
      "wreck",
    ]);
    expect(dry).toStrictEqual(covered);
    expect(clearOf(SHED, SEATS.wreck.at)).toBe(0);
    expect(clearOf(SHELTER, SEATS.dropoff.at)).toBe(0);
  });
});

describe("what the world calls shelter", () => {
  it("is every place with a seat that has something over it, and no other", () => {
    expect(PLACE_IDS.filter((id) => PLACES[id].sheltered)).toStrictEqual(
      PLACE_IDS.filter((id) => SEATS[id].covered)
    );
  });
});

describe("the shelter at the Drop-off", () => {
  const ground = createGround();

  const corners = [-1, 1].flatMap((end) =>
    [-1, 1].map((side) =>
      fromBuilding(
        SHELTER,
        (end * SHELTER.depth) / 2,
        (side * SHELTER.width) / 2
      )
    )
  );

  it("has a floor that no ground comes up through, which Kotako stands on", () => {
    const seat = toGround(SEATS.dropoff.at);
    const floor = ground.standingAt(seat.x, seat.z);

    const under = corners.map((corner) => {
      const { x, z } = toGround(corner);

      return { ground: ground.heightAt(x, z), stood: ground.standingAt(x, z) };
    });

    const highest = Math.max(...under.map((corner) => corner.ground));
    const lowest = Math.min(...under.map((corner) => corner.ground));

    expect(under.map((corner) => corner.stood)).toStrictEqual(
      under.map(() => floor)
    );
    expect(floor).toBeGreaterThanOrEqual(highest);
    expect(floor - lowest).toBeLessThan(1.2);
    expect(floor).toBeGreaterThan(5);
  });

  it("lets Kotako step up onto its floor, and not jump", () => {
    const outside = toGround(fromBuilding(SHELTER, 0, SHELTER.width / 2 + 6));
    const edge = toGround(fromBuilding(SHELTER, 0, SHELTER.width / 2 + 1));

    expect(ground.standingAt(outside.x, outside.z)).toBe(
      ground.heightAt(outside.x, outside.z)
    );
    expect(ground.standingAt(edge.x, edge.z)).toBeGreaterThanOrEqual(
      ground.heightAt(edge.x, edge.z)
    );
  });

  it("is a cover, clear of the tracks, with nothing growing through it", () => {
    const nearest = Math.min(
      ...corners.map((corner) => nearestOnTracks(corner).distance)
    );

    const crowded = TREES.filter((tree) => clearOf(SHELTER, tree) < 10);

    expect(COVERS).toContain(SHELTER);
    expect(nearest).toBeGreaterThan(8);
    expect(crowded).toStrictEqual([]);
    expect(lushAt(SHELTER.at)).toBe(0);
  });

  it("seats Kotako in under it, with room for its arms", () => {
    const { ahead, behind } = satDown();

    expect(isUnderRoof(SEATS.dropoff.at)).toBeTruthy();
    // Settled, Kotako is no wider than the ledge is.
    expect(ahead + behind).toBeLessThan(SHELTER.width * METRES_PER_UNIT);
  });
});
