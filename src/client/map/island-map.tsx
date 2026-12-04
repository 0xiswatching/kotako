import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";

import { hourOfDay } from "../../world/clock.ts";
import { advanceCreature } from "../../world/creature.ts";
import type { PlaceId } from "../../world/map.ts";
import { MAP_HEIGHT, MAP_WIDTH, PLACES, PLACE_IDS } from "../../world/map.ts";
import type { ViewerState } from "../../world/viewer.ts";
import { weatherAt } from "../../world/weather.ts";
import { GiftMarks } from "./gift-marks.tsx";
import { createPainter } from "./painter.ts";
import { stage } from "./staging.ts";

interface IslandMapProps {
  state: ViewerState;
  getNow: () => number;
  /** The place Pikku is at or heading for, which is picked out on the map. */
  activePlace: PlaceId;
}

const PERCENT = 100;

/** A place's name as a map label: "the Leafy Patch" becomes "Leafy Patch". */
const labelFor = (name: string): string => name.replace(/^the /u, "");

/**
 * Places whose label sits beside them instead of below, because Pikku steps
 * down from there to drink, to paddle or to meet the ferry.
 */
const LABELLED_BESIDE: ReadonlySet<PlaceId> = new Set([
  "cove",
  "jetty",
  "soak",
]);

const LABELS = PLACE_IDS.map((id) => ({
  beside: LABELLED_BESIDE.has(id),
  id,
  name: labelFor(PLACES[id].name),
  style: {
    "--x": `${(PLACES[id].x / MAP_WIDTH) * PERCENT}%`,
    "--y": `${(PLACES[id].y / MAP_HEIGHT) * PERCENT}%`,
  } as CSSProperties,
}));

export const IslandMap = ({ state, getNow, activePlace }: IslandMapProps) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(state);

  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) {
      return;
    }
    const painter = createPainter(element);
    const stillness = window.matchMedia("(prefers-reduced-motion: reduce)");
    const resizes = new ResizeObserver(() => {
      painter.resize();
    });
    resizes.observe(element);
    painter.resize();

    let frame = 0;
    const draw = (time: number): void => {
      frame = requestAnimationFrame(draw);
      const now = getNow();
      const { creature, seed } = latest.current;
      const current = advanceCreature(creature, now, seed).creature;
      painter.paint(
        {
          activity: current.activity,
          hour: hourOfDay(now),
          now,
          pikku: stage(current, now),
          weather: weatherAt(now, seed),
        },
        // Holding the animation clock still stops the walking, the rain and
        // the rest, while Pikku still moves from place to place.
        stillness.matches ? 0 : time
      );
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      resizes.disconnect();
    };
  }, [getNow]);

  return (
    <div className="relative overflow-hidden rounded-[min(2vw,16px)] bg-sky-200 outline -outline-offset-1 outline-stone-950/10 lg:sticky lg:top-8">
      <canvas className="block aspect-25/17 w-full" ref={canvas}>
        A map of the island, showing where Pikku is.
      </canvas>
      <ul className="pointer-events-none absolute inset-0">
        {LABELS.map((label) => (
          <li
            className="absolute top-(--y) left-(--x) rounded-full bg-white/90 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-stone-700 shadow-sm ring-1 ring-stone-950/5 not-data-beside:-translate-x-1/2 not-data-beside:translate-y-2.5 data-active:bg-stone-900 data-active:text-white data-active:shadow-none data-beside:translate-x-[calc(-100%_-_--spacing(5))] data-beside:-translate-y-1/2"
            data-active={label.id === activePlace ? "" : undefined}
            data-beside={label.beside ? "" : undefined}
            key={label.id}
            style={label.style}
          >
            {label.name}
          </li>
        ))}
      </ul>
      <GiftMarks gifts={state.gifts ?? []} />
    </div>
  );
};
