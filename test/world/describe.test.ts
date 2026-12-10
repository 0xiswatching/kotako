import { describe, expect, it } from "bun:test";

import type { Activity } from "../../src/world/activities.ts";
import { DAY_MS, HOUR, MINUTE } from "../../src/world/clock.ts";
import {
  describeDoing,
  describeDone,
  describeSeen,
  describeEnergy,
  describeMood,
  describeSky,
  describeWaking,
  describeWeather,
  placeOf,
} from "../../src/world/describe.ts";
import { RESTING_MOOD } from "../../src/world/feelings.ts";

const walk: Activity = {
  endsAt: 20_000,
  kind: "walking",
  placeId: "den",
  route: ["den", "clams", "dropoff"],
  startedAt: 0,
};

const nap: Activity = {
  endsAt: 30_000,
  kind: "nap",
  placeId: "den",
  startedAt: 0,
};

describe("describing what Kotako is doing", () => {
  it("names where a walk is heading, not where it began", () => {
    expect(placeOf(walk).id).toBe("dropoff");
    expect(describeDoing(walk)).toBe("Swimming to the Drop-off");
    expect(describeDone(walk)).toBe("Kotako reached the Drop-off.");
  });

  it("names the place where anything else happens", () => {
    expect(placeOf(nap).id).toBe("den");
    expect(describeDoing(nap)).toBe("Having a nap in the Den");
  });

  it("says that Kotako is on the phone, and where, and when it is put away", () => {
    const posting: Activity = { ...nap, kind: "posting", placeId: "shallows" };

    expect(describeDoing(posting)).toBe(
      "Writing something on the phone at the Shallows"
    );
    expect(describeDone(posting)).toBe(
      "Kotako put the phone away at the Shallows."
    );
  });

  it("names the animals Kotako is sitting with", () => {
    const watching: Activity = {
      ...nap,
      kind: "watching",
      placeId: "shallows",
    };

    expect(describeDoing(watching)).toBe("Watching the fish at the Shallows");
    expect(describeDone(watching)).toBe(
      "Kotako sat with the fish at the Shallows."
    );
  });

  it("keeps what the animals were up to for Kotako alone", () => {
    const watching: Activity = {
      ...nap,
      kind: "watching",
      placeId: "shallows",
    };

    expect(describeSeen(watching, 1)).toMatch(/^\S.+\.$/u);
    expect(describeDone(watching)).not.toContain(describeSeen(watching, 1));
    expect(describeSeen(nap, 1)).toBeNull();
  });

  it("keeps what a look round turned up for Kotako alone", () => {
    const looking: Activity = {
      ...nap,
      kind: "inspecting",
      placeId: "shallows",
    };

    expect(describeSeen(looking, 1)).toMatch(/^There is .+\.$/u);
    expect(describeDone(looking)).toBe(
      "Kotako had a good look around the Shallows."
    );
  });

  it("names the landmark Kotako is out at, or is walking out to", () => {
    const out: Activity = {
      ...walk,
      landmark: "fan",
      placeId: "dropoff",
      route: ["dropoff"],
    };

    const looking: Activity = {
      ...nap,
      kind: "inspecting",
      landmark: "fan",
      placeId: "dropoff",
    };

    expect(describeDoing(out)).toBe("Swimming to the great sea fan");
    expect(describeDone(out)).toBe("Kotako reached the great sea fan.");
    expect(describeSeen(out, 1)).toBeNull();
    expect(describeDoing(looking)).toBe(
      "Having a good look around the great sea fan"
    );
    expect(describeSeen(looking, 1)).toMatch(/^There is .+\.$/u);
  });

  it("does not say where a wander ends until Kotako has come across it", () => {
    const finding: Activity = {
      ...walk,
      finding: true,
      landmark: "anchor",
      placeId: "shallows",
      route: ["shallows"],
    };

    expect(describeDoing(finding)).toBe(
      "Wandering off the track from the Shallows"
    );
    expect(describeDoing(finding)).not.toContain("anchor");
    expect(describeDone(finding)).toBe(
      "Kotako wandered off the track from the Shallows and came across the old anchor."
    );
    expect(describeSeen(finding, 1)).toBe(
      "An old anchor, lying on its side in the sand and grown over with weed and barnacles."
    );
  });

  it("keeps what a wander round a place took in for Kotako alone", () => {
    const wandering: Activity = { ...nap, kind: "wandering", placeId: "wreck" };

    expect(describeDoing(wandering)).toBe("Having a wander round the Wreck");
    expect(describeDone(wandering)).toBe(
      "Kotako had a wander round the Wreck."
    );
    expect(describeSeen(wandering, 1)).toMatch(/^The wander took in .+\.$/u);
  });

  it("has nothing to say about pottering", () => {
    const idle: Activity = { ...nap, endsAt: null, kind: "idle" };

    expect(describeDone(idle)).toBeNull();
  });

  it("says when Kotako is at a loose end, and when Kotako is asleep", () => {
    const idle: Activity = { ...nap, endsAt: null, kind: "idle" };
    const asleep: Activity = { ...nap, kind: "sleeping" };

    expect(describeDoing(idle)).toBe("Pottering about at the Den");
    expect(describeDoing(asleep)).toBe("Fast asleep in the Den");
    expect(describeDone(asleep)).toBe("Kotako woke up.");
  });
});

describe("describing when Kotako will wake", () => {
  const BEDTIME = 1000 * DAY_MS;

  const asleepFor = (ms: number): Activity => ({
    endsAt: BEDTIME + ms,
    kind: "sleeping",
    placeId: "den",
    startedAt: BEDTIME,
  });

  it("says how long is left of a night's sleep", () => {
    const night = asleepFor(8 * HOUR);

    expect(describeWaking(night, BEDTIME)).toBe("Wakes in 8 hours");
    expect(describeWaking(night, BEDTIME + 4.5 * HOUR)).toBe(
      "Wakes in 3.5 hours"
    );
    expect(describeWaking(night, BEDTIME + 8 * HOUR - 12 * MINUTE)).toBe(
      "Wakes in 12 minutes"
    );
  });

  it("gives the wait as the watcher's own where the clock runs fast", () => {
    expect(describeWaking(asleepFor(8 * HOUR), BEDTIME, 24)).toBe(
      "Wakes in 20 minutes"
    );
  });

  it("covers a rest for want of money, which is longer than a night", () => {
    expect(describeWaking(asleepFor(38 * HOUR), BEDTIME)).toBe(
      "Wakes in 38 hours"
    );
  });

  it("says nothing of a Kotako kept in bed with no morning set", () => {
    expect(describeWaking(asleepFor(30 * DAY_MS), BEDTIME)).toBeNull();
  });

  it("says nothing of a Kotako that is up, or due up", () => {
    expect(describeWaking(nap, 0)).toBeNull();
    expect(describeWaking(walk, 0)).toBeNull();
    expect(describeWaking(asleepFor(8 * HOUR), BEDTIME + 8 * HOUR)).toBeNull();
  });
});

describe("describing how Kotako feels", () => {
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
  it("puts the sea and the time of day together", () => {
    expect(describeSky("murky", "afternoon")).toBe("Murky afternoon");
    expect(describeSky("surge", "night")).toBe("Surging night");
  });

  it("has a word for each state of the sea", () => {
    const words = (["murky", "calm", "warm", "surge"] as const).map((weather) =>
      describeWeather(weather)
    );

    expect(words).toStrictEqual(["Murky", "Calm", "Warm", "Surging"]);
  });
});
