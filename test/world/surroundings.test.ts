import { describe, expect, it } from "vitest";

import { HOUR, dayStartOf } from "../../src/world/clock.ts";
import { LANDMARKS, LANDMARK_IDS } from "../../src/world/landmarks.ts";
import { PLACE_IDS } from "../../src/world/map.ts";
import {
  listed,
  lookAbout,
  lookAround,
  skySeen,
} from "../../src/world/surroundings.ts";
import type { Weather } from "../../src/world/weather.ts";
import { WEATHER_SLOT_MS, weatherAt } from "../../src/world/weather.ts";

const SEED = 7;

/** Six in the morning on some day, when Pikku wakes. */
const WAKING = dayStartOf(20_000);
const MID_MORNING = WAKING + 3 * HOUR;
const LATE = WAKING + 15 * HOUR;

/** Every two hours from a morning on, for a year or so. */
const SLOTS = Array.from(
  { length: 4000 },
  (_, slot) => WAKING + slot * WEATHER_SLOT_MS
);

/** A moment when the weather is one thing and was another just before. */
const turning = (from: Weather, to: Weather): number => {
  const found = SLOTS.find(
    (at) =>
      weatherAt(at - WEATHER_SLOT_MS, SEED) === from &&
      weatherAt(at, SEED) === to
  );

  if (found === undefined) {
    throw new Error(`The weather never turns from ${from} to ${to}.`);
  }

  return found;
};

describe("having a look round", () => {
  it("has something to tell at every place", () => {
    for (const place of PLACE_IDS) {
      expect(lookAround({ placeId: place }, MID_MORNING, SEED)).toMatch(
        /^There is .+ and .+\.$/u
      );
    }
  });

  it("tells the same look the same way every time", () => {
    const first = lookAround({ placeId: "cove" }, MID_MORNING, SEED);

    expect(lookAround({ placeId: "cove" }, MID_MORNING, SEED)).toBe(first);
  });

  it("does not take in the same things at every look", () => {
    const looks = new Set(
      SLOTS.slice(0, 40).map(
        (at) => lookAround({ placeId: "hollow" }, at, SEED).split(". ")[0]
      )
    );

    expect(looks.size).toBeGreaterThan(5);
  });

  it("says how the light is at that hour", () => {
    expect(skySeen(MID_MORNING, SEED)[0]).toBe("The morning light is clear.");
    expect(skySeen(LATE, SEED)[0]).toContain("It is dark");
  });

  it("says what the weather is doing, and what it has left", () => {
    const wet = turning("rain", "clear");
    const raining = turning("clear", "rain");

    expect(skySeen(wet, SEED)).toContain(
      "Everything is still wet from the rain."
    );
    expect(skySeen(raining, SEED)).toContain(
      "Rain is coming down on all of it."
    );
    expect(skySeen(raining, SEED).join(" ")).not.toContain("still wet");
  });

  it("has the rabbits gone to ground after dark, and the frogs still up", () => {
    expect(lookAround({ placeId: "patch" }, MID_MORNING, SEED)).toContain(
      "The rabbits are out in the grass."
    );
    expect(lookAround({ placeId: "patch" }, LATE, SEED)).toContain(
      "The rabbits have gone to ground for the night."
    );
    expect(lookAround({ placeId: "soak" }, LATE, SEED)).toContain(
      "The frogs are sitting about in the damp."
    );
  });

  it("has no animals to tell of where none live", () => {
    expect(lookAround({ placeId: "jetty" }, MID_MORNING, SEED)).not.toMatch(
      /rabbits|frogs|birds|[Ff]ish/u
    );
  });

  it("has something to tell out at every landmark, and no animals in it", () => {
    for (const landmark of LANDMARK_IDS) {
      const seen = lookAround(
        { landmark, placeId: LANDMARKS[landmark].near },
        MID_MORNING,
        SEED
      );

      expect(seen).toMatch(/^There is .+\. The morning light is clear\./u);
      expect(seen).not.toMatch(/frogs|rabbits|birds|fish/iu);
    }
  });

  it("tells a look from a landmark differently from one at its place", () => {
    const from = lookAround(
      { landmark: "orchard", placeId: "patch" },
      MID_MORNING,
      SEED
    );

    expect(from).not.toBe(lookAround({ placeId: "patch" }, MID_MORNING, SEED));
    expect(from).not.toContain("a way off");
  });

  it("takes in some of a place on a wander round it, and how the day is", () => {
    for (const place of PLACE_IDS) {
      expect(lookAbout(place, MID_MORNING, SEED)).toMatch(
        /^There is .+\. The morning light is clear\./u
      );
    }

    expect(lookAbout("soak", LATE, SEED)).not.toMatch(/frogs/iu);
  });

  it("puts a few things in a list as anyone would say them", () => {
    expect(listed(["a log"])).toBe("a log");
    expect(listed(["a log", "a boat"])).toBe("a log and a boat");
    expect(listed(["a log", "a boat", "a buoy"])).toBe(
      "a log, a boat and a buoy"
    );
  });
});
