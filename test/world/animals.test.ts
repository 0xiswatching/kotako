import { describe, expect, it } from "bun:test";

import type { AnimalKind } from "../../src/world/animals.ts";
import {
  ANIMAL_KINDS,
  ANIMAL_PLACES,
  animalsAt,
  isAsleep,
  isSleeper,
  sightOf,
} from "../../src/world/animals.ts";
import { HOUR, SECOND, dayStartOf } from "../../src/world/clock.ts";

/** Noon on some day, and ten at night on it. */
const NOON = dayStartOf(20_000) + 6 * HOUR;
const NIGHT = NOON + 10 * HOUR;

/** Everything told of a kind over a minute of visits from a moment on. */
const told = (kind: AnimalKind, from: number): Set<string> =>
  new Set(
    Array.from({ length: 60 }, (_, visit) =>
      sightOf(kind, from + visit * SECOND)
    )
  );

describe("the animals on the island", () => {
  it("has every kind living somewhere, and two lots of all but the fish", () => {
    const living = ANIMAL_PLACES.map((place) => animalsAt(place));

    const lots = ANIMAL_KINDS.map(
      (kind) => living.filter((found) => found === kind).length
    );

    expect(ANIMAL_KINDS).toStrictEqual(["rabbits", "frogs", "birds", "fish"]);
    expect(lots).toStrictEqual([2, 2, 2, 1]);
  });

  it("has the fish at the Cove, the birds by the Cafe and none at the Jetty", () => {
    expect(animalsAt("cove")).toBe("fish");
    expect(animalsAt("cafe")).toBe("birds");
    expect(animalsAt("lookout")).toBe("birds");
    expect(animalsAt("soak")).toBe("frogs");
    expect(animalsAt("jetty")).toBeNull();
  });

  it("tells the same visit the same way every time", () => {
    const first = sightOf("frogs", 90 * SECOND);

    expect(first).not.toBe("");
    expect(sightOf("frogs", 90 * SECOND)).toBe(first);
  });

  it("tells of the ones that sleep as asleep, once they have gone to ground", () => {
    for (const kind of ["birds", "rabbits"] as const) {
      const byNight = told(kind, NIGHT);
      const byDay = told(kind, NOON);

      expect(byNight.size).toBeGreaterThan(2);
      expect([...byNight].filter((sight) => byDay.has(sight))).toStrictEqual(
        []
      );
    }

    expect(told("frogs", NIGHT)).toStrictEqual(told("frogs", NOON));
  });

  it("knows which of them sleep, and when they are asleep", () => {
    expect(ANIMAL_KINDS.filter(isSleeper)).toStrictEqual(["rabbits", "birds"]);
    expect([
      isAsleep("rabbits", NIGHT),
      isAsleep("rabbits", NOON),
    ]).toStrictEqual([true, false]);
    expect(isAsleep("frogs", NIGHT)).toBeFalsy();
  });

  it("has more than one thing to tell of each kind", () => {
    for (const kind of ANIMAL_KINDS) {
      expect(told(kind, 0).size).toBeGreaterThan(2);
    }
  });
});
