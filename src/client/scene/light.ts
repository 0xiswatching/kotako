import type { Weather } from "../../world/weather.ts";
import { mix, smoothstep } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import { blend, hex, shade } from "./palette.ts";

/**
 * The light over the island at each hour on Pikku's clock. There is one sun.
 * It rises in the east, crosses the south and sets in the west, and after
 * dark a low moon stands in for it. The rest is the glow of the sky above
 * and of the ground below, which is most of the light there is: shadows on
 * the island are soft and pale, not black.
 */

export interface Light {
  /** The way to the sun, or to the moon after dark, as a unit vector. */
  towardsSun: readonly [number, number, number];
  /** The sun's own light, as it falls on something facing it. */
  sun: Rgb;
  /** The light from the sky above, and from the ground below. */
  sky: Rgb;
  bounce: Rgb;
  /** The colour of the sky overhead, and down at the horizon. */
  zenith: Rgb;
  horizon: Rgb;
  /** How brightly the lamps are lit, and how clear the stars are: 0 to 1. */
  lamps: number;
  stars: number;
}

interface Moment {
  hour: number;
  sun: Rgb;
  sky: Rgb;
  bounce: Rgb;
  zenith: Rgb;
  horizon: Rgb;
}

const DARK: Rgb = [0, 0, 0];

const NIGHT: Omit<Moment, "hour"> = {
  bounce: hex("#3A4370"),
  horizon: hex("#2B3A6B"),
  sky: hex("#56689F"),
  sun: hex("#5A6C9E"),
  zenith: hex("#111B3D"),
};

const DAY: Omit<Moment, "hour"> = {
  bounce: hex("#A9988A"),
  horizon: hex("#A8D0F6"),
  sky: hex("#CDC8C8"),
  sun: shade(hex("#FFF6E6"), 0.46),
  zenith: hex("#5C9BEE"),
};

/** The light at each hour it turns at. In between, it blends. */
const MOMENTS: readonly Moment[] = [
  { hour: 0, ...NIGHT },
  { hour: 4.6, ...NIGHT },
  {
    bounce: hex("#5E5878"),
    horizon: hex("#E9A98F"),
    hour: 5.6,
    sky: hex("#8C86B8"),
    sun: DARK,
    zenith: hex("#3E4C8C"),
  },
  {
    bounce: hex("#9C8A7C"),
    horizon: hex("#F5CFAE"),
    hour: 6.6,
    sky: hex("#C4B6B4"),
    sun: shade(hex("#FFC08A"), 0.3),
    zenith: hex("#6E9BDC"),
  },
  { hour: 8, ...DAY },
  { hour: 16, ...DAY },
  {
    bounce: hex("#A48C76"),
    horizon: hex("#F6D2A8"),
    hour: 17.6,
    sky: hex("#CDC2BA"),
    sun: shade(hex("#FFD29A"), 0.34),
    zenith: hex("#6A98DC"),
  },
  {
    bounce: hex("#6E5C74"),
    horizon: hex("#F09A7E"),
    hour: 19,
    sky: hex("#A58FB0"),
    sun: shade(hex("#FF9460"), 0.2),
    zenith: hex("#4A5AA0"),
  },
  {
    bounce: hex("#3E4268"),
    horizon: hex("#4A4C82"),
    hour: 20.2,
    sky: hex("#5E669A"),
    sun: DARK,
    zenith: hex("#1E2A56"),
  },
  { hour: 21.4, ...NIGHT },
  { hour: 24, ...NIGHT },
];

const momentAt = (hour: number): Omit<Moment, "hour"> => {
  for (const [index, after] of MOMENTS.entries()) {
    const before = MOMENTS[index - 1];
    if (before && hour <= after.hour) {
      const amount = (hour - before.hour) / (after.hour - before.hour);
      return {
        bounce: blend(before.bounce, after.bounce, amount),
        horizon: blend(before.horizon, after.horizon, amount),
        sky: blend(before.sky, after.sky, amount),
        sun: blend(before.sun, after.sun, amount),
        zenith: blend(before.zenith, after.zenith, amount),
      };
    }
  }
  return NIGHT;
};

/** When the sun comes up and goes down, and how high it climbs at noon. */
export const SUNRISE = 5.6;
export const SUNSET = 20.2;
const NOON_HEIGHT = (58 / 180) * Math.PI;
/** The sun is never drawn lower than this, so shadows stay a sane length. */
const LOWEST = (9 / 180) * Math.PI;

/** Where the moon hangs: high in the north-west, all night. */
const MOON: readonly [number, number, number] = [-0.45, 0.72, -0.53];

const sunAt = (hour: number): readonly [number, number, number] => {
  const day = (hour - SUNRISE) / (SUNSET - SUNRISE);
  if (day <= 0 || day >= 1) {
    return MOON;
  }
  const height = Math.max(LOWEST, Math.sin(day * Math.PI) * NOON_HEIGHT);
  const round = day * Math.PI;
  return [
    Math.cos(height) * Math.cos(round),
    Math.sin(height),
    Math.cos(height) * Math.sin(round),
  ];
};

const RAIN_GREY = hex("#A9B4C2");
const RAIN_SKY = hex("#8E9BAD");

const underWeather = (
  moment: Omit<Moment, "hour">,
  weather: Weather
): Omit<Moment, "hour"> => {
  if (weather === "rain") {
    return {
      bounce: shade(moment.bounce, 0.86),
      horizon: blend(moment.horizon, shade(RAIN_GREY, 0.9), 0.75),
      sky: blend(shade(moment.sky, 0.9), shade(RAIN_GREY, 0.8), 0.4),
      sun: shade(moment.sun, 0.3),
      zenith: blend(moment.zenith, shade(RAIN_SKY, 0.8), 0.75),
    };
  }
  if (weather === "hot") {
    return {
      ...moment,
      horizon: blend(moment.horizon, hex("#F3E3C2"), 0.35),
      sun: shade(blend(moment.sun, hex("#5E4A2A"), 0.25), 1.2),
    };
  }
  return moment;
};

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

const STARS_FROM = 20;
const STARS_UNTIL = 5.2;

const starsAt = (hour: number, weather: Weather): number => {
  if (weather === "rain") {
    return 0;
  }
  return hour >= STARS_UNTIL && hour < STARS_FROM
    ? 1 - smoothstep(hour - STARS_UNTIL + 0.6)
    : smoothstep(mix(1, hour - STARS_FROM, hour >= STARS_FROM ? 1 : 0));
};

/** The light at an hour on Pikku's clock, in the given weather. */
export const lightAt = (hour: number, weather: Weather): Light => {
  const moment = underWeather(momentAt(hour), weather);
  return {
    ...moment,
    lamps: lampGlowAt(hour),
    stars: starsAt(hour, weather),
    towardsSun: sunAt(hour),
  };
};
