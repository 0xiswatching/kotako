import { SUNRISE, SUNSET } from "../../world/daylight.ts";
import { PLACE_IDS } from "../../world/map.ts";
import type { Point } from "../../world/map.ts";
import type { Weather } from "../../world/weather.ts";
import type { Mix } from "../sound/mix.ts";
import { bubbleSources } from "./adrift.ts";
import { drawnAt } from "./drawn.ts";
import type { Drawn } from "./drawn.ts";
import { METRES_PER_UNIT, SHORE } from "./island.ts";
import { HAUNTS, RADIO_AT } from "./layout.ts";
import { clamp, smoothstep } from "./maths.ts";
import { TREES } from "./planting.ts";
import { offLine } from "./sight.ts";
import { STRENGTH } from "./wind.ts";

/**
 * What the reef sounds like from where the camera is. Close in, it is what
 * is near Kotako: the open water if the reef's edge is, the current if
 * anything grows there for it to move, whoever lives by, a string of bubbles
 * if one comes up, and the buoy's hum while Kotako listens to it. Pulled
 * back to take in the whole reef, it is mostly the deep.
 *
 * Some of what this is worked out from keeps the names the code had when
 * the reef was an island (see `drawn.ts`): `SHORE` is the reef's edge,
 * `TREES` is what stands tall on it, `STRENGTH` is how hard the current
 * runs, `frogs` are the garden eels of the Clam Garden, and `RADIO_AT` is
 * where the buoy's hum comes from.
 */

/** What the camera is trained on, and how far back from it the camera is. */
export interface Ear {
  at: Point;
  /** In metres. */
  back: number;
}

export interface Heard extends Ear {
  /** The hour on the reef's clock, from 0 up to 24. */
  hour: number;
  weather: Weather;
  /** Whether Kotako is listening to the buoy's hum at the Mooring. */
  listening: boolean;
  /** Whether Kotako is eating, which is where the camera is looking. */
  eating: boolean;
  /** Whether Kotako has the phone out, and is writing on it. */
  writing: boolean;
  /** Whether Kotako is at the panel on the buoy, looking something up. */
  browsing: boolean;
}

/** How far a point is from the nearest stretch of the reef's edge, in metres. */
export const edgeFrom = (point: Point): number => {
  let least = Number.POSITIVE_INFINITY;

  for (const [index, from] of SHORE.entries()) {
    const to = SHORE[(index + 1) % SHORE.length] ?? from;
    least = Math.min(least, offLine(point, from, to));
  }

  return least * METRES_PER_UNIT;
};

/** The current is heard in what grows from this far off, in metres. */
const GROWTH_REACH = 14;

/** This many tall things right beside it are as overgrown as a spot gets. */
const GROWTH_FULL = 4;

/** How much there is growing round a point: 0 on open sand, 1 in a thicket. */
export const growthBy = (point: Point): number => {
  let grown = 0;

  for (const tree of TREES) {
    const away =
      Math.hypot(tree.x - point.x, tree.y - point.y) * METRES_PER_UNIT;

    grown += Math.max(0, 1 - away / GROWTH_REACH);
  }

  return Math.min(1, grown / GROWTH_FULL);
};

/** Where the strings of bubbles come up, which never changes. */
const STRINGS = bubbleSources();

/** One string of bubbles is heard from this far off, in metres. */
const BUBBLE_REACH = 16;

/** This many strings right beside it are as bubbly as a spot gets. */
const STRINGS_FULL = 2;

/**
 * How much is bubbling up round a point: nothing away from every string, a
 * little beside one, and 1 among the vents of the Warm Seep, where three
 * come up together.
 */
export const bubblesBy = (point: Point): number => {
  let rising = 0;

  for (const source of STRINGS) {
    const away =
      Math.hypot(source.x - point.x, source.y - point.y) * METRES_PER_UNIT;

    rising += Math.max(0, 1 - away / BUBBLE_REACH);
  }

  return Math.min(1, rising / STRINGS_FULL);
};

/** Whoever lives at a place is heard from this far off, in metres. */
const ANIMAL_REACH = 28;

/** How near a point is to where one kind of neighbour lives: 1 is among them. */
const nearTo = (kind: Drawn, point: Point): number => {
  let nearest = 0;

  for (const place of PLACE_IDS) {
    const haunt = HAUNTS[place];

    if (haunt !== undefined && drawnAt(place) === kind) {
      const away =
        Math.hypot(haunt.at.x - point.x, haunt.at.y - point.y) *
        METRES_PER_UNIT;

      nearest = Math.max(nearest, 1 - smoothstep(away / ANIMAL_REACH));
    }
  }

  return nearest;
};

/** How long the light takes to come and go, in hours. */
const HALF_LIGHT = 1.4;
const NOON = 12;

/** How much of the night it is: 1 in the dark, 0 by day. */
export const nightAt = (hour: number): number =>
  hour < NOON
    ? 1 - smoothstep((hour - (SUNRISE - HALF_LIGHT)) / HALF_LIGHT)
    : smoothstep((hour - (SUNSET - HALF_LIGHT / 2)) / HALF_LIGHT);

/** The whales are heard most a little after the sun comes up. */
const SONG_AT = SUNRISE + 0.9;
const SONG_LASTS = 1.3;

/** How much the whales sing at an hour: most at dawn, and not at night. */
const songAt = (hour: number): number => {
  const up =
    smoothstep((hour - (SUNRISE - 0.6)) / 1) *
    (1 - smoothstep((hour - (SUNSET - 1.6)) / HALF_LIGHT));

  const chorus = Math.exp(-(((hour - SONG_AT) / SONG_LASTS) ** 2));

  return up * (0.25 + 0.75 * chorus);
};

/** The deep is heard this much from anywhere on the reef: it is all round. */
const DEEP_EVERYWHERE = 0.45;

/** At the reef's edge it is at its loudest, and from this far in it is least. */
const EDGE_FROM = 3;
const EDGE_REACH = 42;

/** How far back the camera is as the whole reef starts to be heard at once. */
const WHOLE_FROM = 40;
const WHOLE_BY = 160;

/** The buoy's hum is a small sound: it is heard from this far off, in metres. */
const HUM_REACH = 30;

/** How near a point is to where the buoy hums: 1 is beside it. */
const nearHum = (point: Point): number =>
  1 -
  smoothstep(
    (Math.hypot(RADIO_AT.x - point.x, RADIO_AT.y - point.y) * METRES_PER_UNIT) /
      HUM_REACH
  );

/**
 * What Kotako is busy with makes a small sound: eating, the phone, the
 * panel. Each is heard from as close as the camera usually is, and not at
 * all from this far back, in metres.
 */
const SMALL_FROM = 7;
const SMALL_GONE = 24;

/** How loud each of the reef's sounds is, from where the camera is. */
export const mixFor = ({
  at,
  back,
  browsing,
  eating,
  hour,
  listening,
  weather,
  writing,
}: Heard): Mix => {
  const far = smoothstep((back - WHOLE_FROM) / (WHOLE_BY - WHOLE_FROM));
  const surging = weather === "surge";
  // A surge drowns the small sounds of the reef, and the far ones.
  const hushed = surging ? 0.15 : 1;
  const flow = STRENGTH[weather];
  const night = nightAt(hour);
  const edge = 1 - smoothstep((edgeFrom(at) - EDGE_FROM) / EDGE_REACH);

  const small = 1 - smoothstep((back - SMALL_FROM) / (SMALL_GONE - SMALL_FROM));

  return {
    bubbles: bubblesBy(at) * (1 - far),
    current: flow * (0.3 + 0.7 * growthBy(at)) * (1 - 0.4 * far),
    deep:
      clamp(
        DEEP_EVERYWHERE + (1 - DEEP_EVERYWHERE) * Math.max(edge, far * 0.85),
        0,
        1
      ) *
      (0.8 + 0.2 * flow),
    eating: eating ? small : 0,
    fish: nearTo("frogs", at) * hushed * (0.3 + 0.7 * night) * (1 - far),
    hum: listening ? nearHum(at) * (1 - far) : 0,
    panel: browsing ? small : 0,
    phone: writing ? small : 0,
    shrimp: night * hushed * (1 - 0.75 * far),
    surge: surging ? 1 : 0,
    // They are a long way off, so they are heard as well from far back.
    whales: songAt(hour) * hushed * (0.6 + 0.4 * far),
  };
};
