import { CloudRain, MoonStar, Sun, ThermometerSun, Wind } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { Activity } from "../../world/activities.ts";
import { formatClock } from "../../world/clock.ts";
import type { DayPhase } from "../../world/clock.ts";
import { describeDoing, describeWeather } from "../../world/describe.ts";
import type { Weather } from "../../world/weather.ts";
import { ICON, SURFACE } from "./surface.ts";
import { Tip } from "./tip.tsx";

const SKIES: Readonly<Record<Weather, LucideIcon>> = {
  breezy: Wind,
  clear: Sun,
  hot: ThermometerSun,
  rain: CloudRain,
};

interface TimeProps {
  /** The moment on the island, in world time. */
  now: number;
  weather: Weather;
  phase: DayPhase;
}

/**
 * The time on Pikku's clock, with the weather as the picture beside it. A
 * clear sky shows the moon once it is night.
 */
export const Time = ({ now, weather, phase }: TimeProps) => {
  const Icon =
    weather === "clear" && phase === "night" ? MoonStar : SKIES[weather];

  return (
    <div className="group relative">
      <p
        className={`flex items-center gap-1.5 rounded-full py-2.5 pr-3.5 pl-2.5 text-base/6 font-medium whitespace-nowrap text-stone-800 tabular-nums sm:py-2 sm:text-sm/6 ${SURFACE}`}
      >
        <Icon aria-hidden="true" className={ICON} />
        <span className="sr-only">The time on the island is </span>
        {formatClock(now)}
        <span className="sr-only">
          . The weather is {describeWeather(weather).toLowerCase()}.
        </span>
      </p>
      <Tip side="below">{describeWeather(weather)}</Tip>
    </div>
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
