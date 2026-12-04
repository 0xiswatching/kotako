import { dayPhase, formatClock } from "../../world/clock.ts";
import { advanceCreature, dayNumber } from "../../world/creature.ts";
import { describeSky, placeOf } from "../../world/describe.ts";
import { energyOf, moodOf } from "../../world/feelings.ts";
import type { ViewerState } from "../../world/viewer.ts";
import { weatherAt } from "../../world/weather.ts";
import { useNow } from "../live/use-now.ts";
import { usePikku } from "../live/use-pikku.ts";
import { IslandMap } from "../map/island-map.tsx";
import { Feelings } from "../panels/feelings.tsx";
import { Lately } from "../panels/lately.tsx";
import { Needs } from "../panels/needs.tsx";
import { RightNow } from "../panels/right-now.tsx";
import { Note } from "../shell.tsx";

/** How often the panels catch up with the world, in real milliseconds. */
const PANEL_REFRESH_MS = 250;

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
          {formatClock(now)} on the island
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

/** The island, with Pikku on it, as it is right now. */
export const Island = () => {
  const { connected, getNow, state } = usePikku();

  return (
    <>
      <h1 className="sr-only">Pikku&rsquo;s World</h1>
      {state === null ? (
        <Note>Looking for Pikku&hellip;</Note>
      ) : (
        <World connected={connected} getNow={getNow} state={state} />
      )}
    </>
  );
};
