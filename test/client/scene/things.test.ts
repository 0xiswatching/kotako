import { describe, expect, it } from "bun:test";

import { MeshLambertMaterial } from "three";

import { createClouds } from "../../../src/client/scene/clouds.ts";
import { inlandOf, nearestOnTracks } from "../../../src/client/scene/ground.ts";
import {
  LANDMARK_STANDS,
  PARASOL,
  SEATS,
  SHED,
  CAFE,
  WANDERS,
  clearOf,
} from "../../../src/client/scene/layout.ts";
import type { Stand } from "../../../src/client/scene/layout.ts";
import { WILD_TREES } from "../../../src/client/scene/planting.ts";
import {
  cameraFor,
  offLine,
  offSight,
} from "../../../src/client/scene/sight.ts";
import {
  BENCHES,
  THINGS,
  clearOfThings,
} from "../../../src/client/scene/things.ts";
import type { Point } from "../../../src/world/map.ts";

/**
 * Where Pikku goes to look at a thing: out at a landmark, and on a wander
 * that goes nowhere in particular. The thing is in the picture there, as it
 * is meant to be.
 */
const LOOKS: readonly Stand[] = [
  ...Object.values(LANDMARK_STANDS),
  ...Object.values(WANDERS),
];

/** How near a thing is to where Pikku stands or looks, to be what is looked at. */
const LOOKED_AT_WITHIN = 22;

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/** The looks a thing is near enough to be the subject of. */
const looksAt = (thing: Point): Stand[] =>
  LOOKS.filter(
    (look) =>
      Math.min(apart(thing, look.at), apart(thing, look.facing)) <
      LOOKED_AT_WITHIN
  );

/** Whether a thing stands between the camera and Pikku at a look. */
const hides = (thing: Point, look: Stand): boolean => {
  const camera = cameraFor(look);

  return (
    offLine(thing, camera, look.at) < 3 &&
    apart(thing, camera) < apart(look.at, camera) - 3
  );
};

describe("the things set out on the island", () => {
  it("stand on dry land, off the tracks and outside the buildings", () => {
    const wet = THINGS.filter((thing) => inlandOf(thing) < 6);

    const inTheWay = THINGS.filter(
      (thing) => nearestOnTracks(thing).distance < 8
    );

    const indoors = THINGS.filter(
      (thing) => clearOf(SHED, thing) < 1 || clearOf(CAFE, thing) < 1
    );

    expect(wet).toStrictEqual([]);
    expect(inTheWay).toStrictEqual([]);
    expect(indoors).toStrictEqual([]);
  });

  it("leave the camera a clear sight of Pikku wherever Pikku stops", () => {
    // The parasol at the Cove is what Pikku sits under there, so it is in
    // the picture, but it has to be on the far side of Pikku.
    const blocking = THINGS.filter(
      (thing) =>
        thing !== PARASOL.at &&
        looksAt(thing).length === 0 &&
        offSight(thing) < 6
    );

    const camera = cameraFor(SEATS.cove);

    const toParasol = Math.hypot(
      PARASOL.at.x - camera.x,
      PARASOL.at.y - camera.y
    );

    const toPikku = Math.hypot(
      SEATS.cove.at.x - camera.x,
      SEATS.cove.at.y - camera.y
    );

    expect(blocking).toStrictEqual([]);
    expect(toParasol).toBeGreaterThan(toPikku);
  });

  it("are in the picture where Pikku goes to look at them, and not in the way", () => {
    const hiding = THINGS.filter((thing) =>
      looksAt(thing).some((look) => hides(thing, look))
    );

    expect(hiding).toStrictEqual([]);
  });

  it("have no tree growing through them", () => {
    const [bench] = BENCHES;

    const nearest = Math.min(...WILD_TREES.map((tree) => clearOfThings(tree)));

    expect(bench && clearOfThings(bench.at)).toBe(0);
    expect(clearOfThings({ x: 20, y: 20 })).toBeGreaterThan(100);
    expect(nearest).toBeGreaterThan(8);
  });
});

describe("the clouds", () => {
  const view = {
    cameraHeight: 2,
    day: 1,
    towardsSun: [0.5, 0.7, 0.5],
    weather: "breezy",
  } as const;

  it("drift on the wind", () => {
    const clouds = createClouds();
    clouds.update(view, 0);
    const [first] = clouds.group.children;
    const before = first?.position.clone();
    clouds.update(view, 10);

    expect(before && first?.position.distanceTo(before)).toBeGreaterThan(20);
    expect(clouds.group.visible).toBeTruthy();
  });

  it("thin away when the camera is high over the island", () => {
    const clouds = createClouds();
    clouds.update({ ...view, cameraHeight: 120 }, 0);

    expect(clouds.group.visible).toBeFalsy();
  });

  it("mark each material they shade as its own kind", () => {
    const clouds = createClouds();
    const plain = new MeshLambertMaterial();
    const key = plain.customProgramCacheKey();
    const shaded = clouds.shade(plain);

    expect(shaded).toBe(plain);
    expect(shaded.customProgramCacheKey()).not.toBe(key);
  });
});
