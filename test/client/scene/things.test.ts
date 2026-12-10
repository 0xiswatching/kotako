import { describe, expect, it } from "bun:test";

import { MeshLambertMaterial } from "three";

import { createClouds } from "../../../src/client/scene/clouds.ts";
import { inlandOf, nearestOnTracks } from "../../../src/client/scene/ground.ts";
import { WILD_TREES } from "../../../src/client/scene/planting.ts";
import { FRY_CLOUDS, clearOfThings } from "../../../src/client/scene/things.ts";

describe("the spots kept on the reef", () => {
  it("are on top of the reef and off the tracks", () => {
    expect(FRY_CLOUDS).toHaveLength(3);
    expect(FRY_CLOUDS.filter((thing) => inlandOf(thing) < 4)).toStrictEqual([]);
    expect(
      FRY_CLOUDS.filter((thing) => nearestOnTracks(thing).distance < 4)
    ).toStrictEqual([]);
  });

  it("are known by how far off the nearest of them is", () => {
    const [first = { x: 0, y: 0 }] = FRY_CLOUDS;

    expect(clearOfThings(first)).toBe(0);
    expect(clearOfThings({ x: first.x + 3, y: first.y })).toBeCloseTo(3, 5);
    expect(clearOfThings({ x: -500, y: -500 })).toBeGreaterThan(500);
  });

  it("have nothing as big as a tree growing through them", () => {
    expect(WILD_TREES.filter((tree) => clearOfThings(tree) < 6)).toStrictEqual(
      []
    );
  });
});

describe("the clouds", () => {
  const view = {
    cameraHeight: 2,
    day: 1,
    towardsSun: [0.5, 0.7, 0.5],
    weather: "murky",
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
