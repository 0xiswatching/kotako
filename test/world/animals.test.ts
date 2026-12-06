import { describe, expect, it } from "bun:test";

import {
  ANIMAL_KINDS,
  ANIMAL_PLACES,
  animalsAt,
  sightOf,
} from "../../src/world/animals.ts";
import { SECOND } from "../../src/world/clock.ts";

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

  it("has more than one thing to tell of each kind", () => {
    for (const kind of ANIMAL_KINDS) {
      const told = new Set(
        Array.from({ length: 60 }, (_, visit) => sightOf(kind, visit * SECOND))
      );

      expect(told.size).toBeGreaterThan(2);
    }
  });
});
