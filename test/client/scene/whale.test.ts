import { describe, expect, it } from "bun:test";

import { BufferAttribute, MeshLambertMaterial } from "three";

import { heightAt } from "../../../src/client/scene/ground.ts";
import { toMap } from "../../../src/client/scene/island.ts";
import type { Vec } from "../../../src/client/scene/kit.ts";
import {
  CATCHLIGHT,
  EYE,
  WHALE_BACK,
  WHALE_BACK_DEEP,
  WHALE_BELLY,
  WHALE_BLUSH,
  WHALE_GROOVE,
  shade,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import {
  CALF_LONG,
  WHALES,
  WHALE_LONG,
  WHALE_ROUND,
  createWhales,
  place,
  whaleAt,
  whaleForm,
} from "../../../src/client/scene/whale.ts";
import type { Whale } from "../../../src/client/scene/whale.ts";

/** How often the whale is looked at through one round of the reef, in seconds. */
const EVERY = 0.5;

const MOMENTS = Array.from(
  { length: WHALE_ROUND / EVERY },
  (_, index) => index * EVERY
);

/** How far out a number may be once the graphics card's copy is read back. */
const ROUNDING = 1e-4;

const between = (one: Vec, other: Vec): number =>
  Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]);

const overGround = (one: Vec, other: Vec): number =>
  Math.hypot(one[0] - other[0], one[2] - other[2]);

/** The least and the most of a row of numbers. */
const spanOf = (numbers: readonly number[]): readonly [number, number] => {
  let least = Number.POSITIVE_INFINITY;
  let most = Number.NEGATIVE_INFINITY;

  for (const number of numbers) {
    least = Math.min(least, number);
    most = Math.max(most, number);
  }

  return [least, most];
};

/** Its belly as it is drawn: lighter than its colour, as little light gets under it. */
const BELLY = shade(WHALE_BELLY, 1.4);
const GROOVE = shade(WHALE_GROOVE, 1.4);

/** The line of its mouth. */
const LIP = shade(WHALE_BACK_DEEP, 0.42);

/** One facet of the whale as it is built: its three corners and its colour. */
interface Facet {
  corners: readonly [Vec, Vec, Vec];
  colour: string;
}

const named = (colour: Rgb): string => colour.join(",");

const FACETS: readonly Facet[] = (() => {
  const { colours, positions } = whaleForm();
  const facets: Facet[] = [];

  const cornerAt = (from: number): Vec => [
    positions[from] ?? 0,
    positions[from + 1] ?? 0,
    positions[from + 2] ?? 0,
  ];

  for (let from = 0; from < positions.length; from += 9) {
    facets.push({
      colour: [colours[from], colours[from + 1], colours[from + 2]].join(","),
      corners: [cornerAt(from), cornerAt(from + 3), cornerAt(from + 6)],
    });
  }

  return facets;
})();

/** Every corner of the facets of one colour. */
const cornersIn = (colour: Rgb): Vec[] =>
  FACETS.filter((facet) => facet.colour === named(colour)).flatMap(
    (facet) => facet.corners
  );

/** The way a facet faces, as how far up it looks: 1 is straight up. */
const looksUp = ({ corners: [a, b, c] }: Facet): number => {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;

  return ny / Math.hypot(nx, ny, nz);
};

/** How far to its side a corner is. */
const sideOf = (corner: Vec): number => corner[2];

/** How high some corners are, taken together. */
const mean = (corners: readonly Vec[]): number =>
  corners.reduce((sum, [, up]) => sum + up, 0) / corners.length;

/** How far east every corner of a written whale is, and how far south. */
const xs = (positions: Float32Array): number[] =>
  Array.from({ length: positions.length / 3 }, (_, index) =>
    Number(positions[index * 3])
  );

const zs = (positions: Float32Array): number[] =>
  Array.from({ length: positions.length / 3 }, (_, index) =>
    Number(positions[index * 3 + 2])
  );

/** A whale lying still at the middle of the scene, a metre long. */
const STILL: Whale = {
  at: [0, 0, 0],
  heading: 0,
  long: 1,
  pitch: 0,
  roll: 0,
  stroke: 0,
};

/** The whale as it is built, and as it is written out for one moment. */
const written = (whale: Whale): Float32Array => {
  const still = new Float32Array(whaleForm().positions);
  const positions = new Float32Array(still.length);
  place(still, 0, whale, positions);

  return positions;
};

/** How high the corners of a written whale are that began so far along it. */
const heightsAt = (
  positions: Float32Array,
  from: number,
  to: number
): number[] => {
  const still = whaleForm().positions;
  const heights: number[] = [];

  for (let corner = 0; corner < still.length; corner += 3) {
    const along = still[corner] ?? 0;

    if (along >= from && along <= to) {
      heights.push((positions[corner + 1] ?? 0) - (still[corner + 1] ?? 0));
    }
  }

  return heights;
};

describe("the whale's round of the reef", () => {
  it("comes back to where it began, a round later", () => {
    const first = whaleAt("mother", 12);
    const again = whaleAt("mother", 12 + WHALE_ROUND);

    expect(between(first.at, again.at)).toBeLessThan(1e-6);
    expect(Math.cos(first.heading - again.heading)).toBeCloseTo(1, 6);
    // The calf is back at her side, though not at the very spot it was.
    expect(
      between(whaleAt("calf", 12).at, whaleAt("calf", 12 + WHALE_ROUND).at)
    ).toBeLessThan(2.5);
  });

  it("goes over the middle of the reef twice in a round, and out to both ends", () => {
    const [west, east] = spanOf(
      MOMENTS.map((seconds) => whaleAt("mother", seconds).at[0])
    );

    const [north, south] = spanOf(
      MOMENTS.map((seconds) => whaleAt("mother", seconds).at[2])
    );

    expect(overGround(whaleAt("mother", 0).at, [0, 0, 0])).toBeLessThan(1e-6);
    expect(
      overGround(whaleAt("mother", WHALE_ROUND / 2).at, [0, 0, 0])
    ).toBeLessThan(1e-6);
    expect([Math.round(west), Math.round(east)]).toStrictEqual([-74, 74]);
    expect([Math.round(north), Math.round(south)]).toStrictEqual([-40, 40]);
  });

  it("keeps well over the reef, the hill and all, with its belly", () => {
    const clear = MOMENTS.flatMap((seconds) =>
      WHALES.map((who) => {
        const { at, long } = whaleAt(who, seconds);

        return at[1] - long * 0.19 - heightAt(toMap(at[0], at[2]));
      })
    );

    expect(spanOf(clear)[0]).toBeGreaterThan(3);
  });

  it("swims slowly, and never stops", () => {
    const speeds = MOMENTS.map(
      (seconds) =>
        overGround(
          whaleAt("mother", seconds).at,
          whaleAt("mother", seconds + EVERY).at
        ) / EVERY
    );

    const [slowest, fastest] = spanOf(speeds);

    expect(slowest).toBeGreaterThan(1);
    expect(fastest).toBeLessThan(2.5);
  });

  it("faces the way it is going", () => {
    const off = MOMENTS.map((seconds) => {
      const { at, heading } = whaleAt("mother", seconds);
      const next = whaleAt("mother", seconds + EVERY).at;
      const going = Math.atan2(next[2] - at[2], next[0] - at[0]);

      return Math.cos(going - heading);
    });

    expect(spanOf(off)[0]).toBeGreaterThan(0.999);
  });

  it("leans into its turns a little, and noses up and down a little", () => {
    const whales = MOMENTS.map((seconds) => whaleAt("mother", seconds));
    const [left, right] = spanOf(whales.map(({ roll }) => roll));
    const [down, up] = spanOf(whales.map(({ pitch }) => pitch));

    expect(left).toBeLessThan(-0.15);
    expect(left).toBeGreaterThanOrEqual(-0.3);
    expect(right).toBeGreaterThan(0.15);
    expect(right).toBeLessThanOrEqual(0.3);
    expect(down).toBeLessThan(-0.02);
    expect(up).toBeGreaterThan(0.02);
    expect(Math.max(-down, up)).toBeLessThan(0.15);

    // A turn to its right is one that takes its heading on round.
    const against = MOMENTS.filter((seconds) => {
      const turned = Math.sin(
        whaleAt("mother", seconds + EVERY).heading -
          whaleAt("mother", seconds).heading
      );

      return turned * whaleAt("mother", seconds).roll < 0;
    });

    expect(against).toStrictEqual([]);
  });

  it("has its calf at its side: near, a little below, and never touching", () => {
    const apart = MOMENTS.map((seconds) =>
      between(whaleAt("mother", seconds).at, whaleAt("calf", seconds).at)
    );

    const below = MOMENTS.map(
      (seconds) =>
        whaleAt("mother", seconds).at[1] - whaleAt("calf", seconds).at[1]
    );

    expect(spanOf(apart)[0]).toBeGreaterThan(3);
    expect(spanOf(apart)[1]).toBeLessThan(6.5);
    expect(spanOf(below)[0]).toBeGreaterThan(0.5);
  });

  it("is a big whale and a small one, the small one beating its tail faster", () => {
    const mother = whaleAt("mother", 10);
    const calf = whaleAt("calf", 10);

    expect([mother.long, calf.long]).toStrictEqual([WHALE_LONG, CALF_LONG]);
    expect(CALF_LONG).toBeLessThan(WHALE_LONG / 2);
    expect(calf.stroke).toBeGreaterThan(mother.stroke);
  });
});

describe("the whale as it is built", () => {
  it("is a metre from its nose to the tips of its flukes, more or less", () => {
    const [tail, nose] = spanOf(
      FACETS.flatMap(({ corners }) => corners.map(([along]) => along))
    );

    expect(nose).toBeCloseTo(0.5, 6);
    expect(tail).toBeCloseTo(-0.575, 6);
  });

  it("is round and fat: over a third as high and as wide as it is long", () => {
    const body = [...cornersIn(WHALE_BACK), ...cornersIn(BELLY)].filter(
      ([along]) => along > -0.1 && along < 0.3
    );

    const [low, high] = spanOf(body.map(([, up]) => up));

    const [left, right] = spanOf(
      cornersIn(WHALE_BACK)
        .filter(([along]) => along > -0.08 && along < 0.3)
        .map(sideOf)
    );

    expect(high - low).toBeGreaterThan(0.34);
    expect(right - left).toBeGreaterThan(0.36);
  });

  it("is the same on both of its sides", () => {
    const sides = FACETS.map(({ corners }) =>
      corners.reduce((sum, corner) => sum + sideOf(corner), 0)
    );

    const left = sides.filter((side) => side < -ROUNDING).length;
    const right = sides.filter((side) => side > ROUNDING).length;

    expect(left).toBe(right);
    expect(left).toBeGreaterThan(40);
  });

  it("has a blue back over a pale belly, with a groove down each side of that", () => {
    const backs = FACETS.filter(
      ({ colour }) =>
        colour === named(WHALE_BACK_DEEP) || colour === named(WHALE_BACK)
    );

    const grooves = cornersIn(GROOVE);

    expect(backs.length).toBeGreaterThan(60);
    expect(mean(cornersIn(WHALE_BACK_DEEP))).toBeGreaterThan(0.05);
    expect(mean(cornersIn(BELLY))).toBeLessThan(-0.03);
    expect(mean(grooves)).toBeLessThan(-0.08);
    expect(spanOf(grooves.map(([along]) => along))[0]).toBeGreaterThan(-0.3);
    expect(spanOf(grooves.map(sideOf))[0]).toBeLessThan(-0.05);
    expect(spanOf(grooves.map(sideOf))[1]).toBeGreaterThan(0.05);
  });

  it("has a small dark eye on each side of its head, with a light in it", () => {
    const eyes = cornersIn(EYE);
    const lights = cornersIn(CATCHLIGHT);
    const [back, front] = spanOf(eyes.map(([along]) => along));
    const [low, high] = spanOf(eyes.map(([, up]) => up));

    expect(back).toBeGreaterThan(0.3);
    expect(front).toBeLessThan(0.37);
    expect(high - low).toBeLessThan(0.06);
    expect(eyes.filter((corner) => sideOf(corner) > 0)).toHaveLength(
      eyes.length / 2
    );
    expect(lights).toHaveLength(12);
    expect(
      lights.every(
        ([along, up]) => along > 0.335 && up > spanOf([low, high])[0]
      )
    ).toBeTruthy();
  });

  it("has a mouth that turns up at its corner, under the eye, and pink in its cheek", () => {
    const eyeHigh = spanOf(cornersIn(EYE).map(([, up]) => up));

    const mouth = cornersIn(LIP);
    const corner = mouth.filter(([along]) => along < 0.36);
    const chin = mouth.filter(([along]) => along > 0.41 && along < 0.47);
    const blush = cornersIn(WHALE_BLUSH);

    expect(mouth.length).toBeGreaterThan(0);
    expect(mean(corner)).toBeGreaterThan(mean(chin) + 0.02);
    expect(mean(corner)).toBeLessThan(eyeHigh[0]);
    expect(blush).toHaveLength(24);
    expect(spanOf(blush.map(([, up]) => up))[1]).toBeLessThan(eyeHigh[0]);
  });

  it("has flippers that are blue from above and pale from below, and so its flukes", () => {
    const blades = FACETS.filter(({ corners }) =>
      corners.some(([along, , side]) => Math.abs(side) > 0.2 || along < -0.5)
    );

    const fromAbove = blades.filter((facet) => looksUp(facet) > 0.3);
    const fromBelow = blades.filter((facet) => looksUp(facet) < -0.3);

    expect(fromAbove).toHaveLength(8);
    expect(fromBelow).toHaveLength(8);
    expect(new Set(fromAbove.map(({ colour }) => colour))).toStrictEqual(
      new Set([named(WHALE_BACK)])
    );
    expect(new Set(fromBelow.map(({ colour }) => colour))).toStrictEqual(
      new Set([named(BELLY)])
    );
  });
});

describe("the whale as it is drawn", () => {
  it("beats its flukes up and down, and holds its head nearly still", () => {
    const tips: number[] = [];
    const heads: number[] = [];

    for (let stroke = 0; stroke < Math.PI * 2; stroke += 0.1) {
      const positions = written({ ...STILL, stroke });
      tips.push(...heightsAt(positions, -0.6, -0.57));
      heads.push(...heightsAt(positions, 0.3, 0.5));
    }

    expect(spanOf(tips)[1] - spanOf(tips)[0]).toBeGreaterThan(0.12);
    expect(spanOf(heads)[1] - spanOf(heads)[0]).toBeLessThan(0.03);
  });

  it("rows its flippers, the tips of them the furthest", () => {
    const still = whaleForm().positions;
    const moved: number[] = [];

    for (let stroke = 0; stroke < Math.PI * 2; stroke += 0.1) {
      const positions = written({ ...STILL, stroke });

      for (let corner = 0; corner < still.length; corner += 3) {
        if (Math.abs(still[corner + 2] ?? 0) > 0.35) {
          moved.push((positions[corner + 1] ?? 0) - (still[corner + 1] ?? 0));
        }
      }
    }

    expect(spanOf(moved)[1] - spanOf(moved)[0]).toBeGreaterThan(0.08);
  });

  it("is turned the way it swims, made its own size and set where it is", () => {
    const east = written({ ...STILL, at: [5, 9, -3], long: 10 });

    const south = written({
      ...STILL,
      at: [5, 9, -3],
      heading: Math.PI / 2,
      long: 10,
    });

    expect(spanOf(xs(east))[1]).toBeCloseTo(10, 3);
    expect(spanOf(xs(east))[0]).toBeCloseTo(-0.75, 3);
    expect(spanOf(zs(south))[1]).toBeCloseTo(2, 3);
    expect(spanOf(zs(south))[0]).toBeCloseTo(-8.75, 3);
  });

  it("noses up when it climbs, and leans over when it turns", () => {
    const level = written(STILL);
    const climbing = written({ ...STILL, pitch: 0.3 });
    const leaning = written({ ...STILL, roll: 0.3 });
    const still = whaleForm().positions;
    let nose = 0;
    let rightTip = 0;
    let leftTip = 0;

    for (let corner = 0; corner < still.length; corner += 3) {
      if ((still[corner] ?? 0) === 0.5) {
        nose = Math.max(
          nose,
          (climbing[corner + 1] ?? 0) - (level[corner + 1] ?? 0)
        );
      }

      if ((still[corner + 2] ?? 0) > 0.35) {
        rightTip = (leaning[corner + 1] ?? 0) - (level[corner + 1] ?? 0);
      }

      if ((still[corner + 2] ?? 0) < -0.35) {
        leftTip = (leaning[corner + 1] ?? 0) - (level[corner + 1] ?? 0);
      }
    }

    expect(nose).toBeGreaterThan(0.12);
    // Leaning to its right, the flipper on that side goes down.
    expect(rightTip).toBeLessThan(-0.08);
    expect(leftTip).toBeGreaterThan(0.08);
  });

  it("draws the two of them as one mesh that is never left out, and throws a shadow", () => {
    const whales = createWhales(new MeshLambertMaterial());
    const corners = whaleForm().positions.length / 3;

    expect(whales.mesh.geometry.getAttribute("position").count).toBe(
      corners * WHALES.length
    );
    expect(whales.mesh.geometry.getAttribute("color").count).toBe(
      corners * WHALES.length
    );
    expect(whales.mesh.frustumCulled).toBeFalsy();
    expect(whales.mesh.castShadow).toBeTruthy();
  });

  it("is where the hour on the reef's clock has it, whatever the scene's own clock says", () => {
    const whales = createWhales(new MeshLambertMaterial());
    const places = whales.mesh.geometry.getAttribute("position");
    const corners = whaleForm().positions.length / 3;

    /** The middle of one of the two, as the mesh has it. */
    const middleOf = (which: number): Vec => {
      let x = 0;
      let z = 0;

      for (let corner = 0; corner < corners; corner += 1) {
        x += places.getX(which * corners + corner);
        z += places.getZ(which * corners + corner);
      }

      return [x / corners, 0, z / corners];
    };

    // Twenty seconds past a quarter past ten: a round is five minutes long.
    const hour = 10.25 + 20 / 3600;
    whales.update(7, hour);

    const first = [middleOf(0), middleOf(1)];

    whales.update(947, hour);

    const later = [middleOf(0), middleOf(1)];

    whales.update(947, hour + 40 / 3600);

    const moved = [middleOf(0), middleOf(1)];

    expect(
      [
        overGround(first[0] ?? STILL.at, whaleAt("mother", 20).at),
        overGround(first[1] ?? STILL.at, whaleAt("calf", 20, 7).at),
        overGround(later[0] ?? STILL.at, whaleAt("mother", 20).at),
        overGround(later[1] ?? STILL.at, whaleAt("calf", 20, 947).at),
        overGround(moved[0] ?? STILL.at, whaleAt("mother", 60).at),
        overGround(moved[1] ?? STILL.at, whaleAt("calf", 60, 947).at),
      ].filter((off) => off > 1.5)
    ).toStrictEqual([]);
    expect(
      overGround(whaleAt("mother", 20).at, whaleAt("mother", 60).at)
    ).toBeGreaterThan(40);
  });

  it("is where it was at the same hour the day after, with no jump at midnight", () => {
    const day = 24 * 3600;

    expect(day % WHALE_ROUND).toBe(0);
    expect(
      between(whaleAt("mother", day).at, whaleAt("mother", 0).at)
    ).toBeLessThan(1e-6);
  });

  it("beats its tail to the scene's clock, though the reef's clock is held", () => {
    const whales = createWhales(new MeshLambertMaterial());
    const places = whales.mesh.geometry.getAttribute("position");

    const heights = (): number[] =>
      Array.from({ length: places.count }, (_, index) => places.getY(index));

    whales.update(1, 10);

    const before = heights();

    whales.update(3, 10);

    const after = heights();

    const moved = before.map((high, index) =>
      Math.abs(high - (after[index] ?? high))
    );

    expect(spanOf(moved)[1]).toBeGreaterThan(0.3);
    expect(whaleAt("mother", 50, 3).stroke).toBe(
      whaleAt("mother", 90, 3).stroke
    );
    expect(whaleAt("mother", 50, 3).at).toStrictEqual(
      whaleAt("mother", 50, 80).at
    );
  });

  it("tells the graphics card each time it has moved, and which way every facet faces", () => {
    const whales = createWhales(new MeshLambertMaterial());
    const places = whales.mesh.geometry.getAttribute("position");
    const facings = whales.mesh.geometry.getAttribute("normal");

    const told = (): number =>
      places instanceof BufferAttribute ? places.version : Number.NaN;

    const before = told();
    whales.update(0, 10);
    whales.update(1, 10);

    const lengths = Array.from({ length: facings.count }, (_, index) =>
      Math.hypot(facings.getX(index), facings.getY(index), facings.getZ(index))
    );

    expect(told()).toBe(before + 2);
    expect(spanOf(lengths)[0]).toBeGreaterThan(1 - ROUNDING);
    expect(spanOf(lengths)[1]).toBeLessThan(1 + ROUNDING);
  });
});
