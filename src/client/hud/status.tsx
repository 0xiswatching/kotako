import { Haze, Moon, Sun, ThermometerSun, Wind } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { Activity } from "../../world/activities.ts";
import { formatClock } from "../../world/clock.ts";
import type { DayPhase } from "../../world/clock.ts";
import {
  describeDoing,
  describeWaking,
  describeWeather,
} from "../../world/describe.ts";
import type { Weather } from "../../world/weather.ts";
import { hrefFor } from "../routes.ts";
import { PANE } from "./surface.ts";
import { isForBrowser } from "./use-panel.ts";

/**
 * The sea, as a small picture: the light coming down through clear water,
 * the haze of a murky one, the pull of a surge, and warmth.
 */
const SEAS: Readonly<Record<Weather, LucideIcon>> = {
  calm: Sun,
  murky: Haze,
  surge: Wind,
  warm: ThermometerSun,
};

interface TimeProps {
  /** The moment on the reef, in world time. */
  now: number;
  weather: Weather;
  phase: DayPhase;
}

/**
 * The clock in the top corner, on a small pane of its own: the time on the
 * reef, and the state of the sea in a word with its picture. On a calm night the
 * picture is the moon, whose light is what comes down through the water
 * then.
 */
export const Time = ({ now, weather, phase }: TimeProps) => {
  const Icon = weather === "calm" && phase === "night" ? Moon : SEAS[weather];

  return (
    <p
      className={`${PANE} flex h-10 items-center gap-2.5 px-4 whitespace-nowrap [--pane-round:999px]`}
    >
      <span className="font-display text-lg/6 font-bold tabular-nums">
        <span className="sr-only">The time on the reef is </span>
        {formatClock(now)}
        <span className="sr-only">
          . The sea is {describeWeather(weather).toLowerCase()}.
        </span>
      </span>
      <span
        aria-hidden="true"
        className="flex items-center gap-1.5 text-sm/5 opacity-85 max-sm:hidden"
      >
        <Icon className="stroke-foam size-4 shrink-0 stroke-2" />
        {describeWeather(weather)}
      </span>
    </p>
  );
};

interface DoingProps {
  activity: Activity;
}

/**
 * What Kotako is doing right now, such as "Swimming to the Wreck". It is
 * written under Kotako's name on the card, small and plain.
 */
export const Doing = ({ activity }: DoingProps) => (
  <p className="text-sm/5 font-medium text-pretty opacity-90 max-sm:text-[0.8125rem]/4.5">
    {describeDoing(activity)}
  </p>
);

interface AsleepProps {
  activity: Activity;
  /** The moment on the reef, in world time. */
  now: number;
  /** How fast the reef's clock runs: 1 unless it has been sped up. */
  clockScale: number;
  /** Opens the diary over the reef. Null while the diary is open. */
  onDiary: (() => void) | null;
}

/**
 * A line across the card while Kotako is asleep, when there is
 * nothing to watch: how long until Kotako wakes, and the way to what Kotako
 * did with the day. It is nothing at all while Kotako is up.
 */
export const Asleep = ({ activity, now, clockScale, onDiary }: AsleepProps) => {
  const waking = describeWaking(activity, now, clockScale);

  if (activity.kind !== "sleeping" || (waking === null && onDiary === null)) {
    return null;
  }

  return (
    <p className="border-foam/20 border-t pt-2 text-sm/5 font-medium text-balance">
      {/* On a narrow screen each has a line of its own. */}
      {waking === null ? null : (
        <span className="max-sm:block">{waking}. </span>
      )}
      {onDiary === null ? null : (
        <a
          className="decoration-foam/60 hover:decoration-foam focus-visible:outline-foam rounded-sm font-bold underline decoration-[1.5px] underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2"
          href={hrefFor("diary")}
          onClick={(event) => {
            if (isForBrowser(event)) {
              return;
            }

            event.preventDefault();
            onDiary();
          }}
        >
          Read today&rsquo;s diary
        </a>
      )}
    </p>
  );
};
