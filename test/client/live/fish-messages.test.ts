import { describe, expect, it } from "bun:test";

import { readHeard } from "../../../src/client/live/fish-messages.ts";
import { FISH_MESSAGE, YOU_MESSAGE } from "../../../src/world/fish.ts";
import type { VisitorFish } from "../../../src/world/fish.ts";

const FISH: VisitorFish = {
  follows: true,
  from: { x: 1, y: 2 },
  gesture: { at: 40, kind: "loop" },
  hue: 0.3,
  id: "fish-one",
  pattern: 2,
  setOff: 30,
  to: { x: 3, y: 4 },
};

const fishSaying = (fish: readonly unknown[]): string =>
  JSON.stringify({ fish, type: FISH_MESSAGE });

describe("what the server says of the fish", () => {
  it("is every fish, as it was sent", () => {
    expect(readHeard(fishSaying([FISH]))).toStrictEqual({
      fish: [FISH],
      type: "fish",
    });
  });

  it("passes over a fish that is not one, and takes a gesture that is not one as none", () => {
    const odd = [
      { ...FISH, hue: "blue" },
      { ...FISH, to: { x: 1 } },
      { ...FISH, from: null },
      "a fish",
      { ...FISH, follows: "yes", gesture: { at: 3, kind: "a dance" }, id: "b" },
    ];

    expect(readHeard(fishSaying(odd))).toStrictEqual({
      fish: [{ ...FISH, follows: false, gesture: null, id: "b" }],
      type: "fish",
    });
  });

  it("is which fish is this viewer's, and why something could not be done", () => {
    const you = { glass: 2, id: "fish-one", why: null };
    const none = { glass: null, id: null, why: "The reef is full." };

    expect(
      readHeard(JSON.stringify({ ...you, type: YOU_MESSAGE }))
    ).toStrictEqual({ type: "you", you });
    expect(
      readHeard(JSON.stringify({ ...none, type: YOU_MESSAGE }))
    ).toStrictEqual({ type: "you", you: none });
  });

  it("is nothing when it is not what it should be", () => {
    expect(readHeard("not JSON")).toBeNull();
    expect(
      readHeard(JSON.stringify({ fish: "many", type: FISH_MESSAGE }))
    ).toBeNull();
    expect(
      readHeard(
        JSON.stringify({ glass: "two", id: null, type: YOU_MESSAGE, why: null })
      )
    ).toBeNull();
    expect(readHeard(JSON.stringify({ type: "something:else" }))).toBeNull();
  });
});
