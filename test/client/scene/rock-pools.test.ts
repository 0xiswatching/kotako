import { describe, expect, it } from "bun:test";

import {
  TIDE_REACH,
  createGround,
  heightAt,
} from "../../../src/client/scene/ground.ts";
import { toGround } from "../../../src/client/scene/island.ts";
import { createForm } from "../../../src/client/scene/kit.ts";
import type { Form, Vec } from "../../../src/client/scene/kit.ts";
import {
  LANDMARK_STANDS,
  ROCK_POOLS_AT,
  SPOTS,
  hauntAt,
  offStands,
} from "../../../src/client/scene/layout.ts";
import {
  CORAL_ORANGE,
  CORAL_PINK,
  CORAL_YELLOW,
  LIMPET,
  POOL_WATER,
  ROCK_WET,
  ROCK_WET_FACE,
  SEAWEED,
  SEAWEED_DARK,
  STONE_FACE,
  STONE_PALE,
  TERRACOTTA,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { ledge } from "../../../src/client/scene/props.ts";
import {
  ROCKS,
  layRockPools,
  topOf,
} from "../../../src/client/scene/rock-pools.ts";
import { createSite } from "../../../src/client/scene/site.ts";
import {
  SURFACE_MIDDLE,
  surfaceAt,
} from "../../../src/client/scene/surface.ts";
import { LANDMARKS } from "../../../src/world/landmarks.ts";
import type { Point } from "../../../src/world/map.ts";
import { yearOf } from "../../../src/world/year.ts";

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/** How far below its middle height the sea stands when the pools are only just out of it. */
const UNCOVERED_AT = (LANDMARKS.pools.uncoveredBelow ?? 0) * TIDE_REACH;

/** One facet of what is laid on the sand: its first corner and its colour. */
interface Facet {
  at: Vec;
  colour: Rgb;
}

const FACET = 9;

const facetsOf = ({ colours, positions }: Form): Facet[] => {
  const facets: Facet[] = [];

  for (let index = 0; index < positions.length; index += FACET) {
    const [x = 0, y = 0, z = 0] = positions.slice(index, index + 3);
    const [red = 0, green = 0, blue = 0] = colours.slice(index, index + 3);
    facets.push({ at: [x, y, z], colour: [red, green, blue] });
  }

  return facets;
};

/** Whether a colour is another made a little lighter or darker, or itself. */
const isShadeOf = ([red, green, blue]: Rgb, of: Rgb): boolean => {
  const by = red / of[0];

  return (
    Math.abs(by - 1) < 0.11 &&
    Math.abs(green - of[1] * by) < 1e-9 &&
    Math.abs(blue - of[2] * by) < 1e-9
  );
};

/** How far a facet's first corner is from the middle of a rock, in metres. */
const fromMiddle = ({ at }: Facet, rock: (typeof ROCKS)[number]): number => {
  const middle = toGround(rock.at);

  return Math.hypot(at[0] - middle.x, at[2] - middle.z);
};

/**
 * The rocks stood on the sand, as the facets they are drawn with.
 */
const laid = (): Facet[] => {
  const site = createSite(createGround(), yearOf(0));
  layRockPools(site);

  return facetsOf(site.solid);
};

const LAID = laid();

/** How many sides a limpet has, and how many limpets a rock. */
const LIMPET_SIDES = 5;
const LIMPETS = 3;

describe("what the sea leaves on the rocks", () => {
  it("is water in the hollow of every rock that has one, and of no other", () => {
    const water = LAID.filter(({ colour }) => isShadeOf(colour, POOL_WATER));

    const holding = ROCKS.filter((rock) =>
      water.some(
        (facet) =>
          fromMiddle(facet, rock) < rock.radius / 2 &&
          Math.abs(facet.at[1] - topOf(rock)) < 0.02
      )
    );

    expect(holding.length).toBeGreaterThan(0);
    expect(holding).toStrictEqual(ROCKS.filter((rock) => rock.pool > 0));
  });

  it("is a starfish in the biggest pool, and in no other", () => {
    const [biggest] = ROCKS;
    const arms = LAID.filter(({ colour }) => isShadeOf(colour, TERRACOTTA));

    const out = arms.map((arm) =>
      biggest ? fromMiddle(arm, biggest) : Number.POSITIVE_INFINITY
    );

    // Five arms, each of two halves, lying in the water.
    expect(arms).toHaveLength(10);
    expect(Math.max(...out)).toBeLessThan(biggest?.radius ?? 0);
  });

  it("is three limpets on every rock, between its pool and its edge", () => {
    const limpets = LAID.filter(({ colour }) => isShadeOf(colour, LIMPET));

    // The limpets are laid rock by rock, and a facet's first corner is its top.
    const astray = limpets.filter((limpet, index) => {
      const rock = ROCKS[Math.floor(index / (LIMPET_SIDES * LIMPETS))];
      const out = rock ? fromMiddle(limpet, rock) : Number.POSITIVE_INFINITY;

      return !rock || out < rock.pool || out > rock.radius;
    });

    expect(limpets).toHaveLength(ROCKS.length * LIMPETS * LIMPET_SIDES);
    expect(astray).toStrictEqual([]);
  });

  it("is a tuft of weed on every rock, lying on the top of it", () => {
    const weed = LAID.filter(
      ({ colour }) =>
        isShadeOf(colour, SEAWEED) || isShadeOf(colour, SEAWEED_DARK)
    );

    // The weed is laid rock by rock too, four blades to a tuft.
    const afloat = weed.filter((blade, index) => {
      const rock = ROCKS[Math.floor(index / 4)];

      return !rock || Math.abs(blade.at[1] - topOf(rock)) > 0.01;
    });

    expect(weed).toHaveLength(ROCKS.length * 4);
    expect(afloat).toStrictEqual([]);
  });
});

describe("the tide pools", () => {
  it("are under the top of the water at the middle of the tide, every one of them", () => {
    for (const rock of ROCKS) {
      expect(rock.top).toBeLessThan(-0.1);
      expect(topOf(rock)).toBeLessThan(surfaceAt(0) - 0.1);
      expect(topOf(rock)).toBeLessThan(surfaceAt(1));
    }
  });

  it("come through the top of the water by the time Kotako can go out to them", () => {
    const [biggest] = ROCKS;
    const level = LANDMARKS.pools.uncoveredBelow ?? 0;
    const showing = ROCKS.filter((rock) => topOf(rock) > surfaceAt(level));

    expect(surfaceAt(level)).toBeCloseTo(SURFACE_MIDDLE + UNCOVERED_AT, 9);
    expect(SURFACE_MIDDLE + (biggest?.top ?? -1)).toBeGreaterThan(
      surfaceAt(level) + 0.05
    );
    expect(showing.length).toBeGreaterThanOrEqual(3);
    // At the lowest tide there is, every one of them is out.
    expect(ROCKS.every((rock) => topOf(rock) > surfaceAt(-1))).toBeTruthy();
  });

  it("stand up off the sand as a stack of steps, pale below and wet only on top", () => {
    const wet = LAID.filter(
      ({ colour }) =>
        isShadeOf(colour, ROCK_WET) || isShadeOf(colour, ROCK_WET_FACE)
    );

    const pale = LAID.filter(
      ({ colour }) =>
        isShadeOf(colour, STONE_PALE) || isShadeOf(colour, STONE_FACE)
    );

    for (const rock of ROCKS) {
      const top = topOf(rock);
      const sand = heightAt(rock.at);

      const steps = pale.filter(
        (facet) => fromMiddle(facet, rock) < rock.radius * 3.2
      );

      const tops = wet.filter(
        (facet) => fromMiddle(facet, rock) < rock.radius * 1.2
      );

      expect(top - sand).toBeGreaterThan(2.5);
      // The steps go down into the sand, and stop short of the top.
      expect(Math.min(...steps.map(({ at }) => at[1]))).toBeLessThan(
        sand - 0.2
      );
      // The wet stone is the top step alone.
      expect(Math.min(...tops.map(({ at }) => at[1]))).toBeGreaterThan(
        sand + (top - sand) * 0.5
      );
    }

    expect(Math.max(...wet.map(({ at }) => at[1]))).toBeLessThan(
      SURFACE_MIDDLE + Math.max(...ROCKS.map((rock) => rock.top)) + 0.01
    );
    expect(Math.max(...pale.map(({ at }) => at[1]))).toBeLessThan(
      SURFACE_MIDDLE + Math.max(...ROCKS.map((rock) => rock.top)) - 0.5
    );
  });

  it("has something of the reef grown on the lowest step of each", () => {
    const grown = LAID.filter(
      ({ colour }) =>
        isShadeOf(colour, CORAL_YELLOW) ||
        isShadeOf(colour, CORAL_ORANGE) ||
        isShadeOf(colour, CORAL_PINK)
    );

    expect(grown.length).toBeGreaterThan(ROCKS.length);

    for (const { at } of grown) {
      expect(at[1]).toBeLessThan(surfaceAt(-1) - 0.5);
    }
  });

  it("lie a step or two from where Kotako stands, and not under Kotako", () => {
    const stand = LANDMARK_STANDS.pools.at;

    expect(apart(ROCKS[0]?.at ?? stand, ROCK_POOLS_AT)).toBeLessThan(0.001);

    for (const rock of ROCKS) {
      const reach = (rock.radius * 1.5) / 0.2;

      expect(apart(rock.at, stand)).toBeGreaterThan(reach * 0.6);
      expect(apart(rock.at, stand)).toBeLessThan(22);
    }
  });

  it("keep clear of where Kotako paddles and watches the fish at any tide", () => {
    for (const tide of [-1, -0.6, 0, 1]) {
      const haunt = hauntAt("shallows", tide);

      for (const rock of ROCKS) {
        expect(apart(rock.at, SPOTS.play?.at ?? rock.at)).toBeGreaterThan(14);
        expect(apart(rock.at, haunt?.from ?? rock.at)).toBeGreaterThan(14);
      }
    }

    expect(offStands(ROCK_POOLS_AT)).toBeGreaterThan(6);
  });

  it("hold a pool only where the rock is wide enough for one", () => {
    const pooled = ROCKS.filter((rock) => rock.pool > 0);

    expect(pooled.length).toBeGreaterThanOrEqual(2);

    for (const rock of pooled) {
      expect(rock.pool).toBeLessThan(rock.radius * 0.5);
    }
  });
});

describe("a ledge of stone", () => {
  it("takes the island's pale stone unless it is given another look", () => {
    const pale = createForm();
    const wet = createForm();

    ledge(pale, [0, 0, 0], [1, 0.2, 0.2], 3);
    ledge(wet, [0, 0, 0], [1, 0.2, 0.2], 3, { side: ROCK_WET, top: ROCK_WET });

    expect(wet.positions).toStrictEqual(pale.positions);
    expect(wet.colours).not.toStrictEqual(pale.colours);
    expect(Math.max(...wet.colours)).toBeLessThan(Math.max(...pale.colours));
  });
});
