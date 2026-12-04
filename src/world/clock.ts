/**
 * Pikku's clock. World time is a count of milliseconds, and one day for Pikku
 * lasts one real hour: 50 minutes awake, then 10 minutes asleep.
 */

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;

/** One full day for Pikku. */
export const DAY_MS = 60 * MINUTE;
/** The sleep at the end of each day. */
export const SLEEP_MS = 10 * MINUTE;
export const AWAKE_MS = DAY_MS - SLEEP_MS;

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
/** The hour on Pikku's clock when a day starts. */
const WAKE_HOUR = 6;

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
 * in development to watch a whole day in a few minutes.
 */
export const toWorldTime = (realMs: number, scale = 1): number =>
  Math.floor(realMs * scale);

export const dayIndex = (at: number): number => Math.floor(at / DAY_MS);

/** When the day containing `at` began, which is when Pikku woke up. */
export const dayStartAt = (at: number): number => dayIndex(at) * DAY_MS;

/** When Pikku should be asleep by on the day containing `at`. */
export const bedtimeAt = (at: number): number => dayStartAt(at) + AWAKE_MS;

/** When the day after the one containing `at` begins. */
export const nextWakeAt = (at: number): number => dayStartAt(at) + DAY_MS;

export const isSleepTime = (at: number): boolean => at >= bedtimeAt(at);

/** The hour on Pikku's 24-hour clock, as a fraction: 13.5 is half past one. */
export const hourOfDay = (at: number): number => {
  const elapsed = (at - dayStartAt(at)) / DAY_MS;
  return (WAKE_HOUR + elapsed * HOURS_PER_DAY) % HOURS_PER_DAY;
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
  const totalMinutes = Math.floor(hourOfDay(at) * MINUTES_PER_HOUR);
  const hour = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minute = totalMinutes % MINUTES_PER_HOUR;
  const noon = HOURS_PER_DAY / 2;
  const suffix = hour < noon ? "am" : "pm";
  const displayHour = hour % noon === 0 ? noon : hour % noon;
  return `${displayHour}:${String(minute).padStart(2, "0")} ${suffix}`;
};
