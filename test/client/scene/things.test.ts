import { MeshLambertMaterial } from "three";
import { describe, expect, it } from "vitest";

import { createClouds } from "../../../src/client/scene/clouds.ts";
import { inlandOf, nearestOnTracks } from "../../../src/client/scene/ground.ts";
import { SHED, CAFE } from "../../../src/client/scene/layout.ts";
import { clearOf } from "../../../src/client/scene/meadow.ts";
import { TREES } from "../../../src/client/scene/planting.ts";
import { offSight } from "../../../src/client/scene/sight.ts";
import {
  BENCHES,
  THINGS,
  clearOfThings,
} from "../../../src/client/scene/things.ts";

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
    const blocking = THINGS.filter((thing) => offSight(thing) < 6);

    expect(blocking).toStrictEqual([]);
  });

  it("have no tree growing through them", () => {
    const [bench] = BENCHES;

    const nearest = Math.min(
      ...TREES.slice(33).map((tree) => clearOfThings(tree))
    );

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
