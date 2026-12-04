import { describe, expect, it } from "vitest";

import type { Opened } from "../../src/server/gifts.ts";
import {
  keptView,
  newsOfGift,
  ownView,
  pictureKey,
  pictureUrl,
} from "../../src/server/gifts.ts";
import { DAY_MS, dayStartAt } from "../../src/world/clock.ts";
import type { GiftFate } from "../../src/world/gifts.ts";
import { createWorld } from "../../src/world/world.ts";

const START = dayStartAt(400 * DAY_MS);

const opened = (fields: Partial<Opened>): Opened => ({
  caption: null,
  id: "gift-1",
  kind: "note",
  name: "Sam",
  note: "Hello from the mainland!",
  outcome: "kept",
  place: "cove",
  ...fields,
});

const told = (fields: Partial<Opened>): string =>
  newsOfGift(opened(fields), START).text;

describe("what is told of a gift Pikku has looked at", () => {
  it("gives a note Pikku kept in the visitor's own words", () => {
    expect(newsOfGift(opened({}), START)).toStrictEqual({
      at: START,
      kind: "gift",
      text: "Pikku found a note from Sam at the Cove and kept it. It says: “Hello from the mainland!”",
    });
  });

  it("gives a picture Pikku kept in the judge's words, never the visitor's", () => {
    const text = told({
      caption: "A capybara asleep in the sun.",
      kind: "picture",
      note: "Not a note.",
    });

    expect(text).toBe(
      "Pikku found a picture from Sam at the Cove and kept it. It shows: A capybara asleep in the sun."
    );
  });

  it("says nothing of what was in anything Pikku did not keep", () => {
    const fates: GiftFate[] = ["gone", "food", "unfit", "lost"];
    const texts = fates.map((outcome) => told({ outcome }));

    expect(texts).toStrictEqual([
      "Pikku found a note from Sam at the Cove, had a look and let the wind take it.",
      "Pikku found food from Sam at the Cove. The island's rule is notes and pictures only, never food, so it went back on the ferry.",
      "Something was left for Pikku at the Cove that was not fit to keep. The tide took it.",
      "Something was left for Pikku at the Cove, but the wind took it before Pikku could look.",
    ]);
    expect(texts.join(" ")).not.toContain("Hello");
  });

  it("does not name whoever left something unfit", () => {
    expect(told({ outcome: "unfit" })).not.toContain("Sam");
    expect(told({ outcome: "lost" })).not.toContain("Sam");
  });
});

describe("a gift on the pages", () => {
  const { creature } = createWorld(7, START);

  it("is shown with the day Pikku found it", () => {
    const kept = keptView(
      {
        caption: "Left over from somewhere.",
        id: "gift-1",
        kind: "note",
        name: "Sam",
        note: "Hello!",
        place: "cove",
        told_at: START + DAY_MS + 1000,
      },
      creature
    );

    expect(kept).toStrictEqual({
      at: START + DAY_MS + 1000,
      caption: null,
      day: 2,
      from: "Sam",
      id: "gift-1",
      kind: "note",
      note: "Hello!",
      place: "cove",
    });
  });

  it("keeps what became of it from its visitor until Pikku has been told", () => {
    const row = {
      id: "gift-1",
      kind: "note" as const,
      outcome: "kept" as const,
      place: "cove" as const,
      real_at: 5,
      told_at: null,
    };

    expect(ownView(row).fate).toBeNull();
    expect(ownView({ ...row, told_at: 9 })).toStrictEqual({
      fate: "kept",
      id: "gift-1",
      kind: "note",
      leftAt: 5,
      place: "cove",
    });
  });
});

describe("a gift's picture", () => {
  it("is kept under its gift's ID, and shown to a model whole", () => {
    expect(pictureKey("abc")).toBe("gifts/abc.jpg");
    expect(pictureUrl(Uint8Array.of(255, 216, 255))).toBe(
      "data:image/jpeg;base64,/9j/"
    );
  });
});
