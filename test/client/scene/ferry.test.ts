import { describe, expect, it } from "vitest";

import {
  ferryAt,
  ferryDistance,
  ferryOn,
} from "../../../src/client/scene/ferry.ts";
import { JETTY, isOnJetty } from "../../../src/client/scene/island.ts";
import {
  FERRY_BERTH,
  FERRY_OFFING,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import { offIslets } from "../../../src/client/scene/shoreline.ts";
import type { Activity } from "../../../src/world/activities.ts";

/** How far the middle of the ferry stays from any rock, in map units. */
const CLEAR_OF_ROCK = 30;

const visit: Activity = {
  endsAt: 100_000,
  kind: "greet",
  placeId: "jetty",
  startedAt: 0,
};

describe("the ferry", () => {
  it("comes in, ties up for most of the visit, and goes out again", () => {
    expect(ferryDistance(0)).toBe(1);
    expect(ferryDistance(0.15)).toBeGreaterThan(0);
    expect(ferryDistance(0.3)).toBe(0);
    expect(ferryDistance(0.8)).toBe(0);
    expect(ferryDistance(1)).toBe(1);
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
