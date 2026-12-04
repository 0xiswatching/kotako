import { describe, expect, it } from "vitest";

import { darkness } from "../../src/client/map/colours.ts";
import { lampGlowAt, tintAt } from "../../src/client/map/sky.ts";

describe("the light over the island", () => {
  it("leaves the map as painted in the middle of a clear day", () => {
    expect(tintAt(12, "clear")).toStrictEqual([255, 255, 255]);
  });

  it("is darkest at night", () => {
    const night = darkness(tintAt(1, "clear"));

    expect(night).toBeGreaterThan(darkness(tintAt(18, "clear")));
    expect(night).toBeGreaterThan(darkness(tintAt(6, "clear")));
  });

  it("is the same just before midnight as just after", () => {
    expect(tintAt(23.99, "clear")).toStrictEqual(tintAt(0, "clear"));
  });

  it("is dimmer in the rain", () => {
    expect(darkness(tintAt(12, "rain"))).toBeGreaterThan(0);
  });
});

describe("the lamps", () => {
  it("are off by day and on by night", () => {
    expect(lampGlowAt(12)).toBe(0);
    expect(lampGlowAt(22)).toBe(1);
    expect(lampGlowAt(2)).toBe(1);
  });

  it("come up through dusk and go down through dawn", () => {
    expect(lampGlowAt(19)).toBeGreaterThan(0);
    expect(lampGlowAt(19)).toBeLessThan(1);
    expect(lampGlowAt(6)).toBeGreaterThan(0);
    expect(lampGlowAt(6)).toBeLessThan(1);
  });
});
