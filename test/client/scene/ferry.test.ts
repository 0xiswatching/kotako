import { describe, expect, it } from "vitest";

import { ferryAt, ferryDistance } from "../../../src/client/scene/ferry.ts";
import { isOnJetty } from "../../../src/client/scene/island.ts";
import {
  FERRY_BERTH,
  FERRY_OFFING,
  SPOTS,
} from "../../../src/client/scene/layout.ts";
import type { Activity } from "../../../src/world/activities.ts";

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
    expect(ferryAt(visit, 50_000)).toStrictEqual(FERRY_BERTH);
    expect(ferryAt(visit, 0)).toStrictEqual(FERRY_OFFING);
  });

  it("ties up beside the jetty, not on it, where Pikku stands to meet it", () => {
    const greet = SPOTS.greet?.at ?? FERRY_BERTH;

    expect(isOnJetty(FERRY_BERTH)).toBeFalsy();
    expect(isOnJetty(greet)).toBeTruthy();
    expect(
      Math.hypot(FERRY_BERTH.x - greet.x, FERRY_BERTH.y - greet.y)
    ).toBeLessThan(30);
  });
});
