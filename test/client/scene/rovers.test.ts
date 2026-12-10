import { describe, expect, it } from "bun:test";

import { BufferAttribute, MeshLambertMaterial } from "three";

import { ROVER_LOOKS, createRovers } from "../../../src/client/scene/fish.ts";
import type { Rovers } from "../../../src/client/scene/fish.ts";
import { heightAt } from "../../../src/client/scene/ground.ts";
import {
  SPUR,
  METRES_PER_UNIT,
  isOnSpur,
  toGround,
} from "../../../src/client/scene/island.ts";
import type { Vec } from "../../../src/client/scene/kit.ts";
import { ROOFS, SEATS, clearOf } from "../../../src/client/scene/layout.ts";
import {
  CATCHLIGHT,
  EYE,
  ROVER_BAND,
  ROVER_EMBER,
  ROVER_GREEN,
  ROVER_PINK,
  ROVER_VIOLET,
  ROVER_YELLOW,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import type { Tier } from "../../../src/client/scene/quality.ts";
import {
  BANDS,
  ROVER_KINDS,
  clearOfRoofs,
  clearingsFor,
  keptOf,
  roverAt,
  roversAt,
  sidestep,
} from "../../../src/client/scene/rovers.ts";
import type { Band, Clearing } from "../../../src/client/scene/rovers.ts";
import { PLACES, PLACE_IDS } from "../../../src/world/map.ts";

/** Every way a machine may draw the picture, from all of it to the plainest. */
const TIERS: readonly Tier[] = ["full", "lean", "plain"];

/** How long the fish are watched for, and how often, in seconds. */
const WATCHED = 240;
const EVERY = 0.5;

const MOMENTS = Array.from(
  { length: WATCHED / EVERY },
  (_, index) => index * EVERY
);

/** Every fish there is on a machine that draws them all, by band and place in it. */
const EVERYONE: readonly (readonly [Band, number])[] = BANDS.flatMap((band) =>
  Array.from({ length: band.count }, (_, index) => [band, index] as const)
);

/** Where a fish is in the scene at a time: east, up and south, in metres. */
const spotAt = (
  band: Band,
  index: number,
  seconds: number,
  clear: readonly Clearing[] = []
): Vec => {
  const { at, lift } = roverAt(band, index, seconds, clear);
  const { x, z } = toGround(at);

  return [x, lift, z];
};

const between = (one: Vec, other: Vec): number =>
  Math.hypot(one[0] - other[0], one[1] - other[1], one[2] - other[2]);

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

/** A colour as the graphics card keeps it, for telling one from another. */
const kept = (colour: Rgb): string =>
  colour.map((part) => Math.fround(part)).join(",");

/** The colours the fish are drawn in, corner by corner. */
const coloursOf = (rovers: Rovers): string[] => {
  const held = rovers.mesh.geometry.getAttribute("color");

  return Array.from({ length: held.count }, (_, index) =>
    [held.getX(index), held.getY(index), held.getZ(index)].join(",")
  );
};

/** Where every corner of the fish is. */
const cornersOf = (rovers: Rovers): Vec[] => {
  const held = rovers.mesh.geometry.getAttribute("position");

  return Array.from({ length: held.count }, (_, index): Vec => [
    held.getX(index),
    held.getY(index),
    held.getZ(index),
  ]);
};

/** How many corners a fish of each kind has: three to each of its facets. */
const CORNERS = { dart: 180, puff: 180, slim: 180, stripe: 228 } as const;

/** How many corners the eyes of one fish have, and the lights in them. */
const EYE_CORNERS = 36;
const GLINT_CORNERS = 6;

const solid = (): MeshLambertMaterial =>
  new MeshLambertMaterial({ vertexColors: true });

describe("the bands of fish that rove over the reef", () => {
  it("has three at every place, of three kinds, and six more out between the places", () => {
    const kinds = PLACE_IDS.map(
      (_, index) =>
        new Set(BANDS.slice(index * 3, index * 3 + 3).map(({ kind }) => kind))
          .size
    );

    expect(BANDS).toHaveLength(PLACE_IDS.length * 3 + 6);
    expect(new Set(kinds)).toStrictEqual(new Set([3]));
    expect(new Set(BANDS.map(({ kind }) => kind))).toStrictEqual(
      new Set(ROVER_KINDS)
    );
    expect(new Set(BANDS.map(({ seed }) => seed)).size).toBe(BANDS.length);
  });

  it("is some fish and not a swarm, and fewer on a machine that draws a plainer picture", () => {
    expect(TIERS.map((tier) => [tier, roversAt(tier)])).toStrictEqual([
      ["full", 82],
      ["lean", 52],
      ["plain", 30],
    ]);
    expect(
      BANDS.filter((band) => TIERS.some((tier) => keptOf(band, tier) < 1))
    ).toStrictEqual([]);
  });

  it("keeps its three about where Kotako is to be found at a place: the place, its seat or where it wanders, and its animals", () => {
    const far = PLACE_IDS.flatMap((place, index) => {
      const open = toGround(PLACES[place]);

      return BANDS.slice(index * 3, index * 3 + 3).map(({ home }) => {
        const middle = toGround(home);

        return Math.hypot(middle.x - open.x, middle.z - open.z);
      });
    });

    // The first of each three is about the place itself, a little off it.
    const first = far.filter((_, index) => index % 3 === 0);

    expect(spanOf(far)[1]).toBeLessThan(18);
    expect(
      first.filter((off) => Math.abs(off - 1.4) < 1e-6).length
    ).toBeGreaterThan(3);
    expect(spanOf(first)[1]).toBeLessThan(6);
  });

  it("sets a round about where Kotako sits only where it sits in the open", () => {
    const seats = PLACE_IDS.map((place, index) => {
      const band = BANDS[index * 3 + 1];
      const seat = SEATS[place];
      const home = toGround(band?.home ?? seat.at);
      const sat = toGround(seat.at);

      return {
        covered: seat.covered,
        off: Math.hypot(home.x - sat.x, home.z - sat.z),
      };
    });

    const inTheOpen = seats.filter(({ covered }) => !covered);

    expect(inTheOpen).toHaveLength(3);
    expect(
      inTheOpen.filter(({ off }) => Math.abs(off - 1.4) > 1e-6)
    ).toStrictEqual([]);
    expect(
      seats.filter(({ covered, off }) => covered && off < 3)
    ).toStrictEqual([]);
  });

  it("has every round laid clear of whatever has a roof", () => {
    const moved = clearOfRoofs(ROOFS[0]?.at ?? { x: 0, y: 0 }, 3);
    const beside = ROOFS[0]?.at ?? { x: 0, y: 0 };
    const nudged = clearOfRoofs({ x: beside.x + 5, y: beside.y }, 3);
    const open = { x: 500, y: 600 };

    // One wanted in the very middle of a roof is moved out to the east of it.
    expect(moved.x).toBeGreaterThan(beside.x + 20);
    expect(moved.y).toBeCloseTo(beside.y, 6);
    // One wanted beside the middle goes on out the way it already was.
    expect(nudged.x).toBeGreaterThan(beside.x + 20);
    expect(nudged.y).toBeCloseTo(beside.y, 6);
    // One wanted in the open is left where it is.
    expect(clearOfRoofs(open, 3)).toStrictEqual(open);
  });
});

/**
 * Which way round its home a band's first fish is going: more than nothing
 * turns from east to south, and less the other way.
 */
const sweep = (one: Band): number => {
  const home = toGround(one.home);
  const [x, , z] = spotAt(one, 0, 0);
  const [nextX, , nextZ] = spotAt(one, 0, 0.5);

  return (x - home.x) * (nextZ - home.z) - (z - home.z) * (nextX - home.x);
};

describe("how a fish of them swims", () => {
  it("keeps over the sea floor, and low enough to be seen from where Kotako is watched", () => {
    const over = EVERYONE.flatMap(([band, index]) =>
      MOMENTS.filter((_, moment) => moment % 4 === 0).map((seconds) => {
        const { at, lift } = roverAt(band, index, seconds);

        return lift - heightAt(at);
      })
    );

    const [least] = spanOf(over);

    expect(least).toBeGreaterThan(0.1);
  });

  it("goes over the spur at the Pass, clear of its top and its sea whips", () => {
    const over = EVERYONE.flatMap(([band, index]) =>
      MOMENTS.filter((_, moment) => moment % 2 === 0).flatMap((seconds) => {
        const { at, lift } = roverAt(band, index, seconds);

        return isOnSpur(at) ? [lift - SPUR.top] : [];
      })
    );

    expect(over.length).toBeGreaterThan(0);
    // The sea whips stand as much as 1.3 metres over its top.
    expect(spanOf(over)[0]).toBeGreaterThan(1.3);
  });

  it("never swims under a roof, or within a hand of one", () => {
    const nearest = EVERYONE.flatMap(([band, index]) =>
      MOMENTS.filter((_, moment) => moment % 2 === 0).map((seconds) => {
        const { at } = roverAt(band, index, seconds);

        return Math.min(...ROOFS.map((roof) => clearOf(roof, at)));
      })
    );

    // A hand of the map is a square of it: a fifth of a metre.
    expect(spanOf(nearest)[0] * METRES_PER_UNIT).toBeGreaterThan(0.2);
  });

  it("keeps to its own round, about its band's home", () => {
    const strayed = EVERYONE.filter(([band, index]) => {
      const home = toGround(band.home);

      const [nearest, furthest] = spanOf(
        MOMENTS.map((seconds) => {
          const [x, , z] = spotAt(band, index, seconds);

          return Math.hypot(x - home.x, z - home.z);
        })
      );

      return nearest < band.reach * 0.25 || furthest > band.reach * 1.8;
    });

    expect(strayed).toStrictEqual([]);
  });

  it("swims at an easy pace, and never stops or jumps", () => {
    const speeds = EVERYONE.flatMap(([band, index]) =>
      MOMENTS.map(
        (seconds) =>
          between(
            spotAt(band, index, seconds),
            spotAt(band, index, seconds + EVERY)
          ) / EVERY
      )
    );

    const [slowest, fastest] = spanOf(speeds);

    expect(slowest).toBeGreaterThan(0.1);
    expect(fastest).toBeLessThan(2);
  });

  it("faces the way it is going, and noses up and down no more than a little", () => {
    const turned = EVERYONE.flatMap(([band, index]) =>
      MOMENTS.filter((_, moment) => moment % 4 === 0).map((seconds) => {
        const [x, , z] = spotAt(band, index, seconds);
        const [nextX, , nextZ] = spotAt(band, index, seconds + 0.1);
        const { heading, pitch } = roverAt(band, index, seconds);

        return {
          facing: Math.cos(Math.atan2(nextZ - z, nextX - x) - heading),
          pitch,
        };
      })
    );

    expect(spanOf(turned.map(({ facing }) => facing))[0]).toBeGreaterThan(0.9);
    expect(spanOf(turned.map(({ pitch }) => pitch))[0]).toBeGreaterThanOrEqual(
      -0.45
    );
    expect(spanOf(turned.map(({ pitch }) => pitch))[1]).toBeLessThanOrEqual(
      0.45
    );
  });

  it("goes round one way or the other, half the bands each way", () => {
    const ways = BANDS.map(({ way }) => way);

    expect(ways.filter((way) => way === 1)).toHaveLength(BANDS.length / 2);
    expect(ways.filter((way) => way === -1)).toHaveLength(BANDS.length / 2);

    const [band, other] = BANDS;

    expect(band && sweep(band) > 0).toBeTruthy();
    expect(other && sweep(other) < 0).toBeTruthy();
  });

  it("is strung out behind the one before it where a band ranges wide, each its own size", () => {
    const band = BANDS.at(-1);
    const sizes = new Set<number>();
    const apart: number[] = [];

    if (band) {
      for (let index = 0; index < band.count; index += 1) {
        sizes.add(roverAt(band, index, 30).size);

        if (index > 0) {
          apart.push(
            between(spotAt(band, index, 30), spotAt(band, index - 1, 30))
          );
        }
      }
    }

    expect(band?.spread).toBeFalsy();
    expect(sizes.size).toBe(band?.count ?? 0);
    expect(spanOf([...sizes])[0]).toBeGreaterThan(0.75);
    expect(spanOf([...sizes])[1]).toBeLessThan(1.25);
    expect(spanOf(apart)[0]).toBeGreaterThan(0.3);
    expect(spanOf(apart)[1]).toBeLessThan(3);
  });

  it("is spread all the way round its loop at a place, so that some are before Kotako whichever way it looks", () => {
    const atPlaces = BANDS.filter(({ spread }) => spread);

    // The widest any band leaves between one fish and the next, as an angle.
    const gaps = atPlaces.map((band) => {
      const home = toGround(band.home);

      const bearings = Array.from({ length: band.count }, (_, index) => {
        const [x, , z] = spotAt(band, index, 45);

        return Math.atan2(z - home.z, x - home.x);
      }).toSorted((one, other) => one - other);

      return Math.max(
        ...bearings.map((bearing, index) => {
          const next = bearings[(index + 1) % bearings.length] ?? bearing;

          return (next - bearing + Math.PI * 2) % (Math.PI * 2) || Math.PI * 2;
        })
      );
    });

    expect(atPlaces).toHaveLength(PLACE_IDS.length * 3);
    // Three fish leave no gap wider than two thirds of the way round, and two none wider than five sixths.
    expect(spanOf(gaps)[1]).toBeLessThan((Math.PI * 2 * 5) / 6);
  });

  it("beats its tail all the while", () => {
    const [band] = BANDS;

    expect(
      band && roverAt(band, 0, 11).stroke - roverAt(band, 0, 10).stroke
    ).toBeGreaterThan(5);
  });
});

describe("what the fish keep clear of", () => {
  const clearing: Clearing = { at: [10, 2, -4], least: 1, room: 2 };

  it("leaves a fish that is out of it where it is", () => {
    expect(sidestep([12, 2, -4], clearing)).toStrictEqual([12, 2, -4]);
    expect(sidestep([10, 5, -4], clearing)).toStrictEqual([10, 5, -4]);
  });

  it("moves one that is in it straight out from its middle, no nearer than it may come", () => {
    const moved = sidestep([10.5, 2, -4], clearing);

    expect(moved[0]).toBeCloseTo(11.25, 6);
    expect([moved[1], moved[2]]).toStrictEqual([2, -4]);
    expect(
      between(sidestep([10.01, 2, -4.01], clearing), clearing.at)
    ).toBeGreaterThan(1);
  });

  it("lifts one at the very middle of it over it", () => {
    expect(sidestep([10, 2, -4], clearing)).toStrictEqual([10, 3, -4]);
  });

  it("does not jump as a fish comes to the edge of it", () => {
    const [x] = sidestep([11.999, 2, -4], clearing);

    expect(x).toBeCloseTo(12, 2);
  });

  it("is Kotako's head, and whoever is looking", () => {
    const [head, glass] = clearingsFor([3, 1.7, 5], [8, 3, 9]);

    expect(head?.at).toStrictEqual([3, 2.3, 5]);
    expect(glass?.at).toStrictEqual([8, 3, 9]);
    expect(head && head.least < head.room).toBeTruthy();
    expect(glass && glass.least < glass.room).toBeTruthy();
    // The glass is kept clearer than Kotako is: a fish up against it is all there is to see.
    expect((glass?.least ?? 0) > (head?.least ?? 0)).toBeTruthy();
  });

  it("is given way to by every fish, wherever it is put in their way", () => {
    const near = EVERYONE.map(([band, index]) => {
      const at = spotAt(band, index, 20);
      const given: Clearing = { at, least: 1.2, room: 2 };

      return between(spotAt(band, index, 20, [given]), at);
    });

    expect(spanOf(near)[0]).toBeGreaterThanOrEqual(1.2 - 1e-6);
  });
});

describe("the roving fish as they are drawn", () => {
  it("draws every one of them, and fewer for a plainer picture", () => {
    const counts = TIERS.map(
      (tier) =>
        createRovers(solid(), tier).mesh.geometry.getAttribute("position").count
    );

    const wanted = TIERS.map((tier) => {
      let corners = 0;

      for (const band of BANDS) {
        corners += keptOf(band, tier) * CORNERS[band.kind];
      }

      return corners;
    });

    expect(counts).toStrictEqual(wanted);
  });

  it("is one mesh that is never left out, and throws a shadow", () => {
    const { mesh } = createRovers(solid(), "full");

    expect(mesh.frustumCulled).toBeFalsy();
    expect(mesh.castShadow).toBeTruthy();
    expect(mesh.renderOrder).toBe(0);
  });

  it("gives every fish an eye with a light in it, on each of its sides", () => {
    const colours = coloursOf(createRovers(solid(), "full"));
    const fish = roversAt("full");

    expect(colours.filter((colour) => colour === kept(EYE))).toHaveLength(
      fish * EYE_CORNERS
    );
    expect(
      colours.filter((colour) => colour === kept(CATCHLIGHT))
    ).toHaveLength(fish * GLINT_CORNERS);
  });

  it("paints each kind its own colours: bands on the stripy ones, embers on the darters' fins", () => {
    const colours = new Set(coloursOf(createRovers(solid(), "full")));

    expect(
      [
        ROVER_YELLOW,
        ROVER_BAND,
        ROVER_PINK,
        ROVER_GREEN,
        ROVER_VIOLET,
        ROVER_EMBER,
      ].filter((colour) => !colours.has(kept(colour)))
    ).toStrictEqual([]);
    expect(new Set(Object.keys(ROVER_LOOKS))).toStrictEqual(
      new Set(ROVER_KINDS)
    );
  });

  it("sets its eyes on its skin, not out in the water beside it", () => {
    const rovers = createRovers(solid(), "full");
    const corners = cornersOf(rovers);
    const colours = coloursOf(rovers);
    const [band] = BANDS;
    const count = band ? CORNERS[band.kind] : 0;
    const look = band ? ROVER_LOOKS[band.kind] : ROVER_LOOKS.stripe;
    const swimmer = band ? roverAt(band, 0, 0) : null;
    const spot = swimmer ? toGround(swimmer.at) : { x: 0, z: 0 };

    // How far to the side of the fish's own middle each corner of an eye is.
    const aside = corners
      .slice(0, count)
      .filter((_, index) => colours[index] === kept(EYE))
      .map(
        ([x, , z]) =>
          ((z - spot.z) * Math.cos(swimmer?.heading ?? 0) -
            (x - spot.x) * Math.sin(swimmer?.heading ?? 0)) /
          (swimmer?.size ?? 1)
      );

    const halfWide = (look.wide * look.long) / 2;

    expect(aside).toHaveLength(EYE_CORNERS);
    expect(spanOf(aside.map(Math.abs))[1]).toBeLessThan(halfWide * 1.2);
    expect(spanOf(aside.map(Math.abs))[0]).toBeGreaterThan(halfWide * 0.2);
  });

  it("moves them on, and has them give way to what they are to keep clear of", () => {
    const rovers = createRovers(solid(), "full");
    const held = rovers.mesh.geometry.getAttribute("position");
    const [band] = BANDS;
    const count = band ? CORNERS[band.kind] : 0;
    const before = held instanceof BufferAttribute ? held.version : Number.NaN;

    rovers.update(20);

    const free = cornersOf(rovers).slice(0, count);
    const at = band ? spotAt(band, 0, 20) : ([0, 0, 0] as const);

    rovers.update(20, [{ at, least: 1.5, room: 2.5 }]);

    const moved = cornersOf(rovers).slice(0, count);

    expect(held instanceof BufferAttribute && held.version).toBe(before + 2);
    expect(spanOf(free.map((corner) => between(corner, at)))[1]).toBeLessThan(
      0.6
    );
    expect(
      spanOf(moved.map((corner) => between(corner, at)))[0]
    ).toBeGreaterThan(0.9);
  });

  it("keeps the fish about the size the map is drawn at", () => {
    const longest = Math.max(
      ...ROVER_KINDS.map((kind) => ROVER_LOOKS[kind].long)
    );

    // No fish is as long as five squares of the map.
    expect(longest).toBeLessThan(5 * METRES_PER_UNIT);
  });
});
