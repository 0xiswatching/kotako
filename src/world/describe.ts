import type { Activity, ActivityKind } from "./activities.ts";
import type { DayPhase } from "./clock.ts";
import type { Place } from "./map.ts";
import { PLACES } from "./map.ts";
import type { Weather } from "./weather.ts";

/** Plain-English descriptions of what Pikku is doing, for people watching. */

const DOING: Readonly<Record<ActivityKind, (place: string) => string>> = {
  browsing: (place) => `Looking something up on the old computer at ${place}`,
  drink: (place) => `Having a drink at ${place}`,
  eat: (place) => `Having a feed at ${place}`,
  gaze: (place) => `Taking in the view from ${place}`,
  greet: (place) => `Watching the ferry come in at ${place}`,
  idle: (place) => `Pottering about at ${place}`,
  inspecting: (place) => `Having a good look around ${place}`,
  listen: (place) => `Listening to the radio at ${place}`,
  making: (place) => `Making something at the workbench in ${place}`,
  nap: (place) => `Having a nap in ${place}`,
  paddle: (place) => `Paddling in the shallows at ${place}`,
  sleeping: (place) => `Fast asleep in ${place}`,
  tinker: (place) => `Tinkering in ${place}`,
  waiting: (place) => `Sitting quietly at ${place}`,
  walking: (place) => `Walking to ${place}`,
};

const DID: Readonly<Record<ActivityKind, (place: string) => string | null>> = {
  browsing: (place) => `Pikku got up from the old computer at ${place}.`,
  drink: (place) => `Pikku had a long drink at ${place}.`,
  eat: (place) => `Pikku had a feed at ${place}.`,
  gaze: (place) => `Pikku took in the view from ${place}.`,
  greet: (place) => `Pikku watched the ferry come in at ${place}.`,
  idle: () => null,
  inspecting: (place) => `Pikku had a good look around ${place}.`,
  listen: (place) => `Pikku listened to the radio at ${place}.`,
  making: (place) => `Pikku put the tools down at the workbench in ${place}.`,
  nap: (place) => `Pikku had a nap in ${place}.`,
  paddle: (place) => `Pikku paddled in the shallows at ${place}.`,
  sleeping: () => "Pikku woke up.",
  tinker: (place) => `Pikku tinkered in ${place}.`,
  waiting: () => null,
  walking: (place) => `Pikku reached ${place}.`,
};

/** The place an activity is about: where it happens, or where a walk ends. */
export const placeOf = (activity: Activity): Place =>
  PLACES[activity.route?.at(-1) ?? activity.placeId];

const placeName = (activity: Activity): string => placeOf(activity).name;

/** What Pikku is doing right now, such as "Walking to the Lookout". */
export const describeDoing = (activity: Activity): string =>
  DOING[activity.kind](placeName(activity));

/** What Pikku just finished, or null if it isn't worth a mention. */
export const describeDone = (activity: Activity): string | null =>
  DID[activity.kind](placeName(activity));

/** A word for each stretch of a feeling, with the lowest value it covers. */
type Scale = readonly (readonly [number, string])[];

const MOOD_WORDS: Scale = [
  [0.75, "Delighted"],
  [0.45, "Cheerful"],
  [0.15, "Content"],
  [-0.15, "A bit flat"],
  [-0.5, "Glum"],
];

const ENERGY_WORDS: Scale = [
  [0.6, "Full of beans"],
  [0.25, "Lively"],
  [-0.15, "Steady"],
  [-0.5, "Tired"],
];

const wordFor = (value: number, scale: Scale, lowest: string): string =>
  scale.find(([from]) => value >= from)?.[1] ?? lowest;

/** A word for a mood from -1 to 1, such as "Cheerful". */
export const describeMood = (mood: number): string =>
  wordFor(mood, MOOD_WORDS, "Miserable");

/** A word for an energy from -1 to 1, such as "Lively". */
export const describeEnergy = (energy: number): string =>
  wordFor(energy, ENERGY_WORDS, "Worn out");

const WEATHER_WORDS: Readonly<Record<Weather, string>> = {
  breezy: "Breezy",
  clear: "Clear",
  hot: "Hot",
  rain: "Rainy",
};

/** A word for the weather, such as "Breezy". */
export const describeWeather = (weather: Weather): string =>
  WEATHER_WORDS[weather];

/** The weather and the time of day together, such as "Breezy afternoon". */
export const describeSky = (weather: Weather, phase: DayPhase): string =>
  `${WEATHER_WORDS[weather]} ${phase}`;
