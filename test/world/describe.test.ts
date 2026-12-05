import { describe, expect, it } from "vitest";

import type { Activity } from "../../src/world/activities.ts";
import {
  describeDoing,
  describeDone,
  describeSeen,
  describeEnergy,
  describeMood,
  describeSky,
  placeOf,
} from "../../src/world/describe.ts";
import { RESTING_MOOD } from "../../src/world/feelings.ts";

const walk: Activity = {
  endsAt: 20_000,
  kind: "walking",
  placeId: "hollow",
  route: ["hollow", "patch", "lookout"],
  startedAt: 0,
};

const nap: Activity = {
  endsAt: 30_000,
  kind: "nap",
  placeId: "hollow",
  startedAt: 0,
};

describe("describing what Pikku is doing", () => {
  it("names where a walk is heading, not where it began", () => {
    expect(placeOf(walk).id).toBe("lookout");
    expect(describeDoing(walk)).toBe("Walking to the Lookout");
    expect(describeDone(walk)).toBe("Pikku reached the Lookout.");
  });

  it("names the place where anything else happens", () => {
    expect(placeOf(nap).id).toBe("hollow");
    expect(describeDoing(nap)).toBe("Having a nap in the Hollow");
  });

  it("names the animals Pikku is sitting with", () => {
    const watching: Activity = { ...nap, kind: "watching", placeId: "cove" };

    expect(describeDoing(watching)).toBe("Watching the birds at the Cove");
    expect(describeDone(watching)).toBe(
      "Pikku sat with the birds at the Cove."
    );
  });

  it("keeps what the animals were up to for Pikku alone", () => {
    const watching: Activity = { ...nap, kind: "watching", placeId: "cove" };

    expect(describeSeen(watching)).toMatch(/^\S.+\.$/u);
    expect(describeDone(watching)).not.toContain(describeSeen(watching));
    expect(describeSeen(nap)).toBeNull();
  });

  it("has nothing to say about pottering", () => {
    const idle: Activity = { ...nap, endsAt: null, kind: "idle" };

    expect(describeDone(idle)).toBeNull();
  });
});

describe("describing how Pikku feels", () => {
  it("calls the resting mood cheerful", () => {
    expect(describeMood(RESTING_MOOD)).toBe("Cheerful");
  });

  it("has a word for every mood from best to worst", () => {
    const words = [1, 0.5, 0.2, 0, -0.3, -1].map(describeMood);

    expect(words).toStrictEqual([
      "Delighted",
      "Cheerful",
      "Content",
      "A bit flat",
      "Glum",
      "Miserable",
    ]);
  });

  it("has a word for every energy from most to least", () => {
    const words = [1, 0.4, 0, -0.3, -1].map(describeEnergy);

    expect(words).toStrictEqual([
      "Full of beans",
      "Lively",
      "Steady",
      "Tired",
      "Worn out",
    ]);
  });
});

describe("describing the sky", () => {
  it("puts the weather and the time of day together", () => {
    expect(describeSky("breezy", "afternoon")).toBe("Breezy afternoon");
    expect(describeSky("rain", "night")).toBe("Rainy night");
  });
});
