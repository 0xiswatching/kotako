import type { CSSProperties } from "react";

import type { MemoriesPage, MemoryView } from "../../world/pages.ts";
import { usePage } from "../live/use-page.ts";
import { Note, PageHeading } from "../shell.tsx";

const PERCENT = 100;
/** Below this a memory is close to being lost, and is picked out. */
const FAINT = 0.15;
const REFRESH_MS = 60_000;

const TIERS = [
  {
    blurb: "Kept for a long time. They fade over hundreds of days.",
    id: "long",
    label: "Lasting",
  },
  {
    blurb:
      "From the last few days. They fade fast unless they come to mind again.",
    id: "short",
    label: "Recent",
  },
] as const;

const timesText = (recalls: number): string => {
  if (recalls === 0) {
    return "has not come to mind since";
  }
  return recalls === 1
    ? "came to mind on 1 day since"
    : `came to mind on ${recalls} days since`;
};

interface SlotsProps {
  memories: readonly MemoryView[];
  room: number;
}

/** One square for each memory there is room for, darker the firmer it is. */
const Slots = ({ memories, room }: SlotsProps) => (
  <div aria-hidden="true" className="flex flex-wrap gap-1">
    {Array.from({ length: room }, (_, slot) => {
      const memory = memories[slot];
      return memory ? (
        <div
          className="bg-pikku-body size-3 rounded-xs opacity-(--held)"
          key={memory.id}
          style={
            {
              "--held": `${Math.round(Math.max(memory.strength, FAINT) * PERCENT)}%`,
            } as CSSProperties
          }
        />
      ) : (
        <div
          className="size-3 rounded-xs border border-stone-950/15"
          key={`empty-${slot}`}
        />
      );
    })}
  </div>
);

interface MemoryProps {
  memory: MemoryView;
}

const Memory = ({ memory }: MemoryProps) => {
  const percent = Math.round(memory.strength * PERCENT);
  const faint = memory.strength < FAINT;

  return (
    <li className="flex flex-col gap-1.5">
      <p
        className="text-base/7 text-pretty text-stone-950 sm:text-sm/6"
        id={`memory-${memory.id}`}
      >
        {memory.text}
      </p>
      <meter
        aria-labelledby={`memory-${memory.id}`}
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
          className="bg-pikku-body h-full w-(--level) rounded-full data-faint:bg-rose-500"
          data-faint={faint ? "" : undefined}
          style={{ "--level": `${percent}%` } as CSSProperties}
        />
      </div>
      <p className="text-base/7 text-stone-500 tabular-nums sm:text-sm/6">
        {faint ? "Nearly gone. " : ""}
        From day {memory.madeOn}, {timesText(memory.recalls)}
      </p>
    </li>
  );
};

interface HeldProps {
  page: MemoriesPage;
}

const Held = ({ page }: HeldProps) => {
  // Firmest first, so the last is the one closest to being lost.
  const faintest = page.memories.at(-1);

  return (
    <div className="flex flex-col gap-8 border-t border-stone-950/10 pt-6">
      {faintest ? (
        <p className="max-w-[65ch] text-base/7 text-pretty text-stone-600 sm:text-sm/6">
          <span className="font-medium text-stone-950">
            Closest to being lost:
          </span>{" "}
          &ldquo;{faintest.text}&rdquo;
        </p>
      ) : (
        <p className="max-w-[65ch] text-base/7 text-pretty text-stone-500 sm:text-sm/6">
          Pikku has not kept anything yet. Memories are made while Pikku sleeps.
        </p>
      )}
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
        {TIERS.map((tier) => {
          const memories = page.memories.filter(
            (memory) => memory.tier === tier.id
          );
          return (
            <section
              aria-labelledby={`tier-${tier.id}`}
              className="flex flex-col gap-4"
              key={tier.id}
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-4 text-base/7 sm:text-sm/6">
                  <h2
                    className="font-medium text-balance text-stone-950"
                    id={`tier-${tier.id}`}
                  >
                    {tier.label}
                  </h2>
                  <span className="shrink-0 text-stone-500 tabular-nums">
                    {memories.length} of {page.slots[tier.id]}
                  </span>
                </div>
                <p className="text-base/7 text-pretty text-stone-500 sm:text-sm/6">
                  {tier.blurb}
                </p>
              </div>
              <Slots memories={memories} room={page.slots[tier.id]} />
              {memories.length === 0 ? null : (
                <ul className="flex flex-col gap-5 pt-2">
                  {memories.map((memory) => (
                    <Memory key={memory.id} memory={memory} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};

/** What Pikku remembers, and how firmly. */
export const Memories = () => {
  const loaded = usePage<MemoriesPage>("/api/memories", REFRESH_MS);

  return (
    <>
      <PageHeading title="Memories">
        Pikku has room for only so many memories. Each one fades unless it comes
        to mind again, and the faintest are the first to go.
      </PageHeading>
      {loaded.status === "loading" ? <Note>Remembering&hellip;</Note> : null}
      {loaded.status === "failed" || loaded.status === "missing" ? (
        <Note>
          Pikku&rsquo;s memories could not be reached. Try again in a moment.
        </Note>
      ) : null}
      {loaded.status === "ready" ? <Held page={loaded.data} /> : null}
    </>
  );
};
