import { describe, expect, it } from "bun:test";

import { BED, METRES_PER_UNIT } from "../../../src/client/scene/island.ts";
import {
  GIFTS_AT,
  LETTERBOX_AT,
  offStands,
} from "../../../src/client/scene/layout.ts";
import {
  LETTERBOX_TOP,
  LETTERS_SHOWN,
  letterboxForm,
} from "../../../src/client/scene/letterbox.ts";
import { DOORSTEP_PLACE } from "../../../src/world/gifts.ts";
import { PLACES } from "../../../src/world/map.ts";
import type { Point } from "../../../src/world/map.ts";

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/** How high the highest point of a form is. */
const topOf = (positions: readonly number[]): number => {
  let top = 0;

  for (let index = 1; index < positions.length; index += 3) {
    top = Math.max(top, positions[index] ?? 0);
  }

  return top;
};

/** How far out in front of the post a form reaches. */
const frontOf = (positions: readonly number[]): number => {
  let front = 0;

  for (let index = 2; index < positions.length; index += 3) {
    front = Math.max(front, positions[index] ?? 0);
  }

  return front;
};

describe("the doorstep", () => {
  it("is only its stack of shells with nothing on it", () => {
    const empty = letterboxForm(0);

    // Nothing stands higher than the top shell.
    expect(topOf(empty.positions)).toBeCloseTo(LETTERBOX_TOP, 6);
  });

  it("has a float up over it, and something lying over its front edge, with something on it", () => {
    const empty = letterboxForm(0);
    const full = letterboxForm(1);

    expect(topOf(full.positions)).toBeGreaterThan(LETTERBOX_TOP + 0.05);
    expect(frontOf(full.positions)).toBeGreaterThan(
      frontOf(empty.positions) + 0.15
    );
  });

  it("shows one thing for each thing waiting on it, up to a few", () => {
    const sizes = [1, 2, LETTERS_SHOWN, LETTERS_SHOWN + 6].map(
      (waiting) => letterboxForm(waiting).positions.length
    );

    expect(sizes[1]).toBeGreaterThan(sizes[0] ?? 0);
    expect(sizes[2]).toBeGreaterThan(sizes[1] ?? 0);
    expect(sizes[3]).toBe(sizes[2]);
  });

  it("is the same every time, and has a colour for every corner", () => {
    const form = letterboxForm(2);

    expect(letterboxForm(2)).toStrictEqual(form);
    expect(form.colours).toHaveLength(form.positions.length);
  });
});

describe("where the doorstep is", () => {
  it("is at the Den, a few steps from where Kotako stands there", () => {
    const steps =
      apart(LETTERBOX_AT.at, PLACES[DOORSTEP_PLACE]) * METRES_PER_UNIT;

    expect(steps).toBeGreaterThan(2);
    expect(steps).toBeLessThan(5);
  });

  it("is clear of the bed, of what Kotako kept and of where Kotako steps", () => {
    const fromBed = Math.hypot(
      (LETTERBOX_AT.at.x - BED.x) / BED.radiusX,
      (LETTERBOX_AT.at.y - BED.y) / BED.radiusY
    );

    expect(fromBed).toBeGreaterThan(1.2);
    expect(
      apart(LETTERBOX_AT.at, GIFTS_AT[DOORSTEP_PLACE]) * METRES_PER_UNIT
    ).toBeGreaterThan(0.8);
    expect(offStands(LETTERBOX_AT.at) * METRES_PER_UNIT).toBeGreaterThan(0.8);
  });

  it("has its front towards the Den", () => {
    expect(apart(LETTERBOX_AT.facing, PLACES[DOORSTEP_PLACE])).toBeLessThan(
      apart(LETTERBOX_AT.at, PLACES[DOORSTEP_PLACE])
    );
  });
});
