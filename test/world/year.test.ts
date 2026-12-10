import { describe, expect, it } from "bun:test";

import { MONTHS, monthAt, yearAt, yearOf } from "../../src/world/year.ts";

const JANUARY = 0;
const MARCH = 2;
const JULY = 6;
const AUGUST = 7;
const OCTOBER = 9;
const DECEMBER = 11;

/** Every month of the year, from January. */
const ALL = Array.from({ length: MONTHS }, (_, month) => yearOf(month));

describe("the reef's calendar", () => {
  it("keeps the month by the clock the reef keeps, which is UTC", () => {
    expect(monthAt(Date.UTC(2026, JULY, 15, 12))).toBe(JULY);
    expect(monthAt(Date.UTC(2026, DECEMBER, 31, 20))).toBe(DECEMBER);
    // The first hours of a new year are still the old one's last night.
    expect(monthAt(Date.UTC(2027, JANUARY, 1, 3))).toBe(DECEMBER);
  });

  it("gives the small hours of the first of a month to the month before", () => {
    // One in the morning on the first of August, on the reef.
    expect(monthAt(Date.UTC(2026, AUGUST, 1, 1))).toBe(JULY);
    // Half past six, when Kotako is up and the day has begun.
    expect(monthAt(Date.UTC(2026, AUGUST, 1, 6, 30))).toBe(AUGUST);
  });

  it("comes round again after December", () => {
    expect(yearOf(MONTHS)).toStrictEqual(yearOf(JANUARY));
    expect(yearOf(-1)).toStrictEqual(yearOf(DECEMBER));
    expect(yearAt(Date.UTC(2026, MARCH, 20, 20))).toStrictEqual(yearOf(MARCH));
  });
});

describe("the slow year", () => {
  it("buds the anemones in spring and draws them in over the winter", () => {
    expect(ALL.map((year) => year.anemones)).toStrictEqual([
      "closed",
      "closed",
      "budding",
      "budding",
      "open",
      "open",
      "open",
      "open",
      "open",
      "thinning",
      "thinning",
      "closed",
    ]);
  });

  it("flowers the sea grass in spring and seeds it through the summer", () => {
    expect(ALL.map((year) => year.grass).join(" ")).toBe(
      "over over over flower flower seed seed seed over over over over"
    );
  });

  it("settles the young clams through the summer and has them grown in autumn", () => {
    expect(ALL.map((year) => year.spat).join(" ")).toBe(
      "none none none none none settling settling settling grown grown grown none"
    );
  });

  it("keeps the fry away through the cold", () => {
    expect(ALL.map((year) => year.fry).join(" ")).toBe(
      "none none thick thick thick thick thick thick thick few few none"
    );
  });

  it("has something change in most months, and never everything at once", () => {
    const changes = ALL.map((year, month) => {
      const next = yearOf(month + 1);

      return [
        year.anemones !== next.anemones,
        year.grass !== next.grass,
        year.spat !== next.spat,
        year.fry !== next.fry,
      ].filter(Boolean).length;
    });

    expect(changes.filter((count) => count > 0).length).toBeGreaterThan(
      MONTHS / 2
    );
    expect(Math.max(...changes)).toBeLessThan(4);
    expect(yearOf(OCTOBER)).not.toStrictEqual(yearOf(JULY));
  });
});
