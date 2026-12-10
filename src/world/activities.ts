import type { LandmarkId } from "./landmarks.ts";
import type { PlaceId } from "./map.ts";
import { PLACES } from "./map.ts";
import type { NeedId, Needs } from "./needs.ts";
import { BASE_DRAIN, NEED_IDS } from "./needs.ts";
import type { Weather } from "./weather.ts";

/**
 * What Kotako can be doing at any moment, and what each activity does to
 * Kotako's needs while it lasts.
 */

/** The one thing each place is for. */
export const USE_KINDS = [
  "nap",
  "eat",
  "soak",
  "tinker",
  "listen",
  "gaze",
  "greet",
  "play",
] as const;

export type UseKind = (typeof USE_KINDS)[number];

export type ActivityKind =
  | "idle"
  | "walking"
  | "waiting"
  | "thinking"
  | "inspecting"
  | "wandering"
  | "watching"
  | "browsing"
  | "posting"
  | "with_fish"
  | "making"
  | "sleeping"
  | UseKind;

export interface Activity {
  kind: ActivityKind;
  /** Where it is happening. For walking, where the walk started. */
  placeId: PlaceId;
  startedAt: number;
  /** When it finishes. Null for idling, which lasts until something starts. */
  endsAt: number | null;
  /** For walking: every place passed through, first to last. */
  route?: PlaceId[];
  /**
   * The landmark Kotako is out at, off the track from the place. For
   * walking, the landmark the walk ends at.
   */
  landmark?: LandmarkId;
  /** For walking: the landmark the walk sets out from. */
  leaving?: LandmarkId;
  /** For a walk out to a landmark: whether Kotako has not been there before. */
  finding?: boolean;
  /** Whether finishing it will lift Kotako's mood. */
  rewarding?: boolean;
}

/**
 * An activity as it is when done out at a landmark, or as it was given when
 * Kotako is at none.
 */
export const outAt = (
  activity: Activity,
  landmark: LandmarkId | null | undefined
): Activity =>
  landmark === null || landmark === undefined
    ? activity
    : { ...activity, landmark };

/** Activities are measured in minutes, and kept in seconds. */
const MINUTES = 60;
const HOURS = 60 * MINUTES;

interface Use {
  place: PlaceId;
  seconds: number;
  /** The need this is mainly for. */
  serves: NeedId;
  /** How much each need gains over the whole activity. */
  gains: Partial<Needs>;
  /** How long before Kotako can do it again. */
  cooldownSeconds: number;
}

export const USES: Readonly<Record<UseKind, Use>> = {
  soak: {
    cooldownSeconds: 20 * MINUTES,
    gains: { belly: 0.08, comfort: 0.45 },
    place: "seep",
    seconds: 3 * MINUTES,
    serves: "comfort",
  },
  eat: {
    cooldownSeconds: 45 * MINUTES,
    gains: { belly: 0.6 },
    place: "clams",
    seconds: 10 * MINUTES,
    serves: "belly",
  },
  gaze: {
    cooldownSeconds: 60 * MINUTES,
    gains: { curiosity: 0.5 },
    place: "dropoff",
    seconds: 8 * MINUTES,
    serves: "curiosity",
  },
  greet: {
    cooldownSeconds: 60 * MINUTES,
    gains: { company: 0.55 },
    place: "pass",
    seconds: 10 * MINUTES,
    serves: "company",
  },
  listen: {
    cooldownSeconds: 45 * MINUTES,
    gains: { company: 0.3, curiosity: 0.15 },
    place: "mooring",
    seconds: 10 * MINUTES,
    serves: "company",
  },
  nap: {
    cooldownSeconds: 2 * HOURS,
    gains: { comfort: 0.15, rest: 0.3 },
    place: "den",
    seconds: 30 * MINUTES,
    serves: "rest",
  },
  play: {
    cooldownSeconds: 45 * MINUTES,
    gains: { comfort: 0.4, curiosity: 0.1 },
    place: "shallows",
    seconds: 10 * MINUTES,
    serves: "comfort",
  },
  tinker: {
    cooldownSeconds: 60 * MINUTES,
    gains: { curiosity: 0.45 },
    place: "wreck",
    seconds: 15 * MINUTES,
    serves: "curiosity",
  },
};

/**
 * The Mooring has a second thing to do, beside the one it is for: looking
 * something up on the instrument panel on the side of the block.
 */
export const BROWSE_PLACE: PlaceId = "mooring";
export const BROWSE_SECONDS = 5 * MINUTES;

/** The panel needs a long rest between goes. */
export const BROWSE_COOLDOWN_SECONDS = 60 * MINUTES;
const BROWSE_GAIN = 0.4;

/**
 * Where Kotako has a name on X, Kotako keeps a phone that does one thing:
 * a post there, or an answer to someone who wrote to Kotako. It can be got
 * out anywhere. Writing on it is short, and Kotako stops to do it, and
 * writing to people is a little company.
 */
export const POST_SECONDS = 2 * MINUTES;
const POST_GAIN = 0.15;

/**
 * Playing with the fish visitors swim as, where there are some about
 * Kotako: swimming round with them for a few minutes, wherever Kotako is.
 * It is good company.
 */
export const FISH_PLAY_SECONDS = 4 * MINUTES;
const FISH_PLAY_GAIN = 0.25;

/**
 * The Wreck has a second thing to do as well: making one thing, start to
 * finish, at the workbench. It takes a good while, and Kotako makes one thing
 * a day at most: the bench is put away until the next morning.
 */
export const MAKE_PLACE: PlaceId = "wreck";
export const MAKE_SECONDS = 30 * MINUTES;
const MAKE_GAIN = 0.5;

export const INSPECT_SECONDS = 2 * MINUTES;
export const INSPECT_COOLDOWN_SECONDS = 30 * MINUTES;
const INSPECT_GAIN = 0.08;

/**
 * A wander off the track that goes nowhere in particular: a turn about the
 * ground near a place, and back.
 */
export const WANDER_SECONDS = 5 * MINUTES;

/**
 * Sitting down to think something through takes a while, and is not done
 * again straight away. It feeds curiosity a little.
 */
export const THINK_SECONDS = 10 * MINUTES;
export const THINK_COOLDOWN_SECONDS = 45 * MINUTES;
const THINK_GAIN = 0.08;

export const WANDER_COOLDOWN_SECONDS = 30 * MINUTES;
const WANDER_GAIN = 0.1;

/** How much coming across somewhere new does for curiosity. */
const FIND_GAIN = 0.3;

/**
 * Sitting with the animals that live beside a place. It is short, fills the
 * company need a little, and they go shy for a while afterwards.
 */
export const WATCH_SECONDS = 5 * MINUTES;
export const WATCH_COOLDOWN_SECONDS = 40 * MINUTES;
const WATCH_GAIN = 0.25;

/** The use a place offers. Every place has exactly one. */
export const offeredAt = (place: PlaceId): UseKind => {
  const kind = USE_KINDS.find((candidate) => USES[candidate].place === place);

  if (!kind) {
    throw new Error(`No use is defined for ${place}.`);
  }

  return kind;
};

const USE_NAMES = new Set<string>(USE_KINDS);

export const isUse = (kind: ActivityKind): kind is UseKind =>
  USE_NAMES.has(kind);

/**
 * Whether there is something over Kotako to keep the sea off. There is
 * none between places, and none out at a landmark.
 */
export const isUnderCover = (activity: Activity): boolean =>
  activity.kind !== "walking" &&
  activity.landmark === undefined &&
  PLACES[activity.placeId].sheltered;

/** Crawling from place to place is tiring. */
const WALKING_REST_FACTOR = 2;

const MS_PER_SECOND = 1000;

/**
 * While asleep, rest comes back and everything else slows or pauses. A sleep
 * is half an hour, four times a day, so it has to do a lot in a little: one
 * brings back half of all the rest there is, which is nearly twice what the
 * five and a half hours before it took, and a quarter of all the comfort.
 * A Kotako that gets to bed ten minutes late still wakes rested.
 */
const SLEEPING_RATES: Readonly<Needs> = {
  belly: -BASE_DRAIN.belly * 0.2,
  comfort: 1 / (2 * HOURS),
  company: 0,
  curiosity: 0,
  rest: 1 / HOURS,
};

/** How much faster comfort runs down in each state of the sea. */
const WEATHER_DISCOMFORT: Readonly<Record<Weather, number>> = {
  murky: 1.4,
  calm: 1,
  warm: 3,
  surge: 2.5,
};

/** Under cover, the sea barely matters. */
const SHELTER_DISCOMFORT = 0.3;

const baseRates = (): Needs => {
  const rates = { ...BASE_DRAIN };

  for (const id of NEED_IDS) {
    rates[id] = -BASE_DRAIN[id];
  }

  return rates;
};

const activityRates = (activity: Activity): Needs => {
  if (activity.kind === "sleeping") {
    return { ...SLEEPING_RATES };
  }

  const rates = baseRates();

  if (activity.kind === "walking") {
    rates.rest *= WALKING_REST_FACTOR;

    // The walk that comes across somewhere new is worth the whole of it.
    if (activity.finding && activity.endsAt !== null) {
      const seconds = (activity.endsAt - activity.startedAt) / MS_PER_SECOND;
      rates.curiosity = FIND_GAIN / Math.max(1, seconds);
    }
  }

  if (activity.kind === "wandering") {
    rates.curiosity = WANDER_GAIN / WANDER_SECONDS;
  }

  if (activity.kind === "inspecting") {
    rates.curiosity = INSPECT_GAIN / INSPECT_SECONDS;
  }

  if (activity.kind === "thinking") {
    rates.curiosity = THINK_GAIN / THINK_SECONDS;
  }

  if (activity.kind === "watching") {
    rates.company = WATCH_GAIN / WATCH_SECONDS;
  }

  if (activity.kind === "browsing") {
    rates.curiosity = BROWSE_GAIN / BROWSE_SECONDS;
  }

  if (activity.kind === "posting") {
    rates.company = POST_GAIN / POST_SECONDS;
  }

  if (activity.kind === "with_fish") {
    rates.company = FISH_PLAY_GAIN / FISH_PLAY_SECONDS;
  }

  if (activity.kind === "making") {
    rates.curiosity = MAKE_GAIN / MAKE_SECONDS;
  }

  if (isUse(activity.kind)) {
    const use = USES[activity.kind];

    for (const id of NEED_IDS) {
      const gain = use.gains[id];

      if (gain !== undefined) {
        rates[id] = gain / use.seconds;
      }
    }
  }

  return rates;
};

/**
 * How fast each need is changing, per second, given what Kotako is doing and
 * the weather. Positive numbers are a need being met.
 */
export const needRates = (activity: Activity, weather: Weather): Needs => {
  const rates = activityRates(activity);

  if (rates.comfort < 0) {
    rates.comfort *= isUnderCover(activity)
      ? SHELTER_DISCOMFORT
      : WEATHER_DISCOMFORT[weather];
  }

  return rates;
};
