import { describe, expect, it } from "bun:test";

import {
  CARD_TIME_SECONDS,
  cardTime,
  lookAbout,
  nowAndThen,
  wave,
} from "../../../src/client/scene/maths.ts";

/** How many binary digits a graphics card keeps of a number, after the first. */
const DIGITS = 23;

/** The smallest step a card can tell apart at a time, in seconds. */
const stepAt = (seconds: number): number =>
  2 ** (Math.floor(Math.log2(seconds)) - DIGITS);

describe("a time for the graphics card", () => {
  it("is the scene's own time on a page not long open", () => {
    expect(cardTime(0)).toBe(0);
    expect(cardTime(12.5)).toBe(12.5);
    expect(cardTime(CARD_TIME_SECONDS - 0.25)).toBe(CARD_TIME_SECONDS - 0.25);
  });

  it("begins again every twelve hours", () => {
    expect(CARD_TIME_SECONDS).toBe(12 * 60 * 60);
    expect(cardTime(CARD_TIME_SECONDS)).toBe(0);
    expect(cardTime(CARD_TIME_SECONDS * 30 + 7.5)).toBe(7.5);
  });

  it("is kept finely by the card however long the page has been open", () => {
    const aFortnight = 14 * 24 * 60 * 60 + 0.004;

    // Left to grow, a fortnight's seconds are kept to an eighth of one, so
    // a frame a sixtieth of a second on is the same moment to the card.
    expect(stepAt(aFortnight)).toBe(1 / 8);
    expect(Math.fround(aFortnight + 1 / 60)).toBe(Math.fround(aFortnight));
    expect(stepAt(cardTime(aFortnight))).toBeLessThanOrEqual(1 / 256);
    expect(stepAt(CARD_TIME_SECONDS - 1)).toBeLessThanOrEqual(1 / 256);
  });
});

describe("what moves by the scene's clock", () => {
  it("goes up and down in a wave, so many times a second", () => {
    expect(wave(0, 1)).toBe(0);
    expect(wave(0.25, 1)).toBeCloseTo(1, 10);
    expect(wave(0.75, 1)).toBeCloseTo(-1, 10);
    expect(wave(0.5, 0.5)).toBeCloseTo(1, 10);
    // A wave set off a quarter of the way round begins at its top.
    expect(wave(0, 1, 0.25)).toBeCloseTo(1, 10);
  });

  it("comes now and then, for as long as it lasts", () => {
    expect(
      [0, 0.9, 1, 4.9, 5, 5.5, 6].map((at) => nowAndThen(at, 5, 1))
    ).toStrictEqual([1, 1, 0, 0, 1, 1, 0]);
  });

  it("looks slowly from one side to the other, holding still at each", () => {
    const looks = Array.from({ length: 100 }, (_, step) =>
      lookAbout(step / 10, 0.1)
    );

    expect(looks[0]).toBeCloseTo(0, 10);
    expect(Math.max(...looks)).toBe(1);
    expect(Math.min(...looks)).toBe(-1);
    expect(looks.filter((look) => Math.abs(look) === 1).length).toBeGreaterThan(
      40
    );
  });
});
