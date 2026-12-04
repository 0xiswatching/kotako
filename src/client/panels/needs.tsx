import type { CSSProperties } from "react";

import type { Needs as NeedLevels } from "../../world/needs.ts";
import { NEED_IDS, NEED_LABELS } from "../../world/needs.ts";

interface NeedsProps {
  needs: NeedLevels;
}

const PERCENT = 100;
/** Below this a need is pressing, and is picked out. */
const LOW = 0.3;

export const Needs = ({ needs }: NeedsProps) => (
  <section
    aria-labelledby="needs"
    className="flex flex-col gap-4 border-t border-stone-950/10 py-8 @2xl:pb-0"
  >
    <h2
      className="text-base font-medium text-balance text-stone-950 sm:text-sm"
      id="needs"
    >
      Needs
    </h2>
    <ul className="flex flex-col gap-4">
      {NEED_IDS.map((id) => {
        const percent = Math.round(needs[id] * PERCENT);
        const low = needs[id] < LOW;

        return (
          <li className="flex flex-col gap-1.5" key={id}>
            <div className="flex items-baseline justify-between gap-4 text-base/7 sm:text-sm/6">
              <span className="truncate text-stone-700" id={`need-${id}`}>
                {NEED_LABELS[id]}
              </span>
              <span className="shrink-0 text-stone-500 tabular-nums">
                {low ? "Low, " : ""}
                {percent}%
              </span>
            </div>
            <meter
              aria-labelledby={`need-${id}`}
              className="sr-only"
              max={PERCENT}
              min={0}
              value={percent}
            />
            <div
              aria-hidden="true"
              className="h-1.5 overflow-hidden rounded-full bg-stone-950/10"
            >
              <div
                className="bg-pikku-body h-full w-(--level) rounded-full data-low:bg-rose-500"
                data-low={low ? "" : undefined}
                style={{ "--level": `${percent}%` } as CSSProperties}
              />
            </div>
          </li>
        );
      })}
    </ul>
  </section>
);
