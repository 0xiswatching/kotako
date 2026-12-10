import { describe, expect, it } from "bun:test";

import {
  ANIMAL_KINDS,
  ANIMAL_PLACES,
  animalsAt,
  isAsleep,
  isSleeper,
} from "../../src/world/animals.ts";
import { HOUR, dayStartOf } from "../../src/world/clock.ts";

/** Noon on some day, and ten at night on it. */
const NOON = dayStartOf(20_000) + 6 * HOUR;
const NIGHT = NOON + 10 * HOUR;

describe("the animals on the reef", () => {
  it("has every kind living somewhere, and two lots of all but the eels", () => {
    const living = ANIMAL_PLACES.map((place) => animalsAt(place));

    const lots = ANIMAL_KINDS.map(
      (kind) => living.filter((found) => found === kind).length
    );

    expect(ANIMAL_KINDS).toStrictEqual(["eels", "crabs", "shrimp", "fish"]);
    expect(lots).toStrictEqual([1, 2, 2, 2]);
  });

  it("has the eels at the Clam Garden, the fish over the Shallows and none at the Pass", () => {
    expect(animalsAt("clams")).toBe("eels");
    expect(animalsAt("shallows")).toBe("fish");
    expect(animalsAt("dropoff")).toBe("fish");
    expect(animalsAt("mooring")).toBe("shrimp");
    expect(animalsAt("seep")).toBe("shrimp");
    expect(animalsAt("wreck")).toBe("crabs");
    expect(animalsAt("den")).toBe("crabs");
    expect(animalsAt("pass")).toBeNull();
  });

  it("knows which of them sleep, and when they are asleep", () => {
    expect(ANIMAL_KINDS.filter(isSleeper)).toStrictEqual(["eels", "fish"]);
    expect([isAsleep("eels", NIGHT), isAsleep("eels", NOON)]).toStrictEqual([
      true,
      false,
    ]);
    expect(isAsleep("crabs", NIGHT)).toBeFalsy();
  });
});
