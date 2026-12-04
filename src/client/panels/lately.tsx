import { formatClock } from "../../world/clock.ts";
import type { WorldEvent } from "../../world/world.ts";
import { Source } from "../source.tsx";

interface LatelyProps {
  /** The most recent things that happened, newest first. */
  events: readonly WorldEvent[];
}

export const Lately = ({ events }: LatelyProps) => (
  <section
    aria-labelledby="lately"
    className="flex flex-col gap-4 border-t border-stone-950/10 pt-8"
  >
    <h2
      className="text-base font-medium text-balance text-stone-950 sm:text-sm"
      id="lately"
    >
      Lately
    </h2>
    {events.length === 0 ? (
      <p className="text-base/7 text-stone-500 sm:text-sm/6">
        Nothing much has happened yet.
      </p>
    ) : (
      <ol className="flex flex-col gap-2">
        {events.map((event) => (
          <li
            className="flex gap-4 text-base/7 sm:text-sm/6"
            key={`${event.at}:${event.kind}:${event.text}`}
          >
            <span className="w-18 shrink-0 text-stone-500 tabular-nums">
              {formatClock(event.at)}
            </span>
            <span className="min-w-0 text-pretty text-stone-700">
              {event.text}
              {event.link === undefined ? null : (
                <>
                  {" "}
                  <Source link={event.link} />
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
    )}
  </section>
);
