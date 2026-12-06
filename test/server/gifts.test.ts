import { describe, expect, it } from "vitest";

import type { AdminRow, Opened } from "../../src/server/gifts.ts";
import {
  adminView,
  keptView,
  newsOfGift,
  ownView,
  pictureKey,
  pictureUrl,
  withoutNews,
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
      text: "Pikku found a note from Sam in the letterbox and kept it. It says: “Hello from the mainland!”",
    });
  });

  it("gives a picture Pikku kept in the judge's words, never the visitor's", () => {
    const text = told({
      caption: "A capybara asleep in the sun.",
      kind: "picture",
      note: "Not a note.",
    });

    expect(text).toBe(
      "Pikku found a picture from Sam in the letterbox and kept it. It shows: A capybara asleep in the sun."
    );
  });

  it("says nothing of what was in anything Pikku did not keep", () => {
    const fates: GiftFate[] = ["gone", "food", "unfit", "lost"];
    const texts = fates.map((outcome) => told({ outcome }));

    expect(texts).toStrictEqual([
      "Pikku found a note from Sam in the letterbox, had a look and let the wind take it.",
      "Pikku found food from Sam in the letterbox. The island's rule is notes and pictures only, never food, so it went back on the ferry.",
      "Something was left in the letterbox for Pikku that was not fit to keep. It went back on the ferry.",
      "Something was left in the letterbox for Pikku, but the wind took it before Pikku could look.",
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

/** A note Pikku found, kept and told of, as an admin's row of it. */
const adminRow = (fields: Partial<AdminRow>): AdminRow => ({
  caption: null,
  found_at: 7,
  id: "gift-1",
  kind: "note",
  name: "Sam",
  note: "Hello from the mainland!",
  outcome: "kept",
  picture: null,
  place: "cove",
  real_at: 5,
  removed_at: null,
  status: "judged",
  told_at: 9,
  ...fields,
});

const stateOf = (fields: Partial<AdminRow>): string =>
  adminView(adminRow(fields)).state;

describe("a gift as an admin sees it", () => {
  it("is all of it, with whether anyone else can see it", () => {
    expect(adminView(adminRow({}))).toStrictEqual({
      caption: null,
      from: "Sam",
      id: "gift-1",
      kind: "note",
      leftAt: 5,
      note: "Hello from the mainland!",
      pictured: false,
      place: "cove",
      shown: true,
      state: "kept",
    });
    expect(adminView(adminRow({ told_at: null })).shown).toBeFalsy();
    expect(adminView(adminRow({ outcome: "gone" })).shown).toBeFalsy();
    expect(
      adminView(adminRow({ picture: "gifts/gift-1.jpg" })).pictured
    ).toBeTruthy();
  });

  it("says where it has got to", () => {
    const waiting = { found_at: null, outcome: null, told_at: null };

    expect([
      stateOf({ ...waiting, status: "waiting" }),
      stateOf({ ...waiting, found_at: 7, status: "judging" }),
      stateOf({ outcome: "gone" }),
      stateOf({ outcome: "food" }),
      stateOf({ outcome: "lost" }),
    ]).toStrictEqual(["waiting", "judging", "gone", "food", "lost"]);
  });

  it("tells one turned away at the door from one the judge found unfit", () => {
    expect(stateOf({ found_at: null, outcome: "unfit" })).toBe("refused");
    expect(stateOf({ outcome: "unfit" })).toBe("unfit");
  });

  it("says when an admin took it off the island, and that nobody sees it", () => {
    const removed = adminView(
      adminRow({ name: "", note: null, outcome: "unfit", removed_at: 12 })
    );

    expect(removed).toMatchObject({ from: "", shown: false, state: "removed" });
  });
});

describe("news of a gift that is taken off the island", () => {
  it("goes from what Pikku has yet to be told, and nothing else does", () => {
    const gift = newsOfGift(opened({}), START);
    const other = newsOfGift(opened({ name: "Kim" }), START);
    const boat = { at: START, kind: "happened" as const, text: "A boat." };

    expect(withoutNews([boat, gift, other], [gift])).toStrictEqual([
      boat,
      other,
    ]);
    expect(withoutNews([boat, other], [])).toStrictEqual([boat, other]);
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
