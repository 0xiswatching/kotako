import { describe, expect, it } from "bun:test";

import {
  FERRY_LENGTH,
  buildFerry,
  ferryAt,
  ferryDistance,
  ferryOn,
  ferryThrough,
} from "../../../src/client/scene/ferry.ts";
import type { Ferry } from "../../../src/client/scene/ferry.ts";
import {
  SPUR,
  METRES_PER_UNIT,
  alongSpur,
  isOnSpur,
} from "../../../src/client/scene/island.ts";
import { createForm } from "../../../src/client/scene/kit.ts";
import type { Form } from "../../../src/client/scene/kit.ts";
import {
  FERRY_BERTH,
  FERRY_OFFING,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import {
  EYE,
  TURTLE_BELLY,
  TURTLE_SKIN,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { offIslets } from "../../../src/client/scene/shoreline.ts";
import type { Activity } from "../../../src/world/activities.ts";
import type { Point } from "../../../src/world/map.ts";

/** How far the middle of the ferry stays from any rock, in map units. */
const CLEAR_OF_ROCK = 30;

const visit: Activity = {
  endsAt: 100_000,
  kind: "greet",
  placeId: "pass",
  startedAt: 0,
};

/** How finely a visit is cut up to follow the ferry through it. */
const STEPS = 2000;

/** The ferry at every step of a visit, first to last. */
const THROUGHOUT: readonly Ferry[] = Array.from(
  { length: STEPS + 1 },
  (_, step) => ferryThrough(step / STEPS)
);

/** The steps of a visit, each with the one before it. */
const MOVES = THROUGHOUT.slice(1).map((after, index) => ({
  after,
  before: THROUGHOUT[index] ?? after,
  progress: (index + 1) / STEPS,
}));

/** How much of the way it is pointing it is also going: 1 is dead ahead. */
const headway = (before: Ferry, after: Ferry): number => {
  const moved = Math.hypot(after.x - before.x, after.y - before.y) || 1;

  return (
    (Math.cos(after.heading) * (after.x - before.x) +
      Math.sin(after.heading) * (after.y - before.y)) /
    moved
  );
};

/** Half the ferry's length, in map units. */
const HALF_LENGTH = FERRY_LENGTH / 2 / METRES_PER_UNIT;

/** How far a point is from the nearest of the spur, in map units. */
const offSpur = (point: Point): number => {
  const { across, along } = alongSpur(point);

  return Math.hypot(
    Math.max(0, along - SPUR.length),
    Math.max(0, Math.abs(across) - SPUR.halfWidth)
  );
};

/** How near the spur the ferry comes: its bow, its middle or its stern. */
const clearOfSpur = (ferry: Ferry): number =>
  Math.min(
    ...[-1, 0, 1].map((end) =>
      offSpur({
        x: ferry.x + Math.cos(ferry.heading) * HALF_LENGTH * end,
        y: ferry.y + Math.sin(ferry.heading) * HALF_LENGTH * end,
      })
    )
  );

/** Whether the ferry is neither bow to the shore nor bow to the sea. */
const isSwinging = ({ after }: (typeof MOVES)[number]): boolean =>
  Math.abs(Math.cos(after.heading - SPUR.angle)) < 0.98;

describe("the ferry", () => {
  it("comes in, ties up for most of the visit, and goes out again", () => {
    expect(ferryDistance(0)).toBe(1);
    expect(ferryDistance(0.15)).toBeGreaterThan(0);
    expect(ferryDistance(0.3)).toBe(0);
    expect(ferryDistance(0.75)).toBe(0);
    expect(ferryDistance(1)).toBeCloseTo(1);
  });

  it("is only there while Kotako is meeting it", () => {
    const idle: Activity = { ...visit, kind: "idle" };

    expect(ferryAt(idle, 50_000)).toBeNull();
    expect(ferryAt({ ...visit, endsAt: null }, 50_000)).toBeNull();
    expect(ferryAt(visit, 50_000)).toMatchObject(FERRY_BERTH);
    expect(ferryAt(visit, 0)).toMatchObject(FERRY_OFFING);
  });

  it("ties up beside the spur, not on it, where Kotako stands to meet it", () => {
    const greet = SPOTS.greet?.at ?? FERRY_BERTH;

    expect(isOnSpur(FERRY_BERTH)).toBeFalsy();
    expect(isOnSpur(greet)).toBeTruthy();
    expect(
      Math.hypot(FERRY_BERTH.x - greet.x, FERRY_BERTH.y - greet.y)
    ).toBeLessThan(30);
  });

  it("keeps well off every islet, all the way in and out", () => {
    const closest = Math.min(
      ...Array.from({ length: 401 }, (_, step) =>
        offIslets(ferryOn(step / 400))
      )
    );

    // Its own width and half as much again, on the side nearest the rock.
    expect(closest).toBeGreaterThan(CLEAR_OF_ROCK);
  });

  it("comes in bow first and lies along the spur once it is tied up", () => {
    const tiedUp = ferryOn(0);
    const farOut = ferryOn(1);

    expect(Math.cos(tiedUp.heading - (SPUR.angle + Math.PI))).toBeCloseTo(1);
    // Far out, its bow is still more towards the berth than away from it.
    expect(
      Math.cos(farOut.heading) * (FERRY_BERTH.x - farOut.x) +
        Math.sin(farOut.heading) * (FERRY_BERTH.y - farOut.y)
    ).toBeGreaterThan(0);
  });

  it("leaves bow first, and does not go out backwards", () => {
    const gone = MOVES.filter(({ progress }) => progress > 0.9);
    const last = THROUGHOUT.at(-1) ?? ferryOn(1);

    expect(
      gone.every(({ after, before }) => headway(before, after) > 0.99)
    ).toBeTruthy();
    // Out at sea, its bow is away from the berth it left.
    expect(
      Math.cos(last.heading) * (last.x - FERRY_BERTH.x) +
        Math.sin(last.heading) * (last.y - FERRY_BERTH.y)
    ).toBeGreaterThan(0);
  });

  it("backs off its berth before it swings round, well clear of the spur", () => {
    const leaving = MOVES.filter(({ progress }) => progress > 0.5);
    const swinging = leaving.filter((move) => isSwinging(move));
    const [first] = swinging;

    // It is going astern when the swing begins, and it has left the berth.
    expect(swinging.length).toBeGreaterThan(0);
    expect(
      headway(first?.before ?? ferryOn(0), first?.after ?? ferryOn(0))
    ).toBeLessThan(0);
    // Three metres of water between the spur and either end of it.
    expect(
      Math.min(...swinging.map(({ after }) => clearOfSpur(after)))
    ).toBeGreaterThan(3 / METRES_PER_UNIT);
  });

  it("goes steadily out once it has left, and never back towards the berth", () => {
    const outs = Array.from({ length: 241 }, (_, step) =>
      ferryDistance(0.76 + (step / 240) * 0.24)
    );

    expect(
      outs.every((out, index) => out >= (outs[index - 1] ?? 0))
    ).toBeTruthy();
  });

  it("neither jumps nor spins anywhere in a visit", () => {
    // A visit is ten minutes, so each step is under a third of a second.
    const SECONDS = 600 / STEPS;

    const fastest = Math.max(
      ...MOVES.map(
        ({ after, before }) =>
          (Math.hypot(after.x - before.x, after.y - before.y) *
            METRES_PER_UNIT) /
          SECONDS
      )
    );

    const quickest = Math.max(
      ...MOVES.map(
        ({ after, before }) =>
          Math.abs(after.heading - before.heading) / SECONDS
      )
    );

    // No faster than eight metres a second, nor than eight degrees a second.
    expect(fastest).toBeLessThan(8);
    expect(quickest).toBeLessThan((8 * Math.PI) / 180);
  });

  it("turns no more sharply than a boat its size could", () => {
    let sharpest = 0;

    for (let step = 1; step <= 400; step += 1) {
      const before = ferryOn((step - 1) / 400);
      const after = ferryOn(step / 400);
      const moved = Math.hypot(after.x - before.x, after.y - before.y);

      const turned = Math.abs(
        Math.atan2(
          Math.sin(after.heading - before.heading),
          Math.cos(after.heading - before.heading)
        )
      );

      sharpest = Math.max(sharpest, turned / moved);
    }

    // No tighter than a circle twenty-four metres across, three of its lengths.
    expect(sharpest).toBeLessThan(1 / 60);
  });
});

/** The ferry as it is built: all of it that is not glass, and its glass. */
const built = () => {
  const hull = createForm();
  const glass = createForm();
  buildFerry(hull, glass);

  return { glass, hull };
};

/** A corner of a facet: how far towards the bow, up, and to starboard. */
interface Corner {
  x: number;
  y: number;
  z: number;
}

/** One facet of a form: its three corners, and its colour. */
interface Facet {
  corners: readonly [Corner, Corner, Corner];
  colour: Rgb;
}

const CORNER = 3;
const FACET = CORNER * 3;

const cornerAt = (positions: readonly number[], index: number): Corner => ({
  x: positions[index] ?? 0,
  y: positions[index + 1] ?? 0,
  z: positions[index + 2] ?? 0,
});

const facetsOf = ({ colours, positions }: Form): Facet[] => {
  const facets: Facet[] = [];

  for (let index = 0; index < positions.length; index += FACET) {
    const [red = 0, green = 0, blue = 0] = colours.slice(index, index + CORNER);

    facets.push({
      colour: [red, green, blue],
      corners: [
        cornerAt(positions, index),
        cornerAt(positions, index + CORNER),
        cornerAt(positions, index + CORNER * 2),
      ],
    });
  }

  return facets;
};

const cornersOf = (form: Form): Corner[] =>
  facetsOf(form).flatMap((facet) => facet.corners);

/** The least and the most of a row of numbers. */
const spanOf = (values: readonly number[]): readonly [number, number] => [
  Math.min(...values),
  Math.max(...values),
];

/** How high some facets are, on the whole, by their first corners. */
const heightOf = (facets: readonly Facet[]): number =>
  facets.reduce((sum, { corners: [a] }) => sum + a.y, 0) / facets.length;

/** Whether a facet is painted one colour of the island's exactly. */
const isPainted = ({ colour }: Facet, paint: Rgb): boolean =>
  colour.join(",") === paint.join(",");

describe("the turtle as it is built", () => {
  it("is built about its own middle from side to side, as long as it is said to be", () => {
    const corners = cornersOf(built().hull);
    const [tail, nose] = spanOf(corners.map(({ x }) => x));
    const [left, right] = spanOf(corners.map(({ z }) => z));

    expect(right).toBeCloseTo(-left);
    expect(nose - tail).toBeGreaterThan(FERRY_LENGTH * 0.9);
    expect(nose - tail).toBeLessThan(FERRY_LENGTH * 1.05);
    // Its flippers reach out as far as it is long.
    expect((right - left) / (nose - tail)).toBeCloseTo(1, 0);
  });

  it("has a shell that is green above and pale underneath", () => {
    const { hull } = built();

    const pale = facetsOf(hull).filter((facet) =>
      isPainted(facet, TURTLE_BELLY)
    );

    const green = facetsOf(hull).filter(
      ({ colour: [red, grass, blue] }) => grass > red && grass > blue * 1.3
    );

    expect(pale.length).toBeGreaterThan(10);
    expect(green.length).toBeGreaterThan(pale.length);
    expect(heightOf(green)).toBeGreaterThan(heightOf(pale) + 0.1);
  });

  it("has flat flippers and a tail, each seen from above and from below", () => {
    const { hull } = built();

    // Two long flippers, two short ones and a tail: skin above, pale below.
    const above = facetsOf(hull).filter((facet) =>
      isPainted(facet, TURTLE_SKIN)
    );

    const reach = Math.max(
      ...above.flatMap(({ corners }) => corners.map(({ z }) => Math.abs(z)))
    );

    const thick = Math.max(
      ...above.flatMap(({ corners }) => corners.map(({ y }) => Math.abs(y)))
    );

    expect(above).toHaveLength(5);
    expect(reach).toBeGreaterThan(1.5);
    expect(thick).toBeLessThan(0.15);
  });

  it("carries its head out in front, with a dark eye on each side of it", () => {
    const { glass: eyes, hull } = built();
    const [, nose] = spanOf(cornersOf(hull).map(({ x }) => x));
    const seen = cornersOf(eyes);

    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter(({ z }) => z < 0)).toHaveLength(
      seen.filter(({ z }) => z > 0).length
    );
    expect(Math.min(...seen.map(({ x }) => x))).toBeGreaterThan(nose - 0.45);
    expect(
      facetsOf(eyes).filter((facet) => !isPainted(facet, EYE))
    ).toStrictEqual([]);
  });
});
