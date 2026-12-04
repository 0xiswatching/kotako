import type { Activity, ActivityKind } from "./activities.ts";
import { PLACES } from "./map.ts";

/** Plain-English descriptions of what Pikku is doing, for people watching. */

const DOING: Readonly<Record<ActivityKind, (place: string) => string>> = {
  drink: (place) => `Having a drink at ${place}`,
  eat: (place) => `Having a feed at ${place}`,
  gaze: (place) => `Taking in the view from ${place}`,
  greet: (place) => `Watching the ferry come in at ${place}`,
  idle: (place) => `Pottering about at ${place}`,
  inspecting: (place) => `Having a good look around ${place}`,
  listen: (place) => `Listening to the radio at ${place}`,
  nap: (place) => `Having a nap in ${place}`,
  paddle: (place) => `Paddling in the shallows at ${place}`,
  sleeping: (place) => `Fast asleep in ${place}`,
  tinker: (place) => `Tinkering in ${place}`,
  waiting: (place) => `Sitting quietly at ${place}`,
  walking: (place) => `Hopping to ${place}`,
};

const DID: Readonly<Record<ActivityKind, (place: string) => string | null>> = {
  drink: (place) => `Pikku had a long drink at ${place}.`,
  eat: (place) => `Pikku had a feed at ${place}.`,
  gaze: (place) => `Pikku took in the view from ${place}.`,
  greet: (place) => `Pikku watched the ferry come in at ${place}.`,
  idle: () => null,
  inspecting: (place) => `Pikku had a good look around ${place}.`,
  listen: (place) => `Pikku listened to the radio at ${place}.`,
  nap: (place) => `Pikku had a nap in ${place}.`,
  paddle: (place) => `Pikku paddled in the shallows at ${place}.`,
  sleeping: () => "Pikku woke up.",
  tinker: (place) => `Pikku tinkered in ${place}.`,
  waiting: () => null,
  walking: (place) => `Pikku reached ${place}.`,
};

const placeName = (activity: Activity): string =>
  PLACES[activity.route?.at(-1) ?? activity.placeId].name;

/** What Pikku is doing right now, such as "Hopping to the Lookout". */
export const describeDoing = (activity: Activity): string =>
  DOING[activity.kind](placeName(activity));

/** What Pikku just finished, or null if it isn't worth a mention. */
export const describeDone = (activity: Activity): string | null =>
  DID[activity.kind](placeName(activity));
