import { describe, expect, it } from "bun:test";

import {
  ANEMONES_AT,
  BUDS_AT,
  anemone,
  growAnemones,
  heldIn,
} from "../../../src/client/scene/anemones.ts";
import {
  SEA_GRASS_AT,
  tendGarden,
  youngClams,
} from "../../../src/client/scene/clam-garden.ts";
import { FRY_A_CLOUD, fryAbout } from "../../../src/client/scene/critters.ts";
import { createGround } from "../../../src/client/scene/ground.ts";
import { toGround } from "../../../src/client/scene/island.ts";
import {
  ANEMONE_TIP,
  SEA_GRASS_FLOWER,
  SEA_GRASS_SEED,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { createSite } from "../../../src/client/scene/site.ts";
import type { Site } from "../../../src/client/scene/site.ts";
import { FRY_CLOUDS } from "../../../src/client/scene/things.ts";
import { yearOf } from "../../../src/world/year.ts";

const JANUARY = 0;
const APRIL = 3;
const JULY = 6;
const OCTOBER = 9;

const ground = createGround();

/** A part of the reef as it is set out in a month. */
const setOutIn = (month: number, set: (site: Site) => void): Site => {
  const site = createSite(ground, yearOf(month));
  set(site);

  return site;
};

/** How many corners of a form are a colour, or that colour a little varied. */
const cornersOf = (colours: readonly number[], of: Rgb): number => {
  let found = 0;

  for (let index = 0; index < colours.length; index += 3) {
    const by = (colours[index] ?? 0) / of[0];

    if (
      Math.abs(by - 1) < 0.11 &&
      Math.abs((colours[index + 1] ?? 0) - of[1] * by) < 1e-9 &&
      Math.abs((colours[index + 2] ?? 0) - of[2] * by) < 1e-9
    ) {
      found += 1;
    }
  }

  return found;
};

/** The highest any corner of a form stands. */
const highest = (positions: readonly number[]): number =>
  Math.max(...positions.filter((_, index) => index % 3 === 1));

/** A tip of an arm is one small lump: twenty facets of three corners each. */
const TIP = 60;

describe("the anemones through the year", () => {
  it("are the months the reef keeps: budding, open, thinning and closed", () => {
    expect(yearOf(APRIL).anemones).toBe("budding");
    expect(yearOf(JULY).anemones).toBe("open");
    expect(yearOf(OCTOBER).anemones).toBe("thinning");
    expect(yearOf(JANUARY).anemones).toBe("closed");
  });

  it("hold their arms out wide through the summer, every one of them", () => {
    const { growing, solid } = setOutIn(JULY, growAnemones);

    expect(heldIn("open", 0)).toBe("open");
    expect(heldIn("open", 0.99)).toBe("open");
    expect(cornersOf(growing.colours, ANEMONE_TIP) / TIP).toBe(
      ANEMONES_AT.length * 17
    );
    expect(cornersOf(solid.colours, ANEMONE_TIP)).toBe(0);
  });

  it("bud in spring, with small new ones between the old", () => {
    const open = setOutIn(JULY, growAnemones).growing.positions.length;
    const budding = setOutIn(APRIL, growAnemones);

    expect(BUDS_AT).toHaveLength(8);
    expect(heldIn("budding", 0.2)).toBe("open");
    expect(cornersOf(budding.growing.colours, ANEMONE_TIP) / TIP).toBe(
      (ANEMONES_AT.length + BUDS_AT.length) * 17
    );
    expect(budding.growing.positions.length).toBeGreaterThan(open);
  });

  it("thin out in autumn, some of them drawn in and the rest with fewer arms", () => {
    const thinning = setOutIn(OCTOBER, growAnemones);
    const arms = cornersOf(thinning.growing.colours, ANEMONE_TIP) / TIP;

    expect(heldIn("thinning", 0.1)).toBe("drawn-in");
    expect(heldIn("thinning", 0.9)).toBe("thin");
    // Each that still has its arms out has ten of them, where it had seventeen.
    expect(arms % 10).toBe(0);
    expect(arms).toBeGreaterThan(0);
    expect(arms).toBeLessThan(ANEMONES_AT.length * 10);
  });

  it("are drawn in tight through the winter, with nothing of them moving", () => {
    const closed = setOutIn(JANUARY, growAnemones);

    expect(heldIn("closed", 0.9)).toBe("drawn-in");
    expect(closed.growing.positions).toHaveLength(0);
    expect(closed.solid.positions.length).toBeGreaterThan(0);
  });

  it("stand no taller drawn in than they do open", () => {
    const open = anemone(0.7, "open", 3);
    const drawnIn = anemone(0.7, "drawn-in", 3);

    expect(drawnIn.moving.positions).toHaveLength(0);
    expect(drawnIn.top).toBeLessThan(open.top);
    expect(highest(drawnIn.still.positions)).toBeLessThan(
      highest(open.moving.positions)
    );
  });
});

describe("the Clam Garden through the year", () => {
  it("has the sea grass in flower in spring, in seed in summer, then neither", () => {
    const flower = setOutIn(APRIL, tendGarden).growing.colours;
    const seed = setOutIn(JULY, tendGarden).growing.colours;
    const over = setOutIn(JANUARY, tendGarden).growing.colours;

    expect(yearOf(APRIL).grass).toBe("flower");
    expect(yearOf(JULY).grass).toBe("seed");
    expect(yearOf(JANUARY).grass).toBe("over");

    expect(cornersOf(flower, SEA_GRASS_FLOWER)).toBeGreaterThan(0);
    expect(cornersOf(flower, SEA_GRASS_SEED)).toBe(0);
    expect(cornersOf(seed, SEA_GRASS_SEED)).toBeGreaterThan(0);
    expect(cornersOf(seed, SEA_GRASS_FLOWER)).toBe(0);
    expect(cornersOf(over, SEA_GRASS_FLOWER)).toBe(0);
    expect(cornersOf(over, SEA_GRASS_SEED)).toBe(0);
  });

  it("bears on every other blade of every tuft", () => {
    const flower = setOutIn(APRIL, tendGarden).growing.colours;

    // A flower is a small box: twelve facets of three corners.
    expect(cornersOf(flower, SEA_GRASS_FLOWER) / 36).toBe(
      SEA_GRASS_AT.length * 4
    );
  });

  it("has no young clams in spring, a great many small ones settling, then fewer grown", () => {
    const none = setOutIn(APRIL, tendGarden).solid.positions.length;
    const settling = setOutIn(JULY, tendGarden).solid.positions.length;
    const grown = setOutIn(OCTOBER, tendGarden).solid.positions.length;

    expect(yearOf(APRIL).spat).toBe("none");
    expect(yearOf(JULY).spat).toBe("settling");
    expect(yearOf(OCTOBER).spat).toBe("grown");

    expect(youngClams("none")).toHaveLength(0);
    expect(youngClams("settling").length).toBeGreaterThan(
      youngClams("grown").length * 3
    );
    expect(youngClams("grown").length).toBeGreaterThan(8);
    expect(settling).toBeGreaterThan(none);
    expect(grown).toBeGreaterThan(none);
  });
});

describe("the fry", () => {
  it("are thick over the warm water, or a few of them, or not there at all", () => {
    expect(fryAbout(ground, "thick")).toHaveLength(
      FRY_CLOUDS.length * FRY_A_CLOUD.thick
    );
    expect(fryAbout(ground, "few")).toHaveLength(
      FRY_CLOUDS.length * FRY_A_CLOUD.few
    );
    expect(fryAbout(ground, "none")).toHaveLength(0);
    expect(FRY_A_CLOUD.thick).toBeGreaterThan(FRY_A_CLOUD.few * 3);
  });

  it("never swim far from their cloud, or down into the sea grass", () => {
    for (const each of fryAbout(ground, "thick")) {
      const [x, y, z] = each.home;
      const [wide, , stray, bob] = each.round;

      const off = Math.min(
        ...FRY_CLOUDS.map((cloud) => {
          const spot = toGround(cloud);

          return Math.hypot(spot.x - x, spot.z - z);
        })
      );

      expect(off + wide * (1 + stray)).toBeLessThan(2);
      expect(y - bob).toBeGreaterThan(ground.heightAt(x, z) + 0.25);
    }
  });
});
