import { describe, expect, it } from "bun:test";

import { pairsOf, subjectsOf } from "../../src/server/memory/words.ts";

describe("the subjects of some text", () => {
  it("are the words that say something, once each", () => {
    expect(
      subjectsOf("The rain was very loud, and the rain went on and on.")
    ).toStrictEqual(["rain", "loud"]);
  });

  it("treat one and several of a thing as the same subject", () => {
    expect(subjectsOf("A snack, and more snacks.")).toStrictEqual(["snack"]);
    expect(subjectsOf("Soft grass")).toStrictEqual(["soft", "grass"]);
  });

  it("count a place's whole name as one subject", () => {
    expect(
      subjectsOf("Leaves at the Clam Garden, a song at the Mooring.")
    ).toStrictEqual(["leave", "clam", "song", "mooring"]);
  });

  it("are none when nothing in it says anything", () => {
    expect(subjectsOf("It was what it was, and so on.")).toStrictEqual([]);
  });
});

describe("pairs of subjects", () => {
  it("are every two together, named the same way round", () => {
    expect(pairsOf(["rain", "clams", "leave"])).toStrictEqual([
      "clams+leave",
      "clams+rain",
      "leave+rain",
    ]);
    expect(pairsOf(["rain"])).toStrictEqual([]);
  });
});
