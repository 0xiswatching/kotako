/**
 * Pikku's clock. World time is a count of milliseconds, and it is real time:
 * a day for Pikku is a day for everyone else. Pikku wakes at six in the
 * morning and goes to bed at ten at night, by the island's own clock, which
 * is California's.
 */

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;

/**
 * A day by the clock. Pikku's own days are this long too, but for the two a
 * year on which the clocks change, which are an hour shorter and longer.
 */
export const DAY_MS = HOURS_PER_DAY * HOUR;

/** The hour on the island's clock when Pikku wakes and a day starts. */
export const WAKE_HOUR = 6;

/** The hour when Pikku should be asleep. */
export const BED_HOUR = 22;

export const AWAKE_MS = (BED_HOUR - WAKE_HOUR) * HOUR;

/** A night's sleep, on any night but the two when the clocks change. */
export const SLEEP_MS = DAY_MS - AWAKE_MS;

/** How long after midnight on the island's clock a day starts. */
const WAKE_MS = WAKE_HOUR * HOUR;

/**
 * How far the island's clock is from UTC. It keeps California's time, an
 * hour further on in summer than in winter.
 *
 * The rule is written out here, and not asked of whatever is running this,
 * because the server and every viewer work the time out for themselves and
 * have to agree. It is the one the United States has kept since 2007, used
 * for every year. If the law changes, this is the place to change it.
 */
const WINTER_OFFSET_MS = -8 * HOUR;
const SUMMER_OFFSET_MS = -7 * HOUR;

const MARCH = 2;
const NOVEMBER = 10;
const DAYS_PER_WEEK = 7;

/** The count of milliseconds starts on 1 January 1970, a Thursday. */
const FIRST_WEEKDAY = 4;

/** Two in the morning in winter, when the clocks go forward, by UTC. */
const FORWARD_HOUR_UTC = 10;

/** Two in the morning in summer, when they go back, by UTC. */
const BACK_HOUR_UTC = 9;

/** Midnight UTC on the first Sunday of a month. */
const firstSunday = (year: number, month: number): number => {
  const first = Date.UTC(year, month, 1);
  const weekday = (first / DAY_MS + FIRST_WEEKDAY) % DAYS_PER_WEEK;

  return first + ((DAYS_PER_WEEK - weekday) % DAYS_PER_WEEK) * DAY_MS;
};

interface Summer {
  from: number;
  to: number;
}

/** Each year's summer time once worked out, as it is asked for a great deal. */
const SUMMERS = new Map<number, Summer>();

/**
 * When summer time is kept in a year: from the second Sunday of March to
 * the first Sunday of November, changing at two in the morning each time.
 */
const summerOf = (year: number): Summer => {
  const known = SUMMERS.get(year);

  if (known !== undefined) {
    return known;
  }

  const summer = {
    from:
      firstSunday(year, MARCH) +
      DAYS_PER_WEEK * DAY_MS +
      FORWARD_HOUR_UTC * HOUR,
    to: firstSunday(year, NOVEMBER) + BACK_HOUR_UTC * HOUR,
  };

  SUMMERS.set(year, summer);

  return summer;
};

/** How far the island's clock is from UTC at a moment, in milliseconds. */
export const utcOffsetAt = (at: number): number => {
  const { from, to } = summerOf(new Date(at).getUTCFullYear());

  return at >= from && at < to ? SUMMER_OFFSET_MS : WINTER_OFFSET_MS;
};

/** How long after midnight it is by the island's clock, in milliseconds. */
const sinceMidnight = (at: number): number =>
  (((at + utcOffsetAt(at)) % DAY_MS) + DAY_MS) % DAY_MS;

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
  Math.floor((at + utcOffsetAt(at) - WAKE_MS) / DAY_MS);

/**
 * When a day began, by its index: six in the morning on the island's clock,
 * which is when Pikku wakes.
 */
export const dayStartOf = (day: number): number => {
  const onTheClock = day * DAY_MS + WAKE_MS;

  // The clocks change in the small hours and never near six, so what six
  // would be in winter is on the same side of any change as six really is.
  return onTheClock - utcOffsetAt(onTheClock - WINTER_OFFSET_MS);
};

/** When the day containing `at` began, which is when Pikku woke up. */
export const dayStartAt = (at: number): number => dayStartOf(dayIndex(at));

/** When Pikku should be asleep by on the day containing `at`. */
export const bedtimeAt = (at: number): number => dayStartAt(at) + AWAKE_MS;

/** When the day after the one containing `at` begins. */
export const nextWakeAt = (at: number): number => dayStartOf(dayIndex(at) + 1);

export const isSleepTime = (at: number): boolean => at >= bedtimeAt(at);

/** The hour on Pikku's 24-hour clock, as a fraction: 13.5 is half past one. */
export const hourOfDay = (at: number): number => sinceMidnight(at) / HOUR;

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
  const totalMinutes = Math.floor(sinceMidnight(at) / MINUTE);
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
