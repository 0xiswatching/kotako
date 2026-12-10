import { describe, expect, it } from "bun:test";

import {
  DUG_CLAMS,
  MUSSEL_STONES_AT,
  SEA_GRASS_AT,
  tendGarden,
  youngClams,
} from "../../../src/client/scene/clam-garden.ts";
import {
  createGround,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import {
  METRES_PER_UNIT,
  PATCH,
  reachIn,
  toGround,
} from "../../../src/client/scene/island.ts";
import {
  CRACKING_ROCK_AT,
  SEATS,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import {
  CLAM_LIP,
  CLAM_LIP_DEEP,
  CLAM_MEAT,
  MUSSEL,
  MUSSEL_PALE,
  SHELL_EMPTY,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { cameraFor } from "../../../src/client/scene/sight.ts";
import { createSite } from "../../../src/client/scene/site.ts";
import type { Point } from "../../../src/world/map.ts";
import { yearOf } from "../../../src/world/year.ts";

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/** Whether a colour is another made a little lighter or darker, or itself. */
const isShadeOf = (colour: readonly number[], of: Rgb): boolean => {
  const [red = 0, green = 0, blue = 0] = colour;
  const by = red / of[0];

  return (
    Math.abs(by - 1) < 0.1 &&
    Math.abs(green - of[1] * by) < 1e-9 &&
    Math.abs(blue - of[2] * by) < 1e-9
  );
};

/** Whether a colour is somewhere between two others, or one of them. */
const isBetween = (colour: readonly number[], from: Rgb, to: Rgb): boolean => {
  const [red = 0, green = 0, blue = 0] = colour;
  const share = (red - from[0]) / (to[0] - from[0]);

  return (
    share > -1e-6 &&
    share < 1 + 1e-6 &&
    Math.abs(green - (from[1] + (to[1] - from[1]) * share)) < 1e-6 &&
    Math.abs(blue - (from[2] + (to[2] - from[2]) * share)) < 1e-6
  );
};

/** One corner of something, as where it is from the flat rock. */
interface Corner {
  /** How far from the middle of the rock it is, in metres. */
  out: number;
  /** How much of that is away from where Kotako eats. */
  beyond: number;
  /** How high it is over the sand at the rock. */
  up: number;
}

const ground = createGround();

/** The garden in a winter month, when nothing of the year is in it. */
const garden = (() => {
  const site = createSite(ground, yearOf(0));
  tendGarden(site);

  return site;
})();

const eatenFrom = SPOTS.eat?.at ?? CRACKING_ROCK_AT;

/** Every corner within a metre and a half of the flat rock that is a colour. */
const aboutTheRock = (is: (colour: readonly number[]) => boolean): Corner[] => {
  const { colours, positions } = garden.solid;
  const rock = toGround(CRACKING_ROCK_AT);
  const kotako = toGround(eatenFrom);
  const reach = Math.hypot(rock.x - kotako.x, rock.z - kotako.z);
  const sand = ground.heightAt(rock.x, rock.z);
  const found: Corner[] = [];

  for (let index = 0; index < positions.length; index += 3) {
    const east = (positions[index] ?? 0) - rock.x;
    const south = (positions[index + 2] ?? 0) - rock.z;
    const out = Math.hypot(east, south);

    if (out < 1.5 && is(colours.slice(index, index + 3))) {
      found.push({
        beyond:
          (east * (rock.x - kotako.x) + south * (rock.z - kotako.z)) / reach,
        out,
        up: (positions[index + 1] ?? 0) - sand,
      });
    }
  }

  return found;
};

describe("the flat rock at the Clam Garden", () => {
  it("is where Kotako's front arms come down, at the spot Kotako eats from", () => {
    const reach = apart(CRACKING_ROCK_AT, eatenFrom) * METRES_PER_UNIT;

    expect(reach).toBeGreaterThan(0.6);
    expect(reach).toBeLessThan(0.9);
    expect(nearestOnTracks(CRACKING_ROCK_AT).distance).toBeGreaterThan(4);
  });

  it("has what Kotako eats lying open on it: a clam, with the meat showing", () => {
    const meat = aboutTheRock((colour) => isShadeOf(colour, CLAM_MEAT));

    expect(meat.length).toBeGreaterThan(0);
    expect(Math.max(...meat.map(({ out }) => out))).toBeLessThan(0.3);
    expect(Math.min(...meat.map(({ up }) => up))).toBeGreaterThan(0.05);
  });

  it("has mussels beside the clam, on the rock and not off it", () => {
    const mussels = aboutTheRock((colour) =>
      isBetween(colour, MUSSEL, MUSSEL_PALE)
    );

    expect(mussels.length).toBeGreaterThan(0);
    expect(Math.max(...mussels.map(({ out }) => out))).toBeLessThan(0.36);
  });

  it("has a heap of empty shells beside it, on the side away from Kotako", () => {
    const heap = aboutTheRock((colour) =>
      isShadeOf(colour, SHELL_EMPTY)
    ).filter(({ out }) => out > 0.36);

    expect(heap.length).toBeGreaterThan(0);
    expect(Math.min(...heap.map(({ beyond }) => beyond))).toBeGreaterThan(0.3);
    expect(Math.max(...heap.map(({ out }) => out))).toBeLessThan(1.2);
    // It is a heap, not a scatter: the last of the shells lie on the first.
    expect(Math.max(...heap.map(({ up }) => up))).toBeGreaterThan(0.1);
  });

  it("is out of the middle of the picture, between the camera and Kotako", () => {
    const stand = SPOTS.eat ?? { at: CRACKING_ROCK_AT, facing: PATCH };
    const camera = cameraFor(stand);

    expect(apart(camera, CRACKING_ROCK_AT)).toBeGreaterThan(
      apart(CRACKING_ROCK_AT, stand.at)
    );
  });
});

describe("the clams in the sand", () => {
  it("are dug in all over it, each showing its lips", () => {
    const { colours } = garden.solid;
    let showing = 0;

    for (let index = 0; index < colours.length; index += 3) {
      if (isBetween(colours.slice(index, index + 3), CLAM_LIP, CLAM_LIP_DEEP)) {
        showing += 1;
      }
    }

    expect(DUG_CLAMS.length).toBeGreaterThan(14);
    // The lips of each are one lump: twenty facets of three corners.
    expect(showing).toBe(DUG_CLAMS.length * 60);
    expect(DUG_CLAMS.filter((clam) => reachIn(PATCH, clam) > 1)).toStrictEqual(
      []
    );
  });

  it("keep clear of the flat rock, and of where Kotako eats and sits", () => {
    for (const clam of [...DUG_CLAMS, ...youngClams("settling")]) {
      expect(apart(clam, CRACKING_ROCK_AT)).toBeGreaterThan(4);
      expect(apart(clam, eatenFrom)).toBeGreaterThan(4.5);
      expect(apart(clam, SEATS.clams.at)).toBeGreaterThan(4.5);
    }
  });
});

describe("round the edge of the Clam Garden", () => {
  it("has mussels in bunches on stones, off the tracks and off Kotako", () => {
    expect(MUSSEL_STONES_AT).toHaveLength(5);

    for (const stone of MUSSEL_STONES_AT) {
      expect(reachIn(PATCH, stone)).toBeGreaterThan(1);
      expect(nearestOnTracks(stone).distance).toBeGreaterThan(5);
      expect(apart(stone, eatenFrom)).toBeGreaterThan(8);
      expect(apart(stone, SEATS.clams.at)).toBeGreaterThan(8);
    }
  });

  it("has sea grass along the far edge, away from where the tracks come in", () => {
    expect(SEA_GRASS_AT).toHaveLength(13);

    for (const tuft of SEA_GRASS_AT) {
      expect(tuft.y).toBeLessThan(PATCH.y);
      expect(reachIn(PATCH, tuft)).toBeGreaterThan(0.9);
      expect(nearestOnTracks(tuft).distance).toBeGreaterThan(5);
    }

    expect(garden.growing.positions.length).toBeGreaterThan(0);
  });
});
