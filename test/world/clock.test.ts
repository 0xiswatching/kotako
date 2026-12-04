import { describe, expect, it } from "vitest";

import {
  AWAKE_MS,
  DAY_MS,
  MINUTE,
  bedtimeAt,
  dayIndex,
  dayPhase,
  formatClock,
  hourOfDay,
  isSleepTime,
  nextWakeAt,
  toWorldTime,
} from "../../src/world/clock.ts";

const DAY_SEVEN = 7 * DAY_MS;

describe("clock", () => {
  it("starts each day at six in the morning", () => {
    expect(hourOfDay(DAY_SEVEN)).toBe(6);
    expect(formatClock(DAY_SEVEN)).toBe("6:00 am");
    expect(dayPhase(DAY_SEVEN)).toBe("dawn");
  });

  it("fits a whole day into one real hour", () => {
    expect(dayIndex(DAY_SEVEN + DAY_MS - 1)).toBe(7);
    expect(dayIndex(DAY_SEVEN + DAY_MS)).toBe(8);
    expect(formatClock(DAY_SEVEN + 15 * MINUTE)).toBe("12:00 pm");
    expect(formatClock(DAY_SEVEN + 45 * MINUTE)).toBe("12:00 am");
  });

  it("moves through the phases of the day in order", () => {
    const phases = [0, 5, 14, 22, 29, 40].map((minutes) =>
      dayPhase(DAY_SEVEN + minutes * MINUTE)
    );
    expect(phases).toStrictEqual([
      "dawn",
      "morning",
      "midday",
      "afternoon",
      "dusk",
      "night",
    ]);
  });

  it("sleeps for the last ten minutes of the day", () => {
    expect(bedtimeAt(DAY_SEVEN + MINUTE)).toBe(DAY_SEVEN + AWAKE_MS);
    expect(isSleepTime(DAY_SEVEN + AWAKE_MS - 1)).toBeFalsy();
    expect(isSleepTime(DAY_SEVEN + AWAKE_MS)).toBeTruthy();
    expect(nextWakeAt(DAY_SEVEN + AWAKE_MS)).toBe(DAY_SEVEN + DAY_MS);
  });

  it("speeds world time up by the clock scale", () => {
    expect(toWorldTime(1000)).toBe(1000);
    expect(toWorldTime(1000, 20)).toBe(20_000);
  });
});
