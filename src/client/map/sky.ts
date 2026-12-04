import type { Weather } from "../../world/weather.ts";
import type { Rgb } from "./colours.ts";
import { mix, multiply, smoothstep } from "./colours.ts";

/**
 * The light over the island. The whole map is painted in daylight colours,
 * then a tint is laid over it for the time of day and the weather.
 */

const DAYLIGHT: Rgb = [255, 255, 255];
const NIGHT: Rgb = [104, 120, 184];

/** The tint at each hour on Pikku's clock. In between, it blends. */
const SKY: readonly (readonly [number, Rgb])[] = [
  [0, NIGHT],
  [4.6, NIGHT],
  [5.6, [168, 158, 198]],
  [6.6, [255, 232, 206]],
  [8, DAYLIGHT],
  [16, DAYLIGHT],
  [17.6, [255, 230, 196]],
  [19, [224, 188, 198]],
  [20.2, [136, 134, 188]],
  [21.4, NIGHT],
  [24, NIGHT],
];

const WEATHER_TINT: Readonly<Record<Weather, Rgb>> = {
  breezy: DAYLIGHT,
  clear: DAYLIGHT,
  hot: [255, 245, 224],
  rain: [204, 214, 228],
};

const skyAt = (hour: number): Rgb => {
  for (const [index, [until, colour]] of SKY.entries()) {
    const before = SKY[index - 1];
    if (before && hour <= until) {
      const [from, previous] = before;
      return mix(previous, colour, (hour - from) / (until - from));
    }
  }
  return NIGHT;
};

/** The tint over the map at an hour on Pikku's clock, in the given weather. */
export const tintAt = (hour: number, weather: Weather): Rgb =>
  multiply(skyAt(hour), WEATHER_TINT[weather]);

const LAMPS_ON_FROM = 18.4;
const LAMPS_OFF_FROM = 5.4;
/** How many hours the lamps take to come up or go down. */
const LAMP_FADE_HOURS = 1.2;

/** How brightly the lamps are lit at an hour, from 0 to 1. */
export const lampGlowAt = (hour: number): number =>
  hour >= LAMPS_OFF_FROM && hour < LAMPS_ON_FROM
    ? 1 - smoothstep((hour - LAMPS_OFF_FROM) / LAMP_FADE_HOURS)
    : smoothstep(
        (hour >= LAMPS_ON_FROM ? hour - LAMPS_ON_FROM : LAMP_FADE_HOURS) /
          LAMP_FADE_HOURS
      );
