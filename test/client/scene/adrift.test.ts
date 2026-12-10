import { describe, expect, it } from "bun:test";

import { Points, ShaderMaterial } from "three";
import type { Color, Vector3 } from "three";

import {
  BUBBLES_A_STRING,
  BUBBLES_RISE,
  SPECKS,
  SPECK_BOX,
  STRINGS_ABOUT,
  bubbleSources,
  createAdrift,
  specksShown,
} from "../../../src/client/scene/adrift.ts";
import { createGround, inlandOf } from "../../../src/client/scene/ground.ts";
import { POOL, toGround } from "../../../src/client/scene/island.ts";

const ground = createGround();

/** The two lots of points: the specks, then the bubbles. */
const lotsOf = (adrift: ReturnType<typeof createAdrift>): Points[] =>
  adrift.group.children.filter((child) => child instanceof Points);

const shaderOf = (points: Points | undefined): ShaderMaterial => {
  if (points && points.material instanceof ShaderMaterial) {
    return points.material;
  }

  throw new Error("These points are not drawn with a shader.");
};

describe("where the bubbles come up", () => {
  it("is the same every time, with three strings at the vents of the Warm Seep", () => {
    const sources = bubbleSources();

    const atTheSeep = sources.filter(
      (source) => Math.hypot(source.x - POOL.x, source.y - POOL.y) < 8
    );

    expect(sources).toHaveLength(STRINGS_ABOUT);
    expect(bubbleSources()).toStrictEqual(sources);
    expect(atTheSeep.length).toBeGreaterThanOrEqual(3);
  });

  it("is on the reef or just off its edge, and never out in the open water", () => {
    expect(
      bubbleSources().filter((source) => inlandOf(source) <= -8)
    ).toStrictEqual([]);
  });

  it("has every string take a good while to go up", () => {
    const paces = bubbleSources().map((source) => source.pace);

    expect(Math.min(...paces)).toBeGreaterThan(0.05);
    expect(Math.max(...paces)).toBeLessThan(0.3);
  });
});

describe("what is adrift in the water", () => {
  it("is specks all through a box of water, and bubbles in strings from the sand", () => {
    const [specks, bubbles] = lotsOf(createAdrift(ground));
    const spots = specks?.geometry.getAttribute("position");
    const feet = bubbles?.geometry.getAttribute("position");

    expect(spots?.count).toBe(SPECKS);
    expect(feet?.count).toBe(STRINGS_ABOUT * BUBBLES_A_STRING);
    expect(specks?.frustumCulled).toBeFalsy();
    expect(bubbles?.frustumCulled).toBeFalsy();

    // A speck's place is a share of the way along each side of the box.
    const shares = Array.from({ length: SPECKS }, (_, index) =>
      Math.max(
        spots?.getX(index) ?? 2,
        spots?.getY(index) ?? 2,
        spots?.getZ(index) ?? 2
      )
    );

    expect(Math.max(...shares)).toBeLessThan(1);

    // Every bubble of a string begins at the foot of it, on the sand.
    const [first] = bubbleSources();
    const foot = toGround(first ?? POOL);

    for (let bubble = 0; bubble < BUBBLES_A_STRING; bubble += 1) {
      expect(feet?.getX(bubble)).toBeCloseTo(foot.x, 4);
      expect(feet?.getY(bubble)).toBeCloseTo(
        ground.heightAt(foot.x, foot.z),
        4
      );
      expect(feet?.getZ(bubble)).toBeCloseTo(foot.z, 4);
    }
  });

  it("has the bubbles of a string spread out all the way up it", () => {
    const [, bubbles] = lotsOf(createAdrift(ground));
    const ways = bubbles?.geometry.getAttribute("way");

    const begun = Array.from(
      { length: BUBBLES_A_STRING },
      (_, bubble) => ways?.getX(bubble) ?? 0
    );

    expect(begun).toStrictEqual(begun.toSorted((one, other) => one - other));
    expect(Math.min(...begun)).toBeLessThan(0.1);
    expect(Math.max(...begun)).toBeGreaterThan(0.85);
    expect(BUBBLES_RISE).toBeGreaterThan(8);
  });

  it("keeps the specks about the camera wherever it goes, and lights them paler than the water", () => {
    const adrift = createAdrift(ground);
    const [specks, bubbles] = lotsOf(adrift);

    adrift.update({
      camera: [12, 3, -7],
      dark: 0,
      light: [0.1, 0.4, 0.5],
      scale: 800,
      seconds: 30,
      weather: "calm",
    });

    const { uniforms } = shaderOf(specks);
    const camera: Vector3 = uniforms.uCamera?.value;
    const box: Vector3 = uniforms.uBox?.value;
    const light: Color = uniforms.uLight?.value;
    const bubbleLight: Color = shaderOf(bubbles).uniforms.uLight?.value;

    expect(camera.toArray()).toStrictEqual([12, 3, -7]);
    expect(box.toArray()).toStrictEqual([...SPECK_BOX]);
    expect(uniforms.uTime?.value).toBe(30);
    expect(uniforms.uScale?.value).toBe(800);
    expect(shaderOf(bubbles).uniforms.uTime?.value).toBe(30);
    expect(shaderOf(bubbles).uniforms.uScale?.value).toBe(800);
    expect(light.r).toBeGreaterThan(0.1);
    expect(light.b).toBeGreaterThan(0.5);
    expect(bubbleLight.r).toBeGreaterThan(light.r);
  });

  it("shows more specks in murky water than in clear, and fewer in the dark", () => {
    expect(specksShown("murky", 0)).toBeGreaterThan(specksShown("surge", 0));
    expect(specksShown("surge", 0)).toBeGreaterThan(specksShown("calm", 0));
    expect(specksShown("calm", 0)).toBeGreaterThan(specksShown("warm", 0));
    expect(specksShown("calm", 1)).toBeLessThan(specksShown("calm", 0));
    expect(specksShown("calm", 1)).toBeGreaterThan(0);

    const adrift = createAdrift(ground);
    const [specks] = lotsOf(adrift);

    adrift.update({
      camera: [0, 0, 0],
      dark: 1,
      light: [0, 0, 0],
      scale: 1,
      seconds: 0,
      weather: "murky",
    });

    expect(shaderOf(specks).uniforms.uShown?.value).toBe(
      specksShown("murky", 1)
    );
  });

  it("lets go of what it holds on the graphics card when it is done with", () => {
    const adrift = createAdrift(ground);
    const letGo: string[] = [];

    const heard = (): void => {
      letGo.push("gone");
    };

    for (const points of lotsOf(adrift)) {
      points.geometry.addEventListener("dispose", heard);
      shaderOf(points).addEventListener("dispose", heard);
    }

    adrift.dispose();

    expect(letGo).toHaveLength(4);
  });
});
