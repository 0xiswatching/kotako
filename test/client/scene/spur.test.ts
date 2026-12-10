import { describe, expect, it } from "bun:test";

import { createGround, heightAt } from "../../../src/client/scene/ground.ts";
import {
  METRES_PER_UNIT,
  SPUR,
  alongSpur,
  onSpur,
  toGround,
} from "../../../src/client/scene/island.ts";
import { FERRY_BERTH, SEATS, SPOTS } from "../../../src/client/scene/layout.ts";
import {
  SEA_WHIP,
  SEA_WHIP_PALE,
  STONE_PALE,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { createSite } from "../../../src/client/scene/site.ts";
import {
  MEETING_ALONG,
  STONES,
  WHIPS,
  buildSpur,
  stoneOutline,
} from "../../../src/client/scene/spur.ts";
import { yearOf } from "../../../src/world/year.ts";

const HALF_WIDTH = SPUR.halfWidth * METRES_PER_UNIT;
const LENGTH = SPUR.length * METRES_PER_UNIT;
const START = SPUR.start * METRES_PER_UNIT;

/** One corner of what is built, along and across the spur and how high. */
interface Corner {
  along: number;
  across: number;
  up: number;
  colour: readonly number[];
}

const cornersOf = ({
  colours,
  positions,
}: {
  colours: readonly number[];
  positions: readonly number[];
}): Corner[] => {
  const origin = toGround(onSpur(0, 0));
  const found: Corner[] = [];

  for (let index = 0; index < positions.length; index += 3) {
    const east = (positions[index] ?? 0) - origin.x;
    const south = (positions[index + 2] ?? 0) - origin.z;

    found.push({
      across: -east * Math.sin(SPUR.angle) + south * Math.cos(SPUR.angle),
      along: east * Math.cos(SPUR.angle) + south * Math.sin(SPUR.angle),
      colour: colours.slice(index, index + 3),
      up: positions[index + 1] ?? 0,
    });
  }

  return found;
};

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

const site = createSite(createGround(), yearOf(0));

buildSpur(site);

const rock = cornersOf(site.solid);
const whips = cornersOf(site.growing);

describe("the spur at the Pass", () => {
  it("is rock all the way along, a length at a time, with no gap between", () => {
    expect(STONES).toBe(8);

    for (let index = 0; index < STONES; index += 1) {
      const alongs = stoneOutline(index).map(([along]) => along);
      const next = stoneOutline(index + 1).map(([along]) => along);

      expect(Math.min(...alongs)).toBeLessThan(START + index * 2.4);

      if (index < STONES - 1) {
        expect(Math.max(...alongs)).toBeGreaterThan(Math.min(...next));
      }
    }

    expect(
      Math.max(...stoneOutline(STONES - 1).map(([along]) => along))
    ).toBeCloseTo(LENGTH + 0.12, 6);
  });

  it("reaches past the flat of its top on both sides, wherever Kotako can stand", () => {
    for (let index = 0; index < STONES; index += 1) {
      for (const [, across] of stoneOutline(index)) {
        expect(Math.abs(across)).toBeGreaterThan(HALF_WIDTH);
        expect(Math.abs(across)).toBeLessThan(HALF_WIDTH + 0.45);
      }
    }
  });

  it("is worn flat on top, at the height Kotako stands on it", () => {
    const top = rock.filter(
      ({ across, along, colour }) =>
        isShadeOf(colour, STONE_PALE) &&
        Math.abs(across) < HALF_WIDTH - 0.2 &&
        along > START + 0.2 &&
        along < LENGTH - 0.2
    );

    expect(top.length).toBeGreaterThan(0);
    expect(Math.max(...top.map(({ up }) => up))).toBeLessThan(SPUR.top + 1e-6);
    expect(Math.min(...top.map(({ up }) => up))).toBeGreaterThan(
      SPUR.top - 0.02
    );
    expect(Math.max(...rock.map(({ up }) => up))).toBeLessThan(SPUR.top + 0.9);
  });

  it("stands on the sea floor all the way out, with none of its underside showing", () => {
    const lowest = Math.min(...rock.map(({ up }) => up));
    const end = heightAt(onSpur(SPUR.length, 0));

    expect(end).toBeLessThan(-3);
    expect(lowest).toBeLessThan(end - 0.3);
  });

  it("has steps of rock against its sides, below its top", () => {
    const beside = rock.filter(
      ({ across, up }) => Math.abs(across) > HALF_WIDTH + 0.6 && up > -0.6
    );

    expect(beside.some(({ across }) => across > 0)).toBeTruthy();
    expect(beside.some(({ across }) => across < 0)).toBeTruthy();
  });
});

describe("the sea whips on the spur", () => {
  it("grow along both edges of its top, inside the edge", () => {
    expect(WHIPS.length).toBeGreaterThan(10);
    expect(WHIPS.some(({ across }) => across > 0)).toBeTruthy();
    expect(WHIPS.some(({ across }) => across < 0)).toBeTruthy();

    for (const { across, along, height } of WHIPS) {
      expect(Math.abs(across)).toBeLessThan(HALF_WIDTH);
      expect(Math.abs(across)).toBeGreaterThan(HALF_WIDTH - 0.3);
      expect(along).toBeGreaterThan(START);
      expect(along).toBeLessThan(LENGTH);
      expect(height).toBeLessThanOrEqual(1.3);
    }
  });

  it("are all bent the same way, out along the spur", () => {
    // Each is the colour of a sea whip, somewhere from its deep to its pale.
    const [red = 0, green = 0] = whips[0]?.colour ?? [];

    expect(whips.length).toBeGreaterThan(0);
    expect(red).toBeGreaterThan(SEA_WHIP[0] * 0.9);
    expect(green).toBeGreaterThan(SEA_WHIP[1] * 0.9);
    expect(green).toBeLessThan(SEA_WHIP_PALE[1] * 1.1);

    for (const [index, { across, along }] of WHIPS.entries()) {
      const mine = whips.filter(
        (corner) =>
          Math.abs(corner.across - across) < 0.12 &&
          corner.along > along - 0.1 &&
          corner.along < along + 0.6
      );

      const [tip] = mine.toSorted((one, other) => other.up - one.up);

      expect(tip?.along ?? 0, `whip ${index}`).toBeGreaterThan(along + 0.15);
    }
  });

  it("leave Kotako a clear sight of the turtle, and room to sit", () => {
    const meeting = SPOTS.greet?.at ?? onSpur(0, 0);
    const berth = alongSpur(FERRY_BERTH);
    const seat = alongSpur(SEATS.pass.at);

    expect(alongSpur(meeting).along).toBeCloseTo(MEETING_ALONG, 6);

    const between = WHIPS.filter(
      ({ across, along }) =>
        Math.sign(across) === Math.sign(berth.across) &&
        Math.abs(along - MEETING_ALONG * METRES_PER_UNIT) < 2.4
    );

    expect(between).toStrictEqual([]);

    for (const { across, along } of WHIPS) {
      const off = Math.hypot(
        along - seat.along * METRES_PER_UNIT,
        across - seat.across * METRES_PER_UNIT
      );

      expect(off).toBeGreaterThan(0.6);
    }
  });

  it("move in the water at their tips and not at their feet", () => {
    const { sways, positions } = site.growing;

    const feet = sways.filter(
      (_, index) => (positions[index * 3 + 1] ?? 0) < SPUR.top + 0.05
    );

    expect(Math.max(...feet)).toBeLessThan(0.01);
    expect(Math.max(...sways)).toBeGreaterThan(0.1);
    expect(Math.max(...sways)).toBeLessThan(0.3);
  });
});
