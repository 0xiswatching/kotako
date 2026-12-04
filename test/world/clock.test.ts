import { describe, expect, it } from "vitest";

import {
  AWAKE_MS,
  DAY_MS,
  HOUR,
  MINUTE,
  SECOND,
  SLEEP_MS,
  bedtimeAt,
  dayIndex,
  dayPhase,
  dayStartAt,
  describeSpan,
  formatClock,
  hourOfDay,
  isSleepTime,
  nextWakeAt,
  toWorldTime,
} from "../../src/world/clock.ts";

/** Six in the morning on the island, which keeps a clock eight hours behind UTC. */
const MORNING = Date.UTC(2026, 11, 3, 14);

describe("clock", () => {
  it("starts each day at six in the morning, island time", () => {
    expect(dayStartAt(MORNING + 5 * HOUR)).toBe(MORNING);
    expect(hourOfDay(MORNING)).toBe(6);
    expect(formatClock(MORNING)).toBe("6:00 am");
    expect(dayPhase(MORNING)).toBe("dawn");
  });

  it("makes a day for Pikku last a real day", () => {
    expect(dayIndex(MORNING + DAY_MS - 1)).toBe(dayIndex(MORNING));
    expect(dayIndex(MORNING + DAY_MS)).toBe(dayIndex(MORNING) + 1);
    expect(dayIndex(MORNING - 1)).toBe(dayIndex(MORNING) - 1);
    expect(formatClock(MORNING + 6 * HOUR)).toBe("12:00 pm");
    expect(formatClock(MORNING + 18 * HOUR + 5 * MINUTE)).toBe("12:05 am");
  });

  it("moves through the phases of the day in order", () => {
    const phases = [0, 2, 6, 9, 12, 15].map((hours) =>
      dayPhase(MORNING + hours * HOUR)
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

  it("sleeps from ten at night until six", () => {
    const bedtime = MORNING + AWAKE_MS;

    expect(formatClock(bedtime)).toBe("10:00 pm");
    expect(bedtimeAt(MORNING + MINUTE)).toBe(bedtime);
    expect(isSleepTime(bedtime - 1)).toBeFalsy();
    expect(isSleepTime(bedtime)).toBeTruthy();
    expect(nextWakeAt(bedtime)).toBe(bedtime + SLEEP_MS);
  });

  it("speeds world time up by the clock scale", () => {
    expect(toWorldTime(1000)).toBe(1000);
    expect(toWorldTime(1000, 20)).toBe(20_000);
  });
});

describe("a length of time in words", () => {
  it("is in seconds when it is short", () => {
    expect(describeSpan(0)).toBe("0 seconds");
    expect(describeSpan(SECOND)).toBe("1 second");
    expect(describeSpan(40 * SECOND + 1)).toBe("41 seconds");
  });

  it("is in minutes for most things", () => {
    expect(describeSpan(90 * SECOND)).toBe("2 minutes");
    expect(describeSpan(MINUTE * 10)).toBe("10 minutes");
    expect(describeSpan(MINUTE * 45)).toBe("45 minutes");
  });

  it("is in hours, to the nearest half, when it is long", () => {
    expect(describeSpan(2 * HOUR)).toBe("2 hours");
    expect(describeSpan(HOUR * 7 + MINUTE * 40)).toBe("7.5 hours");
    expect(describeSpan(HOUR * 16)).toBe("16 hours");
  });
});
