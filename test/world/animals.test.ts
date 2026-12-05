import { describe, expect, it } from "vitest";

import {
  ANIMAL_KINDS,
  ANIMAL_PLACES,
  animalsAt,
  sightOf,
} from "../../src/world/animals.ts";
import { SECOND } from "../../src/world/clock.ts";

describe("the animals on the island", () => {
  it("has every kind living somewhere, and more than one lot of each", () => {
    const living = ANIMAL_PLACES.map((place) => animalsAt(place));

    for (const kind of ANIMAL_KINDS) {
      expect(living.filter((found) => found === kind)).toHaveLength(2);
    }
  });

  it("leaves the places that already have company to themselves", () => {
    expect(animalsAt("jetty")).toBeNull();
    expect(animalsAt("milk-bar")).toBeNull();
    expect(animalsAt("soak")).toBe("frogs");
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
