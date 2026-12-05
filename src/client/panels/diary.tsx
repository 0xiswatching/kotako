import { useState } from "react";

import { formatClock } from "../../world/clock.ts";
import { describeMood } from "../../world/describe.ts";
import { PLACES } from "../../world/map.ts";
import type { Place } from "../../world/map.ts";
import type { DiaryEntry, DiaryPage } from "../../world/pages.ts";
import { describeDay } from "../diary/words.ts";
import { usePage } from "../live/use-page.ts";
import { Note } from "../shell.tsx";
import { Source } from "../source.tsx";
import { Intro, SMALL } from "./page.tsx";
import lookout from "./stamps/lookout.webp?url";

/** How often today's page asks for what is new, in real milliseconds. */
const REFRESH_MS = 15_000;

const nameOf = (place: string): string =>
  (PLACES as Readonly<Record<string, Place | undefined>>)[place]?.name ?? place;

interface EntryProps {
  entry: DiaryEntry;
}

/** A line of the diary: the time down a margin in green, then what it was. */
const Entry = ({ entry }: EntryProps) => (
  <li
    className={`border-rule grid grid-cols-[4.75rem_1fr] gap-2.25 border-b py-2 sm:grid-cols-[4.0625rem_1fr] ${SMALL}`}
  >
    <time
      className="text-forest text-sm/7 font-semibold tabular-nums sm:text-[0.8125rem]/5"
      dateTime={new Date(entry.at).toISOString()}
    >
      {formatClock(entry.at)}
    </time>
    {entry.kind === "thought" ? (
      <div className="flex min-w-0 flex-col">
        <blockquote className="text-ink font-medium text-pretty">
          &ldquo;{entry.text}&rdquo;
        </blockquote>
        {entry.mood === null || entry.place === null ? null : (
          <p className="text-ink/70 text-pretty">
            {describeMood(entry.mood)}, at {nameOf(entry.place)}
          </p>
        )}
      </div>
    ) : (
      <p className="text-ink/85 min-w-0 text-pretty">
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

const TURN = "text-ink/70 hover:text-ink";

/**
 * The day that is open, on a tab stuck on a little askew, and the way to
 * the day before and the day after.
 */
const Days = ({ page, onDay }: DaysProps) => (
  <nav
    aria-label="Days"
    className="flex items-center gap-5 text-base/7 font-semibold sm:text-sm/5"
  >
    <span className="bg-forest text-page -rotate-2 rounded-[5px_8px_5px_7px] px-3.25 py-1 tabular-nums">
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
      <Intro stamp={lookout}>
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
            className="hover:text-ink underline"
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
        <div className="flex flex-col gap-2">
          <Days onDay={setAsked} page={loaded.data} />
          {loaded.data.entries.length === 0 ? (
            <p className={`${SMALL} text-ink/70 pt-2`}>
              Nothing was written down on this day.
            </p>
          ) : (
            <ol className="flex flex-col">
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
