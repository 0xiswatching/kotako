import { describe, expect, it } from "bun:test";

import { BED_AT } from "../../../src/client/scene/bed.ts";
import { FURTHEST, USUAL } from "../../../src/client/scene/camera.ts";
import { createGround } from "../../../src/client/scene/ground.ts";
import {
  METRES_PER_UNIT,
  toGround,
  toMap,
} from "../../../src/client/scene/island.ts";
import {
  BENCH_AT,
  CAFE_TABLE_AT,
  COMPUTER_AT,
  PARASOL,
  RADIO_AT,
  SHELTER,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import {
  isUnderRoof,
  rainDrawnFrom,
  streaksOn,
} from "../../../src/client/scene/rain.ts";
import { MAP_HEIGHT, MAP_WIDTH, PLACES } from "../../../src/world/map.ts";

const ground = createGround();
const streaks = streaksOn(ground);

/** How wide a square of the map is, for counting the rain in it. */
const SQUARE = 50;

describe("where the rain falls", () => {
  it("falls on every part of the island at once", () => {
    const counts = new Map<string, number>();

    for (const streak of streaks) {
      const { x, y } = toMap(streak.x, streak.z);
      const square = `${Math.floor(x / SQUARE)},${Math.floor(y / SQUARE)}`;
      counts.set(square, (counts.get(square) ?? 0) + 1);
    }

    const dry: string[] = [];

    for (let column = 0; column < MAP_WIDTH / SQUARE; column += 1) {
      for (let row = 0; row < MAP_HEIGHT / SQUARE; row += 1) {
        if ((counts.get(`${column},${row}`) ?? 0) < 40) {
          dry.push(`${column},${row}`);
        }
      }
    }

    expect(dry).toStrictEqual([]);
  });

  it("falls near every place, however far it is from the rest", () => {
    const far = Object.values(PLACES).filter((place) => {
      const at = toGround(place);

      return !streaks.some(
        (streak) => Math.hypot(streak.x - at.x, streak.z - at.z) < 2
      );
    });

    expect(far).toStrictEqual([]);
  });

  it("comes down on the ground, and on the sea out past the shore", () => {
    const adrift = streaks.filter(
      (streak) =>
        Math.abs(
          streak.foot - Math.max(0, ground.heightAt(streak.x, streak.z))
        ) > 0.001
    );

    const outAtSea = streaks.filter(
      (streak) => toMap(streak.x, streak.z).x < 0
    );

    expect(adrift).toStrictEqual([]);
    expect(outAtSea.length).toBeGreaterThan(100);
    expect(outAtSea.every((streak) => streak.foot === 0)).toBeTruthy();
  });

  it("keeps off what has a roof over it", () => {
    const indoors = streaks.filter((streak) =>
      isUnderRoof(toMap(streak.x, streak.z))
    );

    expect(indoors).toStrictEqual([]);
    expect(isUnderRoof(PLACES.soak)).toBeFalsy();
    expect(isUnderRoof(PLACES.cafe)).toBeFalsy();
  });

  it("counts the bench, the counter and the computer as under a roof", () => {
    expect(isUnderRoof(BENCH_AT)).toBeTruthy();
    expect(isUnderRoof(COMPUTER_AT)).toBeTruthy();
    expect(isUnderRoof(RADIO_AT)).toBeTruthy();
    expect(SPOTS.browsing && isUnderRoof(SPOTS.browsing.at)).toBeTruthy();
    expect(SPOTS.making && isUnderRoof(SPOTS.making.at)).toBeTruthy();
  });

  it("counts what is under the shelter and the two parasols as under a roof", () => {
    expect(isUnderRoof(SHELTER.at)).toBeTruthy();
    expect(isUnderRoof(CAFE_TABLE_AT)).toBeTruthy();
    expect(isUnderRoof(PARASOL.at)).toBeTruthy();
    expect(isUnderRoof(PLACES.lookout)).toBeFalsy();
    expect(isUnderRoof(PLACES.cove)).toBeFalsy();
  });

  it("counts the bed in the Hollow as under the tarp, and the track as not", () => {
    expect(isUnderRoof(BED_AT)).toBeTruthy();
    expect(SPOTS.sleeping && isUnderRoof(SPOTS.sleeping.at)).toBeTruthy();
    expect(isUnderRoof(PLACES.hollow)).toBeFalsy();
  });
});

describe("how much of the rain is drawn", () => {
  it("draws all of it near the camera when the camera is in close", () => {
    const drawn = rainDrawnFrom(USUAL);

    expect(drawn.kept).toBe(1);
    expect(drawn.stretch).toBe(1);
    expect(drawn.thin).toBeGreaterThan(USUAL * 3);
    expect(drawn.gone).toBeGreaterThan(drawn.thin);
  });

  it("draws it over the whole island when the camera is pulled right back", () => {
    const drawn = rainDrawnFrom(FURTHEST);
    const across = Math.hypot(MAP_WIDTH, MAP_HEIGHT) * METRES_PER_UNIT;

    expect(drawn.thin).toBeGreaterThan(FURTHEST + across);
    expect(drawn.kept).toBeGreaterThan(0.1);
    expect(drawn.kept).toBeLessThan(0.5);
    expect(drawn.stretch).toBeGreaterThan(1);
  });

  it("never draws more of it, or shorter, as the camera pulls back", () => {
    const steps = [3, 6.5, 12, 30, 45, 80, 140, 215].map((distance) =>
      rainDrawnFrom(distance)
    );

    for (const [index, drawn] of steps.entries()) {
      const before = steps[index - 1];

      expect(drawn.kept).toBeLessThanOrEqual(before?.kept ?? 1);
      expect(drawn.stretch).toBeGreaterThanOrEqual(before?.stretch ?? 1);
      expect(drawn.thin).toBeGreaterThanOrEqual(before?.thin ?? 0);
    }
  });
});
