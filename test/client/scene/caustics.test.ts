import { describe, expect, it } from "bun:test";

import { MeshLambertMaterial } from "three";
import type { IUniform } from "three";

import {
  causticStrength,
  createCaustics,
} from "../../../src/client/scene/caustics.ts";
import { CARD_TIME_SECONDS } from "../../../src/client/scene/maths.ts";
import { compiled } from "./compiled.ts";

const isNumber = (value: unknown): value is number => typeof value === "number";

/** What a shader is told, where that is one number. */
const told = (uniform: IUniform | undefined): number => {
  const value: unknown = uniform?.value;

  return isNumber(value) ? value : Number.NaN;
};

describe("the light the waves throw", () => {
  it("is at its strongest at noon in a calm sea, and gone by night", () => {
    expect(causticStrength({ day: 1, weather: "calm" })).toBe(1);
    expect(causticStrength({ day: 0, weather: "calm" })).toBe(0);
    expect(causticStrength({ day: 0.5, weather: "calm" })).toBe(0.5);
    // More of a day than there is does not make it any brighter.
    expect(causticStrength({ day: 3, weather: "calm" })).toBe(1);
  });

  it("gets through clear water best, and hardly at all through a surge", () => {
    const through = (["calm", "warm", "murky", "surge"] as const).map(
      (weather) => causticStrength({ day: 1, weather })
    );

    expect(through).toStrictEqual(
      through.toSorted((one, other) => other - one)
    );
    expect(through.at(-1)).toBeGreaterThan(0);
    expect(through.at(-1)).toBeLessThan(0.2);
  });

  it("is worked out for each point from where it is, and brightens the sun's own light there", () => {
    const { fragmentShader, uniforms, vertexShader } = compiled(
      createCaustics().light(new MeshLambertMaterial())
    );

    expect(Object.keys(uniforms).toSorted()).toStrictEqual([
      "uCaustic",
      "uCausticTime",
    ]);
    expect(vertexShader.indexOf("vCausticAt =")).toBeGreaterThan(
      vertexShader.indexOf("#include <project_vertex>")
    );
    expect(fragmentShader.indexOf("causticNet(vCausticAt")).toBeGreaterThan(
      fragmentShader.indexOf("#include <aomap_fragment>")
    );
    expect(fragmentShader.indexOf("float causticNet(")).toBeGreaterThan(
      fragmentShader.indexOf("#include <common>")
    );
  });

  it("is told how strong it is and what time it is, each frame", () => {
    const caustics = createCaustics();
    const shader = compiled(caustics.light(new MeshLambertMaterial()));

    expect(told(shader.uniforms.uCaustic)).toBe(0);

    caustics.update({ day: 1, seconds: 10, weather: "warm" });
    const early = told(shader.uniforms.uCausticTime);

    expect(told(shader.uniforms.uCaustic)).toBe(
      causticStrength({ day: 1, weather: "warm" })
    );
    expect(early).toBeGreaterThan(0);

    caustics.update({ day: 1, seconds: 20, weather: "warm" });

    expect(told(shader.uniforms.uCausticTime)).toBeCloseTo(early * 2, 6);

    // It begins again with the card's clock, so the numbers never get big.
    caustics.update({
      day: 1,
      seconds: CARD_TIME_SECONDS + 10,
      weather: "warm",
    });

    expect(told(shader.uniforms.uCausticTime)).toBeCloseTo(early, 6);
  });

  it("leaves in place whatever a material already did to its shader", () => {
    const lit = new MeshLambertMaterial();

    lit.onBeforeCompile = (own) => {
      own.uniforms.uOwn = { value: 7 };
    };

    const shader = compiled(createCaustics().light(lit));

    expect(told(shader.uniforms.uOwn)).toBe(7);
    expect(shader.vertexShader).toContain("vCausticAt =");
  });

  it("has what it falls on compiled apart from what it does not", () => {
    const caustics = createCaustics();
    const plain = new MeshLambertMaterial();
    const lit = caustics.light(new MeshLambertMaterial());

    expect(lit.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
    expect(
      caustics.light(new MeshLambertMaterial()).customProgramCacheKey()
    ).toBe(lit.customProgramCacheKey());
  });
});
