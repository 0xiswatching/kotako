import { describe, expect, it } from "vitest";

import { countMade, describeMade } from "../../src/client/gallery/words.ts";
import type { MadeThing } from "../../src/world/pages.ts";

const KITE: MadeThing = {
  at: 0,
  day: 3,
  height: 600,
  id: 1,
  shows: "A kite of green leaves on a string.",
  title: "Leaf Kite",
  what: "a kite out of leaves",
  width: 800,
};

describe("the words beside something Pikku made", () => {
  it("say when it was made and what Pikku set out to make", () => {
    expect(describeMade(KITE)).toBe(
      "Day 3. Pikku set out to make “a kite out of leaves”."
    );
  });

  it("count the things in plain words", () => {
    expect(countMade(1)).toBe("One thing so far.");
    expect(countMade(12)).toBe("12 things so far.");
  });
});
