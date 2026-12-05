import type { CSSProperties } from "react";

import type { MemoriesPage, MemoryView } from "../../world/pages.ts";
import { usePage } from "../live/use-page.ts";
import { Intro, Note } from "../shell.tsx";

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
    return "Has not come to mind since";
  }
  return recalls === 1
    ? "Came to mind on 1 day since"
    : `Came to mind on ${recalls} days since`;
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
          className="bg-jade size-3 rounded-xs opacity-(--held)"
          key={memory.id}
          style={
            {
              "--held": `${Math.round(Math.max(memory.strength, FAINT) * PERCENT)}%`,
            } as CSSProperties
          }
        />
      ) : (
        <div
          className="border-ink/25 size-3 rounded-xs border"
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
        className="text-ink text-base/7 text-pretty sm:text-sm/6"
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
        className="bg-ink/12 h-1.5 overflow-hidden rounded-full"
      >
        <div
          className="bg-jade data-faint:bg-brick h-full w-(--level) rounded-full"
          data-faint={faint ? "" : undefined}
          style={{ "--level": `${percent}%` } as CSSProperties}
        />
      </div>
      <p className="text-ink/70 text-base/7 tabular-nums sm:text-sm/6">
        {faint ? "Nearly gone. " : ""}
        {timesText(memory.recalls)}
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
    <div className="border-ink/15 flex flex-col gap-8 border-t pt-6">
      {faintest ? (
        <p className="text-ink/80 max-w-[65ch] text-base/7 text-pretty sm:text-sm/6">
          <span className="text-ink font-medium">Closest to being lost:</span>{" "}
          &ldquo;{faintest.text}&rdquo;
        </p>
      ) : (
        <p className="text-ink/70 max-w-[65ch] text-base/7 text-pretty sm:text-sm/6">
          Pikku has not kept anything yet. Memories are made while Pikku sleeps.
        </p>
      )}
      <div className="flex flex-col gap-10">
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
                    className="text-ink font-medium text-balance"
                    id={`tier-${tier.id}`}
                  >
                    {tier.label}
                  </h2>
                  <span className="text-ink/70 shrink-0 tabular-nums">
                    {memories.length} of {page.slots[tier.id]}
                  </span>
                </div>
                <p className="text-ink/70 text-base/7 text-pretty sm:text-sm/6">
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
      <Intro>
        Pikku has room for only so many memories. Each one fades unless it comes
        to mind again, and the faintest are the first to go.
      </Intro>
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
