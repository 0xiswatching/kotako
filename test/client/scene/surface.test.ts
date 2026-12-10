import { describe, expect, it } from "bun:test";

import { Color, DoubleSide } from "three";
import type { IUniform } from "three";

import { USUAL } from "../../../src/client/scene/camera.ts";
import { TIDE_REACH, heightAt } from "../../../src/client/scene/ground.ts";
import { toMap } from "../../../src/client/scene/island.ts";
import {
  LANDMARK_STANDS,
  ROCK_POOLS_AT,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import { CARD_TIME_SECONDS } from "../../../src/client/scene/maths.ts";
import { TREES } from "../../../src/client/scene/planting.ts";
import {
  SURFACE_MIDDLE,
  createSurface,
  laySheet,
  seenOver,
  surfaceAt,
} from "../../../src/client/scene/surface.ts";
import { PLACES } from "../../../src/world/map.ts";

const isNumber = (value: unknown): value is number => typeof value === "number";

const isColour = (value: unknown): value is Color => value instanceof Color;

/** What a shader is told, where that is one number. */
const told = (uniform: IUniform | undefined): number => {
  const value: unknown = uniform?.value;

  return isNumber(value) ? value : Number.NaN;
};

/** What a shader is told, where that is a colour. */
const toldColour = (uniform: IUniform | undefined): number[] => {
  const value: unknown = uniform?.value;

  return isColour(value) ? value.toArray() : [];
};

const LOWEST = -1;
const HIGHEST = 1;

/** How far over Kotako's own height the camera looks from, left alone. */
const CAMERA_OVER = 0.52 + USUAL * Math.sin((6 * Math.PI) / 180);

describe("the top of the water over the Shallows", () => {
  it("stands higher and lower with the tide, by as much as the sea does", () => {
    expect(surfaceAt(0)).toBe(SURFACE_MIDDLE);
    expect(surfaceAt(HIGHEST) - surfaceAt(LOWEST)).toBeCloseTo(
      TIDE_REACH * 2,
      9
    );
    expect(surfaceAt(0.5)).toBeGreaterThan(surfaceAt(0.25));
  });

  it("is over the camera's head wherever Kotako stops there, at any tide", () => {
    const stops = [
      PLACES.shallows,
      LANDMARK_STANDS.pools.at,
      LANDMARK_STANDS.anchor.at,
      SPOTS.play?.at ?? PLACES.shallows,
    ];

    for (const stop of stops) {
      expect(surfaceAt(LOWEST)).toBeGreaterThan(
        heightAt(stop) + CAMERA_OVER + 0.3
      );
    }
  });

  it("is drawn in full over the sand of the Shallows, and not at all elsewhere", () => {
    expect(seenOver(PLACES.shallows)).toBe(1);
    expect(seenOver(ROCK_POOLS_AT)).toBe(1);
    expect(seenOver(LANDMARK_STANDS.pools.at)).toBe(1);

    for (const place of [
      PLACES.den,
      PLACES.clams,
      PLACES.seep,
      PLACES.pass,
      PLACES.dropoff,
      PLACES.wreck,
      PLACES.mooring,
    ]) {
      expect(seenOver(place)).toBe(0);
    }
  });

  it("has nothing as tall as a coral standing up through it", () => {
    expect(TREES.filter((tree) => seenOver(tree) > 0.2)).toStrictEqual([]);
  });

  it("is a sheet of facets laid flat, with soft edges all the way round", () => {
    const { positions, shares } = laySheet();
    const corners = positions.length / 3;
    const sides: number[] = [];

    expect(corners % 3).toBe(0);
    expect(shares).toHaveLength(corners);
    expect(corners).toBeGreaterThan(600);
    expect(Math.max(...shares)).toBe(1);
    expect(Math.min(...shares)).toBe(0);

    for (let corner = 0; corner < corners; corner += 1) {
      const [x = 0, y = 0, z = 0] = positions.slice(corner * 3, corner * 3 + 3);

      expect(y).toBe(0);
      expect(shares[corner]).toBeCloseTo(seenOver(toMap(x, z)), 9);

      if (corner % 3 === 0) {
        const [nextX = 0, , nextZ = 0] = positions.slice(
          corner * 3 + 3,
          corner * 3 + 6
        );

        sides.push(Math.hypot(nextX - x, nextZ - z));
      }
    }

    // Every facet is 1.2 metres on its short sides: broad, as the rest are.
    expect(Math.min(...sides)).toBeCloseTo(1.2, 6);

    // No facet is cut off where it still shows: each edge thins to nothing.
    const east = positions.filter((_, index) => index % 3 === 0);
    const south = positions.filter((_, index) => index % 3 === 2);

    const rim = shares.filter(
      (_, corner) =>
        east[corner] === Math.min(...east) ||
        east[corner] === Math.max(...east) ||
        south[corner] === Math.min(...south) ||
        south[corner] === Math.max(...south)
    );

    expect(Math.max(...rim)).toBeLessThan(0.05);
  });

  it("is seen from beneath and from above, and never hides what is past it", () => {
    const { mesh } = createSurface();

    expect(mesh.material.side).toBe(DoubleSide);
    expect(mesh.material.transparent).toBeTruthy();
    expect(mesh.material.depthWrite).toBeFalsy();
    expect(mesh.position.y).toBe(SURFACE_MIDDLE);
    expect(mesh.geometry.getAttribute("share").count).toBe(
      mesh.geometry.getAttribute("position").count
    );
  });

  it("is told the tide, the time and the light, each frame", () => {
    const { mesh, update } = createSurface();
    const { uniforms } = mesh.material;

    expect(toldColour(uniforms.uLight)).toStrictEqual([1, 1, 1]);

    update({ light: [0.25, 0.5, 0.75], seconds: 10, tide: LOWEST });
    const early = told(uniforms.uTime);

    expect(mesh.position.y).toBe(surfaceAt(LOWEST));
    expect(early).toBeGreaterThan(0);
    expect(toldColour(uniforms.uLight)).toStrictEqual([0.25, 0.5, 0.75]);

    update({ light: [1, 1, 1], seconds: 20, tide: HIGHEST });

    expect(mesh.position.y).toBe(surfaceAt(HIGHEST));
    expect(told(uniforms.uTime)).toBeCloseTo(early * 2, 6);

    // It begins again with the card's clock, so the numbers never get big.
    update({ light: [1, 1, 1], seconds: CARD_TIME_SECONDS + 10, tide: 0 });

    expect(told(uniforms.uTime)).toBeCloseTo(early, 6);
  });

  it("moves each corner a little, and lights each facet by the way it lies", () => {
    const { fragmentShader, vertexShader } = createSurface().mesh.material;

    expect(vertexShader).toContain("at.y += 0.022 *");
    expect(fragmentShader).toContain("cross(dFdx(vAt), dFdy(vAt))");
    expect(fragmentShader).toContain("vShare * solid");
  });
});
