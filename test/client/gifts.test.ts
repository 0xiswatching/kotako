import { describe, expect, it } from "vitest";

import { fitWithin } from "../../src/client/gifts/shrink.ts";
import {
  REFUSALS,
  describeKept,
  describeOwn,
  describeWaiting,
  nameOfKind,
} from "../../src/client/gifts/words.ts";
import { describeGifts, describeMarks } from "../../src/client/scene/gifts.ts";
import type { GiftOnMap } from "../../src/world/gifts.ts";
import type { OwnGift } from "../../src/world/pages.ts";

const own = (fields: Partial<OwnGift>): OwnGift => ({
  fate: null,
  id: "gift-1",
  kind: "note",
  leftAt: 1,
  place: "cove",
  ...fields,
});

describe("what a visitor is told about their own gift", () => {
  it("says where it is waiting until Pikku has come across it", () => {
    expect(describeOwn(own({}))).toBe(
      "Waiting at the Cove for Pikku to come by."
    );
  });

  it("says what became of it afterwards", () => {
    expect(describeOwn(own({ fate: "kept" }))).toBe("Pikku kept it.");
    expect(describeOwn(own({ fate: "gone" }))).toBe(
      "Pikku had a look and let it go."
    );
    expect(describeOwn(own({ fate: "food" }))).toContain("never food");
    expect(describeOwn(own({ fate: "unfit", place: null }))).toBe(
      "It could not be left on the island."
    );
  });

  it("has a plain sentence for every reason something cannot be left", () => {
    const sentences = Object.values(REFUSALS);

    expect(sentences).toHaveLength(7);
    expect(sentences.every((sentence) => sentence.endsWith("."))).toBeTruthy();
  });
});

const mark = (state: GiftOnMap["state"], id: string): GiftOnMap => ({
  id,
  kind: "note",
  place: "cove",
  state,
});

describe("what anyone is told about the gifts", () => {
  it("says who left something Pikku kept, and where and when it was found", () => {
    const kept = {
      at: 1,
      caption: null,
      day: 3,
      from: "Sam",
      id: "gift-1",
      kind: "note" as const,
      note: "Hello!",
      place: "jetty" as const,
    };

    expect(describeKept(kept)).toBe("From Sam, found at the Jetty on day 3");
    expect([nameOfKind("note"), nameOfKind("picture")]).toStrictEqual([
      "A note",
      "A picture",
    ]);
  });

  it("counts what is waiting in words", () => {
    expect([0, 1, 4].map((waiting) => describeWaiting(waiting))).toStrictEqual([
      "Nothing is waiting on the island just now.",
      "One gift is waiting on the island for Pikku to find.",
      "4 gifts are waiting on the island for Pikku to find.",
    ]);
  });

  it("puts the marks at a place into words", () => {
    expect(
      describeMarks("the Cove", [
        mark("waiting", "a"),
        mark("waiting", "b"),
        mark("kept", "c"),
      ])
    ).toBe("the Cove: 2 waiting to be found, 1 that Pikku kept");
    expect(describeMarks("the Cove", [mark("kept", "c")])).toBe(
      "the Cove: 1 that Pikku kept"
    );
  });

  it("says what is at each place that has anything", () => {
    expect(
      describeGifts([mark("waiting", "a"), mark("kept", "b")])
    ).toHaveLength(1);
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
