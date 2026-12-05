import { useState } from "react";

import { formatClock } from "../../world/clock.ts";
import { describeMood } from "../../world/describe.ts";
import { PLACES } from "../../world/map.ts";
import type { Place } from "../../world/map.ts";
import type { DiaryEntry, DiaryPage } from "../../world/pages.ts";
import { describeDay } from "../diary/words.ts";
import { usePage } from "../live/use-page.ts";
import { Intro, Note } from "../shell.tsx";
import { Source } from "../source.tsx";

/** How often today's page asks for what is new, in real milliseconds. */
const REFRESH_MS = 15_000;

const nameOf = (place: string): string =>
  (PLACES as Readonly<Record<string, Place | undefined>>)[place]?.name ?? place;

interface EntryProps {
  entry: DiaryEntry;
}

const Entry = ({ entry }: EntryProps) => (
  <li className="flex gap-4 text-base/7 sm:text-sm/6">
    <span className="w-18 shrink-0 text-stone-500 tabular-nums">
      {formatClock(entry.at)}
    </span>
    {entry.kind === "thought" ? (
      <div className="flex min-w-0 flex-col">
        <blockquote className="text-pretty text-stone-950">
          &ldquo;{entry.text}&rdquo;
        </blockquote>
        {entry.mood === null || entry.place === null ? null : (
          <p className="text-pretty text-stone-500">
            {describeMood(entry.mood)}, at {nameOf(entry.place)}
          </p>
        )}
      </div>
    ) : (
      <p className="min-w-0 text-pretty text-stone-600">
        {entry.text}
        {entry.link === null ? null : (
          <>
            {" "}
            <Source link={entry.link} />
          </>
        )}
      </p>
    )}
  </li>
);

interface DaysProps {
  page: DiaryPage;
  /** Asks for another day, or for today with null. */
  onDay: (day: number | null) => void;
}

const TURN = "text-stone-500 hover:text-stone-950";

/** The way to the day before and the day after. */
const Days = ({ page, onDay }: DaysProps) => (
  <nav
    aria-label="Days"
    className="flex items-baseline gap-6 text-base/7 sm:text-sm/6"
  >
    <span className="font-medium text-stone-950 tabular-nums">
      {describeDay(page.today - page.day)}
    </span>
    {page.day > 1 ? (
      <button
        className={TURN}
        onClick={() => {
          onDay(page.day - 1);
        }}
        type="button"
      >
        Day before
      </button>
    ) : null}
    {page.day < page.today ? (
      <button
        className={TURN}
        onClick={() => {
          onDay(page.day + 1 === page.today ? null : page.day + 1);
        }}
        type="button"
      >
        Day after
      </button>
    ) : null}
  </nav>
);

/** What Pikku thought and what happened, a day at a time. */
export const Diary = () => {
  const [asked, setAsked] = useState<number | null>(null);
  const loaded = usePage<DiaryPage>(
    asked === null ? "/api/diary" : `/api/diary?day=${asked}`,
    asked === null ? REFRESH_MS : null
  );

  return (
    <>
      <Intro>
        What Pikku thought, in Pikku&rsquo;s own words, and what happened around
        it. The newest is at the top.
      </Intro>
      {loaded.status === "loading" ? (
        <Note>Opening the diary&hellip;</Note>
      ) : null}
      {loaded.status === "failed" ? (
        <Note>The diary could not be reached. Try again in a moment.</Note>
      ) : null}
      {loaded.status === "missing" ? (
        <Note>
          There is no such day yet.{" "}
          <button
            className="underline hover:text-stone-950"
            onClick={() => {
              setAsked(null);
            }}
            type="button"
          >
            Go to today.
          </button>
        </Note>
      ) : null}
      {loaded.status === "ready" ? (
        <div className="flex flex-col gap-6 border-t border-stone-950/10 pt-6">
          <Days onDay={setAsked} page={loaded.data} />
          {loaded.data.entries.length === 0 ? (
            <p className="text-base/7 text-stone-500 sm:text-sm/6">
              Nothing was written down on this day.
            </p>
          ) : (
            <ol className="flex flex-col gap-3">
              {loaded.data.entries.toReversed().map((entry) => (
                <Entry
                  entry={entry}
                  key={`${entry.at}:${entry.kind}:${entry.text}`}
                />
              ))}
            </ol>
          )}
        </div>
      ) : null}
    </>
  );
};
