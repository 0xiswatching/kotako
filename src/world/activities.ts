import type { PlaceId } from "./map.ts";
import { PLACES } from "./map.ts";
import type { NeedId, Needs } from "./needs.ts";
import { BASE_DRAIN, NEED_IDS } from "./needs.ts";
import type { Weather } from "./weather.ts";

/**
 * What Pikku can be doing at any moment, and what each activity does to
 * Pikku's needs while it lasts.
 */

/** The one thing each place is for. */
export const USE_KINDS = [
  "nap",
  "eat",
  "drink",
  "tinker",
  "listen",
  "gaze",
  "greet",
  "paddle",
] as const;

export type UseKind = (typeof USE_KINDS)[number];

export type ActivityKind =
  | "idle"
  | "walking"
  | "waiting"
  | "inspecting"
  | "browsing"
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
  /** Whether finishing it will lift Pikku's mood. */
  rewarding?: boolean;
}

interface Use {
  place: PlaceId;
  seconds: number;
  /** The need this is mainly for. */
  serves: NeedId;
  /** How much each need gains over the whole activity. */
  gains: Partial<Needs>;
  /** How long before Pikku can do it again. */
  cooldownSeconds: number;
}

export const USES: Readonly<Record<UseKind, Use>> = {
  drink: {
    cooldownSeconds: 45,
    gains: { belly: 0.08, comfort: 0.45 },
    place: "soak",
    seconds: 18,
    serves: "comfort",
  },
  eat: {
    cooldownSeconds: 60,
    gains: { belly: 0.6 },
    place: "patch",
    seconds: 24,
    serves: "belly",
  },
  gaze: {
    cooldownSeconds: 90,
    gains: { curiosity: 0.5 },
    place: "lookout",
    seconds: 28,
    serves: "curiosity",
  },
  greet: {
    cooldownSeconds: 60,
    gains: { company: 0.55 },
    place: "jetty",
    seconds: 30,
    serves: "company",
  },
  listen: {
    cooldownSeconds: 60,
    gains: { company: 0.3, curiosity: 0.15 },
    place: "milk-bar",
    seconds: 30,
    serves: "company",
  },
  nap: {
    cooldownSeconds: 120,
    gains: { comfort: 0.15, rest: 0.3 },
    place: "hollow",
    seconds: 45,
    serves: "rest",
  },
  paddle: {
    cooldownSeconds: 60,
    gains: { comfort: 0.4, curiosity: 0.1 },
    place: "cove",
    seconds: 30,
    serves: "comfort",
  },
  tinker: {
    cooldownSeconds: 90,
    gains: { curiosity: 0.45 },
    place: "shed",
    seconds: 36,
    serves: "curiosity",
  },
};

/**
 * The Milk Bar has a second thing to do, beside the one it is for: looking
 * something up on the old computer out the back.
 */
export const BROWSE_PLACE: PlaceId = "milk-bar";
export const BROWSE_SECONDS = 45;
/** The old computer needs a long rest between goes. */
export const BROWSE_COOLDOWN_SECONDS = 900;
const BROWSE_GAIN = 0.4;

export const INSPECT_SECONDS = 8;
export const INSPECT_COOLDOWN_SECONDS = 40;
const INSPECT_GAIN = 0.08;

/** The use a place offers. Every place has exactly one. */
export const offeredAt = (place: PlaceId): UseKind => {
  const kind = USE_KINDS.find((candidate) => USES[candidate].place === place);
  if (!kind) {
    throw new Error(`No use is defined for ${place}.`);
  }
  return kind;
};

export const isUse = (kind: ActivityKind): kind is UseKind =>
  USE_KINDS.includes(kind as UseKind);

/** Walking is tiring. */
const WALKING_REST_FACTOR = 2;

/** While asleep, rest comes back and everything else slows or pauses. */
const SLEEPING_RATES: Readonly<Needs> = {
  belly: -BASE_DRAIN.belly * 0.2,
  comfort: 1 / 900,
  company: 0,
  curiosity: 0,
  rest: 1 / 420,
};

/** How much faster comfort runs down in each kind of weather. */
const WEATHER_DISCOMFORT: Readonly<Record<Weather, number>> = {
  breezy: 1.4,
  clear: 1,
  hot: 3,
  rain: 2.5,
};

/** Under cover, the weather barely matters. */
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
  }
  if (activity.kind === "inspecting") {
    rates.curiosity = INSPECT_GAIN / INSPECT_SECONDS;
  }
  if (activity.kind === "browsing") {
    rates.curiosity = BROWSE_GAIN / BROWSE_SECONDS;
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
 * How fast each need is changing, per second, given what Pikku is doing and
 * the weather. Positive numbers are a need being met.
 */
export const needRates = (activity: Activity, weather: Weather): Needs => {
  const rates = activityRates(activity);
  if (rates.comfort < 0) {
    const sheltered =
      activity.kind !== "walking" && PLACES[activity.placeId].sheltered;
    rates.comfort *= sheltered
      ? SHELTER_DISCOMFORT
      : WEATHER_DISCOMFORT[weather];
  }
  return rates;
};
