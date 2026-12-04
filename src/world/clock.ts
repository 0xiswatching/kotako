/**
 * Pikku's clock. World time is a count of milliseconds, and it is real time:
 * a day for Pikku is a day for everyone else. Pikku wakes at six in the
 * morning and goes to bed at ten at night, by the island's own clock.
 */

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;

/** One full day for Pikku. */
export const DAY_MS = HOURS_PER_DAY * HOUR;

/** The hour on the island's clock when Pikku wakes and a day starts. */
export const WAKE_HOUR = 6;
/** The hour when Pikku should be asleep. */
export const BED_HOUR = 22;

export const AWAKE_MS = (BED_HOUR - WAKE_HOUR) * HOUR;
/** The night's sleep at the end of each day. */
export const SLEEP_MS = DAY_MS - AWAKE_MS;

/**
 * How far the island's clock is from UTC, in hours. The island keeps US
 * Pacific time and never changes its clocks, so in summer it runs an hour
 * behind the west coast.
 */
export const ISLAND_UTC_OFFSET_HOURS = -8;

/** How long after midnight UTC a day starts on the island. */
const DAY_STARTS_MS = (WAKE_HOUR - ISLAND_UTC_OFFSET_HOURS) * HOUR;

export type DayPhase =
  | "dawn"
  | "morning"
  | "midday"
  | "afternoon"
  | "dusk"
  | "night";

/** Each phase with the hour on Pikku's clock when it begins, in order. */
const PHASE_STARTS: readonly (readonly [number, DayPhase])[] = [
  [5, "dawn"],
  [7, "morning"],
  [11, "midday"],
  [14, "afternoon"],
  [17, "dusk"],
  [19.5, "night"],
];

/**
 * Turns real time into world time. The scale is 1 in production, and larger
 * in development to watch a whole day in less than a day.
 */
export const toWorldTime = (realMs: number, scale = 1): number =>
  Math.floor(realMs * scale);

/** Which day `at` falls in, counting from six in the morning to the next. */
export const dayIndex = (at: number): number =>
  Math.floor((at - DAY_STARTS_MS) / DAY_MS);

/** When the day containing `at` began, which is when Pikku woke up. */
export const dayStartAt = (at: number): number =>
  dayIndex(at) * DAY_MS + DAY_STARTS_MS;

/** When Pikku should be asleep by on the day containing `at`. */
export const bedtimeAt = (at: number): number => dayStartAt(at) + AWAKE_MS;

/** When the day after the one containing `at` begins. */
export const nextWakeAt = (at: number): number => dayStartAt(at) + DAY_MS;

export const isSleepTime = (at: number): boolean => at >= bedtimeAt(at);

/** The hour on Pikku's 24-hour clock, as a fraction: 13.5 is half past one. */
export const hourOfDay = (at: number): number => {
  const elapsed = (at - dayStartAt(at)) / HOUR;
  return (WAKE_HOUR + elapsed) % HOURS_PER_DAY;
};

export const dayPhase = (at: number): DayPhase => {
  const hour = hourOfDay(at);
  let phase: DayPhase = "night";
  for (const [start, name] of PHASE_STARTS) {
    if (hour >= start) {
      phase = name;
    }
  }
  return phase;
};

/** Pikku's clock as text, such as "6:05 am". */
export const formatClock = (at: number): string => {
  // Counted in whole minutes, so a time is never a minute out from rounding.
  const sinceWaking = Math.floor((at - dayStartAt(at)) / MINUTE);
  const totalMinutes =
    (sinceWaking + WAKE_HOUR * MINUTES_PER_HOUR) %
    (HOURS_PER_DAY * MINUTES_PER_HOUR);
  const hour = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minute = totalMinutes % MINUTES_PER_HOUR;
  const noon = HOURS_PER_DAY / 2;
  const suffix = hour < noon ? "am" : "pm";
  const displayHour = hour % noon === 0 ? noon : hour % noon;
  return `${displayHour}:${String(minute).padStart(2, "0")} ${suffix}`;
};

/** Below this many seconds, a length of time is given in seconds. */
const SECONDS_UP_TO = 90;
/** Below this many minutes, it is given in minutes. Above, in hours. */
const MINUTES_UP_TO = 100;
/** Hours are given to the nearest half. */
const HOUR_STEPS = 2;

const count = (amount: number, unit: string): string =>
  `${amount} ${unit}${amount === 1 ? "" : "s"}`;

/**
 * A length of time in plain words, such as "40 seconds", "12 minutes" or
 * "2.5 hours". It is rounded, and never comes out shorter than it is by more
 * than the rounding.
 */
export const describeSpan = (ms: number): string => {
  const seconds = Math.max(0, Math.ceil(ms / SECOND));
  if (seconds < SECONDS_UP_TO) {
    return count(seconds, "second");
  }
  const minutes = Math.round(seconds / SECONDS_PER_MINUTE);
  if (minutes < MINUTES_UP_TO) {
    return count(minutes, "minute");
  }
  const hours =
    Math.round((minutes / MINUTES_PER_HOUR) * HOUR_STEPS) / HOUR_STEPS;
  return count(hours, "hour");
};
