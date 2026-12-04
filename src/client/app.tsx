import { dayPhase, formatClock } from "../world/clock.ts";
import { advanceCreature, dayNumber } from "../world/creature.ts";
import { describeSky, placeOf } from "../world/describe.ts";
import { energyOf, moodOf } from "../world/feelings.ts";
import type { ViewerState } from "../world/viewer.ts";
import { weatherAt } from "../world/weather.ts";
import { useNow } from "./live/use-now.ts";
import { usePikku } from "./live/use-pikku.ts";
import { IslandMap } from "./map/island-map.tsx";
import { Feelings } from "./panels/feelings.tsx";
import { Lately } from "./panels/lately.tsx";
import { Needs } from "./panels/needs.tsx";
import { RightNow } from "./panels/right-now.tsx";

/** How often the panels catch up with the world, in real milliseconds. */
const PANEL_REFRESH_MS = 250;

const Mark = () => (
  <svg aria-hidden="true" className="size-7 shrink-0" viewBox="0 0 32 32">
    <circle className="fill-pikku-ears" cx="8" cy="8" r="5" />
    <circle className="fill-pikku-ears" cx="24" cy="8" r="5" />
    <circle className="fill-pikku-belly" cx="8" cy="8" r="2.4" />
    <circle className="fill-pikku-belly" cx="24" cy="8" r="2.4" />
    <circle className="fill-pikku-body" cx="16" cy="17" r="12" />
    <ellipse className="fill-pikku-cheeks" cx="16" cy="21" rx="7.5" ry="5.5" />
    <circle className="fill-pikku-features" cx="11" cy="15" r="1.6" />
    <circle className="fill-pikku-features" cx="21" cy="15" r="1.6" />
    <ellipse
      className="fill-pikku-features"
      cx="16"
      cy="19"
      rx="2.2"
      ry="1.5"
    />
    <path
      className="stroke-pikku-features fill-none"
      d="M12 22.5Q16 26 20 22.5"
      strokeLinecap="round"
      strokeWidth="1.2"
    />
  </svg>
);

interface WorldProps {
  state: ViewerState;
  connected: boolean;
  getNow: () => number;
}

const World = ({ state, connected, getNow }: WorldProps) => {
  const now = useNow(getNow, PANEL_REFRESH_MS);
  const { creature } = advanceCreature(state.creature, now, state.seed);
  const sky = describeSky(weatherAt(now, state.seed), dayPhase(now));
  // A thought explains one activity, so it goes once that activity is over.
  const stillDoingIt =
    creature.activity.startedAt === state.creature.activity.startedAt;

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="text-base/7 text-stone-600 tabular-nums sm:text-sm/6">
          <span className="font-medium text-stone-950">
            Day {dayNumber(creature, now)}
          </span>
          <span aria-hidden="true"> · </span>
          {formatClock(now)}
          <span aria-hidden="true"> · </span>
          {sky}
        </p>
        {connected ? null : (
          <output className="block text-base/7 text-stone-500 sm:text-sm/6">
            Lost touch with the island. Trying again.
          </output>
        )}
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
        <IslandMap
          activePlace={placeOf(creature.activity).id}
          getNow={getNow}
          state={state}
        />
        <div className="@container">
          <div className="grid gap-x-12 @2xl:grid-cols-2">
            <div className="flex flex-col">
              <RightNow
                activity={creature.activity}
                thought={stillDoingIt ? state.thought : null}
              />
              <Needs needs={creature.needs} />
            </div>
            <div className="flex flex-col">
              <Feelings energy={energyOf(creature)} mood={moodOf(creature)} />
              <Lately events={state.events} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export const App = () => {
  const { connected, getNow, state } = usePikku();

  return (
    <div className="isolate min-h-dvh bg-white text-stone-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
        <header className="flex text-lg">
          <a
            aria-label="Homepage"
            className="flex items-center gap-2.5 font-semibold tracking-tight text-stone-950"
            href="/"
          >
            <Mark />
            Pikku&rsquo;s World
          </a>
          <h1 className="sr-only">Pikku&rsquo;s World</h1>
        </header>
        <main className="flex flex-col gap-4">
          {state === null ? (
            <output className="block py-24 text-center text-base/7 text-stone-500 sm:text-sm/6">
              Looking for Pikku&hellip;
            </output>
          ) : (
            <World connected={connected} getNow={getNow} state={state} />
          )}
        </main>
        <footer className="border-t border-stone-950/10 pt-6">
          <p className="max-w-[65ch] text-base/7 text-pretty text-stone-500 sm:text-sm/6">
            Pikku is a capybara who lives on a small island. A day for Pikku
            lasts one of our hours: fifty minutes awake, then ten asleep.
          </p>
        </footer>
      </div>
    </div>
  );
};
