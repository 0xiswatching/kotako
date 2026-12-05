import { describe, expect, it } from "vitest";

import {
  INTEREST_HALF_LIFE_DAYS,
  INTEREST_SLOTS,
  feed,
  keenest,
  tidySubject,
  weightOn,
} from "../../src/server/memory/interests.ts";

describe("a subject Pikku is curious about", () => {
  it("is kept as a couple of plain lower-case words", () => {
    expect(tidySubject("  Tide Pools! ")).toBe("tide pools");
    expect(tidySubject("giant river otters of Peru")).toBe("giant river");
    expect(tidySubject("sea-shells")).toBe("sea-shells");
  });

  it("is not kept if nothing usable is left of it", () => {
    expect(tidySubject("42")).toBeNull();
    expect(tidySubject("1920s music")).toBeNull();
    expect(tidySubject("ok")).toBeNull();
    expect(tidySubject("https://example.com/")).toBeNull();
    expect(
      tidySubject("pneumonoultramicroscopicsilicovolcanoconiosis")
    ).toBeNull();
  });

  it("loses half its pull in a half-life", () => {
    const interest = { subject: "tides", touchedOn: 3, weight: 1 };

    expect(weightOn(interest, 3)).toBe(1);
    expect(weightOn(interest, 3 + INTEREST_HALF_LIFE_DAYS)).toBeCloseTo(0.5);
    expect(weightOn(interest, 1)).toBe(1);
  });
});

describe("what Pikku has been curious about", () => {
  it("grows with each thing read about it", () => {
    const once = feed([], ["tides", "crabs"], 1);
    const twice = feed(once, ["tides"], 1);

    expect(keenest(twice, 1, 5)).toStrictEqual(["tides", "crabs"]);
    expect(twice.find((interest) => interest.subject === "tides")?.weight).toBe(
      2
    );
  });

  it("follows what is recent over what is old", () => {
    const old = feed(feed([], ["tides"], 1), ["tides"], 1);
    const later = feed(old, ["radios"], 1 + 3 * INTEREST_HALF_LIFE_DAYS);

    expect(keenest(later, 1 + 3 * INTEREST_HALF_LIFE_DAYS, 2)).toStrictEqual([
      "radios",
      "tides",
    ]);
  });

  it("lets go of a subject that has faded away", () => {
    const long = 1 + 6 * INTEREST_HALF_LIFE_DAYS;
    const later = feed(feed([], ["tides"], 1), ["radios"], long);

    expect(later.map((interest) => interest.subject)).toStrictEqual(["radios"]);
    expect(keenest(feed([], ["tides"], 1), long, 3)).toStrictEqual([]);
  });

  it("counts a subject once however often one page names it", () => {
    const fed = feed([], ["tides", "tides"], 1);

    expect(fed).toStrictEqual([{ subject: "tides", touchedOn: 1, weight: 1 }]);
  });

  it("never grows without end, in size or in number", () => {
    let interests = feed([], [], 1);

    for (let count = 0; count < 10; count += 1) {
      interests = feed(interests, ["tides"], 1);
    }

    const many = Array.from(
      { length: 40 },
      (_, index) =>
        `subject ${"abcdefghij"[index % 10]}${"klmnopqrst"[Math.floor(index / 10)]}`
    );

    expect(interests[0]?.weight).toBe(4);
    expect(feed(interests, many, 1)).toHaveLength(INTEREST_SLOTS);
    expect(feed(interests, many, 1)[0]?.subject).toBe("tides");
  });
});
