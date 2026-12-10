import { describe, expect, it } from "bun:test";

import { fitWithin } from "../../src/client/gifts/shrink.ts";
import {
  REFUSALS,
  describeKept,
  describeLeft,
  describeOwn,
  describeWaiting,
  nameOfKind,
} from "../../src/client/gifts/words.ts";
import {
  describeGifts,
  describeDoorstep,
  describeMarks,
} from "../../src/client/scene/gifts.ts";
import type { GiftOnMap } from "../../src/world/gifts.ts";
import type { OwnGift } from "../../src/world/pages.ts";

const own = (fields: Partial<OwnGift>): OwnGift => ({
  fate: null,
  id: "gift-1",
  kind: "note",
  leftAt: 1,
  place: "shallows",
  ...fields,
});

describe("what a visitor is told about their own gift", () => {
  it("says it went onto the doorstep until Kotako has looked at it", () => {
    expect(describeOwn(own({ place: "den" }))).toBe(
      "It went onto the doorstep at the Den. Kotako has not looked at it yet."
    );
  });

  it("says what became of it afterwards", () => {
    expect(describeOwn(own({ fate: "kept" }))).toBe("Kotako kept it.");
    expect(describeOwn(own({ fate: "gone" }))).toBe(
      "Kotako had a look and let it go."
    );
    expect(describeOwn(own({ fate: "food" }))).toContain("never food");
    expect(describeOwn(own({ fate: "unfit", place: null }))).toBe(
      "It could not be left on the reef."
    );
  });

  it("has a plain sentence for every reason something cannot be left", () => {
    const sentences = Object.values(REFUSALS);

    expect(sentences).toHaveLength(8);
    expect(sentences.every((sentence) => sentence.endsWith("."))).toBeTruthy();
  });

  it("says how many more things can be left today", () => {
    expect([0, 1, 2].map((left) => describeLeft(left))).toStrictEqual([
      "No more today",
      "One more today",
      "2 more today",
    ]);
  });
});

const mark = (state: GiftOnMap["state"], id: string): GiftOnMap => ({
  id,
  kind: "note",
  place: "shallows",
  state,
});

describe("what anyone is told about the gifts", () => {
  it("says who left something Kotako kept, and where and when it was found", () => {
    const kept = {
      at: 1,
      caption: null,
      day: 3,
      from: "Sam",
      id: "gift-1",
      kind: "note" as const,
      note: "Hello!",
      place: "pass" as const,
    };

    expect(describeKept(kept)).toBe("From Sam, found at the Pass");
    expect([nameOfKind("note"), nameOfKind("picture")]).toStrictEqual([
      "A note",
      "A picture",
    ]);
  });

  it("counts what is waiting in words", () => {
    expect([0, 1, 4].map((waiting) => describeWaiting(waiting))).toStrictEqual([
      "The doorstep is empty just now.",
      "One gift is on the doorstep, waiting for Kotako to look in.",
      "4 gifts are on the doorstep, waiting for Kotako to look in.",
    ]);
  });

  it("puts the doorstep and what Kotako kept at a place into words", () => {
    expect(describeDoorstep(2)).toBe(
      "The doorstep at the Den: 2 waiting for Kotako to look in"
    );
    expect(describeMarks("the Shallows", 1)).toBe(
      "the Shallows: 1 that Kotako kept"
    );
  });

  it("says what is on the doorstep, then what Kotako kept at each place", () => {
    expect(
      describeGifts([
        mark("waiting", "a"),
        mark("waiting", "b"),
        mark("kept", "c"),
      ])
    ).toStrictEqual([
      "The doorstep at the Den: 2 waiting for Kotako to look in",
      "the Shallows: 1 that Kotako kept",
    ]);
    expect(describeGifts([mark("kept", "c")])).toStrictEqual([
      "the Shallows: 1 that Kotako kept",
    ]);
    expect(describeGifts([])).toStrictEqual([]);
  });
});

describe("the size a picture is sent at", () => {
  it("is no longer than allowed along its longer side, in the same shape", () => {
    expect(fitWithin(4000, 3000, 1024)).toStrictEqual({
      height: 768,
      width: 1024,
    });
    expect(fitWithin(600, 2400, 1024)).toStrictEqual({
      height: 1024,
      width: 256,
    });
  });

  it("is its own size if it is small already, and never nothing", () => {
    expect(fitWithin(320, 240, 1024)).toStrictEqual({
      height: 240,
      width: 320,
    });
    expect(fitWithin(5000, 1, 1024)).toStrictEqual({ height: 1, width: 1024 });
  });
});
