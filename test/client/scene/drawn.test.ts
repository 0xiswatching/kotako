import { describe, expect, it } from "bun:test";

import {
  DRAWN_KINDS,
  DRAWN_PLACES,
  drawnAt,
  settlesAtNight,
} from "../../../src/client/scene/drawn.ts";
import {
  ANIMAL_PLACES,
  animalsAt,
  isSleeper,
} from "../../../src/world/animals.ts";
import { PLACE_IDS } from "../../../src/world/map.ts";

describe("the animals the picture draws", () => {
  it("are drawn wherever the reef has animals, and nowhere else", () => {
    expect([...DRAWN_PLACES].toSorted()).toStrictEqual(
      [...ANIMAL_PLACES].toSorted()
    );
  });

  it("are one kind beside each place, and none at the Pass", () => {
    expect(PLACE_IDS.map((place) => [place, drawnAt(place)])).toStrictEqual([
      ["den", "rabbits"],
      ["clams", "frogs"],
      ["dropoff", "fish"],
      ["seep", "birds"],
      ["wreck", "rabbits"],
      ["mooring", "birds"],
      ["pass", null],
      ["shallows", "fish"],
    ]);
  });

  it("are the reef's own, under the island's names for them", () => {
    const reefs = {
      birds: "shrimp",
      fish: "fish",
      frogs: "eels",
      rabbits: "crabs",
    };

    for (const place of ANIMAL_PLACES) {
      const kind = drawnAt(place);

      expect(kind === null ? null : reefs[kind]).toBe(animalsAt(place));
    }
  });

  it("settle for the night as the reef's do: the eels and the fish", () => {
    const reefs = {
      birds: "shrimp",
      fish: "fish",
      frogs: "eels",
      rabbits: "crabs",
    } as const;

    expect(DRAWN_KINDS.filter((kind) => settlesAtNight(kind))).toStrictEqual([
      "frogs",
      "fish",
    ]);

    for (const kind of DRAWN_KINDS) {
      expect(settlesAtNight(kind)).toBe(isSleeper(reefs[kind]));
    }
  });
});
