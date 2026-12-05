/**
 * What Pikku has been curious about lately. Each thing Pikku reads adds to
 * the subjects it was about, and every subject fades with the days, so the
 * list follows what Pikku has actually been looking into. It is offered to
 * the mind as a nudge. What to look up is still Pikku's choice.
 */

export interface Interest {
  subject: string;
  /** How keen Pikku was on the day it was last added to. */
  weight: number;
  touchedOn: number;
}

/** A subject loses half its pull in this many days. */
export const INTEREST_HALF_LIFE_DAYS = 3;

/** How many subjects are kept at most. */
export const INTEREST_SLOTS = 24;

/** A subject fainter than this is dropped. */
const FORGET_BELOW = 0.05;

/** No subject grows past this, however often it comes up. */
const WEIGHT_CEILING = 4;
const SUBJECT_MAX_LENGTH = 24;
const SUBJECT_MAX_WORDS = 2;

/** How keen Pikku is on a subject on a given day. */
export const weightOn = (interest: Interest, day: number): number =>
  interest.weight *
  0.5 ** (Math.max(0, day - interest.touchedOn) / INTEREST_HALF_LIFE_DAYS);

/**
 * A subject as it is kept: lower-case words of letters only, or null if
 * nothing usable is left. Subjects come from a model that has read the web,
 * so nothing is taken on trust.
 */
export const tidySubject = (text: string): string | null => {
  const bare = text
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+/u, "")
    .replace(/[^\p{L}\p{N}]+$/u, "");

  // Anything but words is not a subject: an address, say, or a sum.
  if (!/^[\p{L}\s-]+$/u.test(bare)) {
    return null;
  }

  const subject = bare.split(/\s+/u).slice(0, SUBJECT_MAX_WORDS).join(" ");

  return subject.length >= 3 && subject.length <= SUBJECT_MAX_LENGTH
    ? subject
    : null;
};

/** Adds to the pull of each subject, and lets go of the faintest. */
export const feed = (
  interests: readonly Interest[],
  subjects: readonly string[],
  day: number,
  by = 1
): Interest[] => {
  const held = new Map<string, number>();

  for (const interest of interests) {
    held.set(interest.subject, weightOn(interest, day));
  }

  for (const subject of new Set(subjects)) {
    held.set(subject, Math.min(WEIGHT_CEILING, (held.get(subject) ?? 0) + by));
  }

  const kept: Interest[] = [];

  for (const [subject, weight] of held) {
    if (weight >= FORGET_BELOW) {
      kept.push({ subject, touchedOn: day, weight });
    }
  }

  return kept
    .toSorted((first, second) => second.weight - first.weight)
    .slice(0, INTEREST_SLOTS);
};

/** The subjects Pikku is keenest on today, keenest first. */
export const keenest = (
  interests: readonly Interest[],
  day: number,
  limit: number
): string[] =>
  interests
    .flatMap((interest) => {
      const weight = weightOn(interest, day);

      return weight >= FORGET_BELOW
        ? [{ subject: interest.subject, weight }]
        : [];
    })
    .toSorted((first, second) => second.weight - first.weight)
    .slice(0, limit)
    .map((interest) => interest.subject);
