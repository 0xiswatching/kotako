import { describe, expect, it } from "bun:test";

import {
  createGround,
  inlandOf,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import { toGround } from "../../../src/client/scene/island.ts";
import type { Form } from "../../../src/client/scene/kit.ts";
import {
  CAFE,
  COMPUTER_AT,
  SHED,
  SHELTER,
} from "../../../src/client/scene/layout.ts";
import { CORAL_PINK } from "../../../src/client/scene/palette.ts";
import {
  branchCoral,
  brainCoral,
  clam,
  isFree,
  kelp,
  raiseReef,
  seaFan,
  tableCoral,
  tubeSponge,
} from "../../../src/client/scene/reef.ts";
import { createSite } from "../../../src/client/scene/site.ts";
import { PLACES, PLACE_IDS } from "../../../src/world/map.ts";
import type { Point } from "../../../src/world/map.ts";
import { yearOf } from "../../../src/world/year.ts";

/** How far a form reaches each way from where it stands, in metres. */
const reachOf = ({ positions }: Form) => {
  let wide = 0;
  let deep = 0;
  let high = 0;
  let low = 0;

  for (let index = 0; index < positions.length; index += 3) {
    const [x = 0, y = 0, z = 0] = positions.slice(index, index + 3);
    wide = Math.max(wide, Math.abs(x));
    deep = Math.max(deep, Math.abs(z));
    high = Math.max(high, y);
    low = Math.min(low, y);
  }

  return { deep, high, low, wide };
};

/** How many of a form's corners are within a reach of a point on the map. */
const cornersNear = (form: Form, point: Point, reach: number): number => {
  const spot = toGround(point);
  let count = 0;

  for (let index = 0; index < form.positions.length; index += 3) {
    const [x = 0, , z = 0] = form.positions.slice(index, index + 3);

    if (Math.hypot(x - spot.x, z - spot.z) < reach) {
      count += 1;
    }
  }

  return count;
};

describe("what grows on the reef", () => {
  it("is rooted in the sand, a little way down, and stands up out of it", () => {
    const grown = [
      branchCoral(1, CORAL_PINK),
      tubeSponge(2, CORAL_PINK),
      brainCoral(3, CORAL_PINK),
      tableCoral(4, CORAL_PINK),
      clam(5),
      kelp(6),
      seaFan(7, CORAL_PINK),
    ].map((form) => reachOf(form));

    expect(grown.filter(({ high }) => high < 0.4)).toStrictEqual([]);
    expect(grown.filter(({ low }) => low < -0.4)).toStrictEqual([]);
  });

  it("is the same coral every time it is grown from the same seed", () => {
    expect(branchCoral(11, CORAL_PINK)).toStrictEqual(
      branchCoral(11, CORAL_PINK)
    );
    expect(branchCoral(11, CORAL_PINK).positions).not.toStrictEqual(
      branchCoral(12, CORAL_PINK).positions
    );
    expect(kelp(21).positions).not.toStrictEqual(kelp(22).positions);
  });

  it("has kelp far taller than any coral, and a sea fan that is all but flat", () => {
    const fan = reachOf(seaFan(7, CORAL_PINK));

    expect(reachOf(kelp(6)).high).toBeGreaterThan(2.4);
    expect(reachOf(branchCoral(1, CORAL_PINK)).high).toBeLessThan(1.6);
    expect(fan.high).toBeGreaterThan(1.4);
    expect(fan.deep).toBeLessThan(fan.wide / 3);
  });

  it("keeps off the tracks and away from the middle of every place", () => {
    const onATrack = PLACE_IDS.filter((id) => isFree(PLACES[id]));

    expect(onATrack).toStrictEqual([]);
    expect(isFree(SHED.at)).toBeFalsy();

    // There is free ground on the reef, all the same.
    const free = Array.from({ length: 400 }, (_, index) => ({
      x: 100 + (index % 20) * 40,
      y: 60 + Math.floor(index / 20) * 28,
    })).filter((point) => inlandOf(point) > 4 && isFree(point));

    expect(free.length).toBeGreaterThan(20);
    expect(
      free.filter((point) => nearestOnTracks(point).distance <= 11)
    ).toStrictEqual([]);
  });
});

describe("the reef as it is raised", () => {
  const site = createSite(createGround(), yearOf(5));
  raiseReef(site);

  it("stands something at the Den, the Wreck, the Mooring and the Drop-off", () => {
    for (const at of [PLACES.den, SHED.at, CAFE.at, SHELTER.at]) {
      expect(cornersNear(site.solid, at, 6)).toBeGreaterThan(200);
    }
  });

  it("lights the buoy's panel after dark, and nothing else", () => {
    expect(site.lamps).toHaveLength(1);
    expect(cornersNear(site.glass, COMPUTER_AT, 2)).toBeGreaterThan(0);
    expect(cornersNear(site.glass, COMPUTER_AT, 2)).toBe(
      site.glass.positions.length / 3
    );
  });

  it("grows corals over the reef, and kelp and sea fans that move in the current", () => {
    expect(site.solid.positions.length / 9).toBeGreaterThan(8000);
    expect(site.growing.sways.length).toBeGreaterThan(1000);
    expect(site.growing.sways.length).toBe(site.growing.positions.length / 3);
    expect(Math.max(...site.growing.sways)).toBeGreaterThan(0.5);
  });

  it("sets nothing afloat", () => {
    expect(site.afloat.positions).toHaveLength(0);
    expect(site.dry.positions).toHaveLength(0);
  });
});
