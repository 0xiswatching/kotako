import { describe, expect, it } from "bun:test";

import {
  FERRY_LENGTH,
  ferryAt,
  ferryDistance,
  ferryOn,
  ferryThrough,
} from "../../../src/client/scene/ferry.ts";
import type { Ferry } from "../../../src/client/scene/ferry.ts";
import {
  JETTY,
  METRES_PER_UNIT,
  alongJetty,
  isOnJetty,
} from "../../../src/client/scene/island.ts";
import {
  FERRY_BERTH,
  FERRY_OFFING,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import { offIslets } from "../../../src/client/scene/shoreline.ts";
import type { Activity } from "../../../src/world/activities.ts";
import type { Point } from "../../../src/world/map.ts";

/** How far the middle of the ferry stays from any rock, in map units. */
const CLEAR_OF_ROCK = 30;

const visit: Activity = {
  endsAt: 100_000,
  kind: "greet",
  placeId: "jetty",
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

/** How far a point is from the nearest of the jetty, in map units. */
const offJetty = (point: Point): number => {
  const { across, along } = alongJetty(point);

  return Math.hypot(
    Math.max(0, along - JETTY.length),
    Math.max(0, Math.abs(across) - JETTY.halfWidth)
  );
};

/** How near the jetty the ferry comes: its bow, its middle or its stern. */
const clearOfJetty = (ferry: Ferry): number =>
  Math.min(
    ...[-1, 0, 1].map((end) =>
      offJetty({
        x: ferry.x + Math.cos(ferry.heading) * HALF_LENGTH * end,
        y: ferry.y + Math.sin(ferry.heading) * HALF_LENGTH * end,
      })
    )
  );

/** Whether the ferry is neither bow to the shore nor bow to the sea. */
const isSwinging = ({ after }: (typeof MOVES)[number]): boolean =>
  Math.abs(Math.cos(after.heading - JETTY.angle)) < 0.98;

describe("the ferry", () => {
  it("comes in, ties up for most of the visit, and goes out again", () => {
    expect(ferryDistance(0)).toBe(1);
    expect(ferryDistance(0.15)).toBeGreaterThan(0);
    expect(ferryDistance(0.3)).toBe(0);
    expect(ferryDistance(0.75)).toBe(0);
    expect(ferryDistance(1)).toBeCloseTo(1);
  });

  it("is only there while Pikku is meeting it", () => {
    const idle: Activity = { ...visit, kind: "idle" };

    expect(ferryAt(idle, 50_000)).toBeNull();
    expect(ferryAt({ ...visit, endsAt: null }, 50_000)).toBeNull();
    expect(ferryAt(visit, 50_000)).toMatchObject(FERRY_BERTH);
    expect(ferryAt(visit, 0)).toMatchObject(FERRY_OFFING);
  });

  it("ties up beside the jetty, not on it, where Pikku stands to meet it", () => {
    const greet = SPOTS.greet?.at ?? FERRY_BERTH;

    expect(isOnJetty(FERRY_BERTH)).toBeFalsy();
    expect(isOnJetty(greet)).toBeTruthy();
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

  it("comes in bow first and lies along the jetty once it is tied up", () => {
    const tiedUp = ferryOn(0);
    const farOut = ferryOn(1);

    expect(Math.cos(tiedUp.heading - (JETTY.angle + Math.PI))).toBeCloseTo(1);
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

  it("backs off its berth before it swings round, well clear of the jetty", () => {
    const leaving = MOVES.filter(({ progress }) => progress > 0.5);
    const swinging = leaving.filter((move) => isSwinging(move));
    const [first] = swinging;

    // It is going astern when the swing begins, and it has left the berth.
    expect(swinging.length).toBeGreaterThan(0);
    expect(
      headway(first?.before ?? ferryOn(0), first?.after ?? ferryOn(0))
    ).toBeLessThan(0);
    // Three metres of water between the jetty and either end of it.
    expect(
      Math.min(...swinging.map(({ after }) => clearOfJetty(after)))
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
