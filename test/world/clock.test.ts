import { describe, expect, it } from "bun:test";

import {
  AWAKE_MS,
  DAY_MS,
  HOUR,
  MINUTE,
  SECOND,
  SLEEP_MS,
  WAKE_EVERY_MS,
  bedtimeAt,
  dayIndex,
  dayPhase,
  dayStartAt,
  describeSpan,
  formatClock,
  hourOfDay,
  isLastSleep,
  isSleepTime,
  nextDayAt,
  nextWakeAt,
  toWorldTime,
} from "../../src/world/clock.ts";

/** Six in the morning on the reef, whose clock is UTC. */
const MORNING = Date.UTC(2026, 11, 3, 6);

/** Six on a morning in summer. */
const SUMMER_MORNING = Date.UTC(2027, 6, 1, 6);

/** Two in the morning on a day the clocks go forward in much of the world. */
const FORWARD = Date.UTC(2027, 2, 14, 2);

describe("clock", () => {
  it("starts each day at six in the morning, reef time", () => {
    expect(dayStartAt(MORNING + 5 * HOUR)).toBe(MORNING);
    expect(hourOfDay(MORNING)).toBe(6);
    expect(formatClock(MORNING)).toBe("6:00 am");
    expect(dayPhase(MORNING)).toBe("dawn");
  });

  it("makes a day for Kotako last a real day", () => {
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

  it("sleeps for half an hour, from half past eleven until twelve", () => {
    const bedtime = MORNING + AWAKE_MS;

    expect(formatClock(bedtime)).toBe("11:30 am");
    expect(bedtimeAt(MORNING + MINUTE)).toBe(bedtime);
    expect(isSleepTime(bedtime - 1)).toBeFalsy();
    expect(isSleepTime(bedtime)).toBeTruthy();
    expect(nextWakeAt(bedtime)).toBe(bedtime + SLEEP_MS);
  });

  it("sleeps four times a day, six hours apart, and is up between", () => {
    const sleeps = [0, 1, 2, 3].map((nth) => {
      const bedtime = bedtimeAt(MORNING + nth * WAKE_EVERY_MS);

      return [
        formatClock(bedtime),
        formatClock(nextWakeAt(bedtime)),
        isSleepTime(bedtime + SLEEP_MS - 1),
        isSleepTime(bedtime + SLEEP_MS),
      ];
    });

    expect(sleeps).toStrictEqual([
      ["11:30 am", "12:00 pm", true, false],
      ["5:30 pm", "6:00 pm", true, false],
      ["11:30 pm", "12:00 am", true, false],
      ["5:30 am", "6:00 am", true, false],
    ]);
  });

  it("is asleep for two hours of a day in all", () => {
    let asleep = 0;

    for (let at = MORNING; at < MORNING + DAY_MS; at += MINUTE) {
      asleep += isSleepTime(at) ? MINUTE : 0;
    }

    expect(asleep).toBe(2 * HOUR);
  });

  it("ends the day with the last of the four sleeps", () => {
    const last = MORNING + DAY_MS - SLEEP_MS;

    expect(nextDayAt(MORNING)).toBe(MORNING + DAY_MS);
    expect(nextDayAt(last)).toBe(MORNING + DAY_MS);
    expect(isLastSleep(last - 1)).toBeFalsy();
    expect(isLastSleep(last)).toBeTruthy();
    expect(isLastSleep(MORNING + AWAKE_MS)).toBeFalsy();
  });

  it("speeds world time up by the clock scale", () => {
    expect(toWorldTime(1000)).toBe(1000);
    expect(toWorldTime(1000, 20)).toBe(20_000);
  });
});

describe("the reef's clock, which is UTC", () => {
  it("is the same all year, with no summer time", () => {
    expect(formatClock(SUMMER_MORNING)).toBe("6:00 am");
    expect(dayStartAt(SUMMER_MORNING + 5 * HOUR)).toBe(SUMMER_MORNING);
    expect(bedtimeAt(SUMMER_MORNING)).toBe(SUMMER_MORNING + AWAKE_MS);
  });

  it("does not move when clocks elsewhere do", () => {
    const midnight = nextWakeAt(FORWARD - 6 * HOUR);

    expect(formatClock(FORWARD - MINUTE)).toBe("1:59 am");
    expect(formatClock(FORWARD)).toBe("2:00 am");
    expect(formatClock(midnight)).toBe("12:00 am");
    expect(bedtimeAt(midnight)).toBe(midnight + AWAKE_MS);
  });

  it("starts every day of a year at six, and counts each of them once", () => {
    const newYear = Date.UTC(2027, 0, 1, 6);
    const wrong: number[] = [];
    let at = newYear;

    for (let day = 0; day < 365; day += 1) {
      const next = nextDayAt(at + HOUR);

      const counted =
        dayIndex(next) === dayIndex(at) + 1 &&
        dayIndex(next - 1) === dayIndex(at);

      if (!counted || formatClock(next) !== "6:00 am") {
        wrong.push(day);
      }

      at = next;
    }

    expect(wrong).toStrictEqual([]);
    expect(at).toBe(Date.UTC(2028, 0, 1, 6));
    expect(dayStartAt(at + 9 * HOUR)).toBe(at);
  });
});

describe("waking through a year", () => {
  it("wakes Kotako at six and at twelve, four times every day", () => {
    const newYear = Date.UTC(2027, 0, 1, 6);
    const hours = new Set<string>();
    let wakings = 0;

    for (let at = newYear; at < Date.UTC(2028, 0, 1, 6); wakings += 1) {
      at = nextWakeAt(at);
      hours.add(formatClock(at));
    }

    expect(wakings).toBe(365 * 4);
    expect([...hours].toSorted()).toStrictEqual([
      "12:00 am",
      "12:00 pm",
      "6:00 am",
      "6:00 pm",
    ]);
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
