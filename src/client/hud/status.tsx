import {
  Clock,
  CloudRain,
  MoonStar,
  Sun,
  ThermometerSun,
  Wind,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { Activity } from "../../world/activities.ts";
import { formatClock } from "../../world/clock.ts";
import type { DayPhase } from "../../world/clock.ts";
import { describeDoing, describeWeather } from "../../world/describe.ts";
import type { Weather } from "../../world/weather.ts";
import { ICON, SURFACE } from "./surface.ts";

/** A small box with an icon and a word or two. */
const WIDGET = `flex items-center gap-1.5 rounded-full py-2.5 pr-3.5 pl-2.5 text-base/6 font-medium whitespace-nowrap text-stone-800 sm:py-2 sm:text-sm/6 ${SURFACE}`;

interface TimeProps {
  /** The moment on the island, in world time. */
  now: number;
}

/** The time on Pikku's clock. */
export const Time = ({ now }: TimeProps) => (
  <p className={`${WIDGET} tabular-nums`}>
    <Clock aria-hidden="true" className={ICON} />
    <span className="sr-only">The time on the island is </span>
    {formatClock(now)}
  </p>
);

const SKIES: Readonly<Record<Weather, LucideIcon>> = {
  breezy: Wind,
  clear: Sun,
  hot: ThermometerSun,
  rain: CloudRain,
};

interface SkyProps {
  weather: Weather;
  phase: DayPhase;
}

/** The weather. A clear sky shows the moon once it is night. */
export const Sky = ({ weather, phase }: SkyProps) => {
  const Icon =
    weather === "clear" && phase === "night" ? MoonStar : SKIES[weather];

  return (
    <p className={WIDGET}>
      <Icon aria-hidden="true" className={ICON} />
      <span className="sr-only">The weather is </span>
      {describeWeather(weather)}
    </p>
  );
};

interface DoingProps {
  activity: Activity;
}

/** What Pikku is doing right now, such as "Walking to the Shed". */
export const Doing = ({ activity }: DoingProps) => (
  <p
    className={`rounded-3xl px-4 py-2.5 text-center text-base/6 font-medium text-balance text-stone-900 sm:py-2 ${SURFACE}`}
  >
    {describeDoing(activity)}
  </p>
);
