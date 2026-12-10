import {
  AtSign,
  Fish,
  Hammer,
  MessageCircle,
  Search,
  Send,
  Share,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";

import { formatClock } from "../../world/clock.ts";
import { describeMood } from "../../world/describe.ts";
import { nameOf } from "../../world/landmarks.ts";
import type { DiaryEntry, DiaryPage, Errand } from "../../world/pages.ts";
import { PARTS, PART_LABELS, partOf } from "../diary/parts.ts";
import type { Part } from "../diary/parts.ts";
import { describeDay } from "../diary/words.ts";
import { usePage } from "../live/use-page.ts";
import { lineOf } from "../postcard/line.ts";
import type { CardLine } from "../postcard/line.ts";
import { Postcard } from "../postcard/postcard.tsx";
import { Note } from "../shell.tsx";
import { Source } from "../source.tsx";
import { Intro, SMALL } from "./page.tsx";
import dropoff from "./stamps/dropoff.webp?url";

/** How often today's page asks for what is new, in real milliseconds. */
const REFRESH_MS = 15_000;

/**
 * What came of an idea is marked, so that it is found among the rest, and
 * so is what was written to Kotako on X and what Kotako wrote there.
 */
const MARKS: ReadonlyMap<DiaryEntry["kind"], LucideIcon> = new Map([
  ["fish", Fish],
  ["made", Hammer],
  ["mention", AtSign],
  ["posted", Send],
  ["read", Search],
  ["said", MessageCircle],
]);

interface MarkProps {
  icon: LucideIcon;
}

/** A small mark at the start of a line, in the margin's green. */
const Mark = ({ icon: Icon }: MarkProps) => (
  <Icon
    aria-hidden="true"
    className="text-terracotta mr-1.5 inline size-3.5 -translate-y-px stroke-[2.5]"
  />
);

/** What a thought led to, said as anyone watching would say it. */
const ERRANDS: Readonly<Record<Errand["kind"], string>> = {
  browse: "Sat down to look up",
  make: "Set to work on",
};

const ERRAND_MARKS: Readonly<Record<Errand["kind"], LucideIcon>> = {
  browse: Search,
  make: Hammer,
};

interface LedToProps {
  errand: Errand;
}

/** What a thought had Kotako look up or make, under the thought itself. */
const LedTo = ({ errand }: LedToProps) => (
  <p className="text-ink/85 text-pretty">
    <Mark icon={ERRAND_MARKS[errand.kind]} />
    {ERRANDS[errand.kind]} &ldquo;{errand.words}&rdquo;
  </p>
);

interface HappenedProps {
  entry: DiaryEntry;
}

/** Something that happened, with a mark on it if it came of an idea. */
const Happened = ({ entry }: HappenedProps) => {
  const mark = MARKS.get(entry.kind);

  return (
    <p className="text-ink/85 min-w-0 text-pretty">
      {mark === undefined ? null : <Mark icon={mark} />}
      {entry.text}
      {entry.link === null ? null : (
        <>
          {" "}
          <Source link={entry.link} />
        </>
      )}
    </p>
  );
};

interface CardKeyProps {
  line: CardLine;
  onCard: (line: CardLine) => void;
}

/**
 * The way to a postcard of a line of Kotako's, at the end of the line: a
 * small key with no words on it, so that the diary is still what is read.
 */
const CardKey = ({ line, onCard }: CardKeyProps) => (
  <button
    aria-label={
      line.written
        ? "Make a postcard of what Kotako wrote"
        : "Make a postcard of this thought"
    }
    className="text-ink/55 hover:bg-ink/8 hover:text-ink focus-visible:outline-ink grid size-7 shrink-0 place-items-center rounded-full focus-visible:outline-2"
    onClick={() => {
      onCard(line);
    }}
    type="button"
  >
    <Share aria-hidden="true" className="size-3.5 stroke-[2.25]" />
  </button>
);

interface EntryProps {
  entry: DiaryEntry;
  /** The day of Kotako's life the entry is from. */
  day: number;
  /** Opens a postcard of a line of Kotako's. */
  onCard: (line: CardLine) => void;
}

/**
 * A line of the diary: the time down a margin in green, then what it was,
 * and after a line of Kotako's own the way to a postcard of it.
 */
const Entry = ({ entry, day, onCard }: EntryProps) => {
  const line = lineOf(entry, day);

  return (
    <li
      className={`border-rule grid gap-2.25 border-b py-2 ${line === null ? "grid-cols-[4.75rem_1fr] sm:grid-cols-[4.0625rem_1fr]" : "grid-cols-[4.75rem_1fr_auto] sm:grid-cols-[4.0625rem_1fr_auto]"} ${SMALL}`}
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
          {entry.errand === null ? null : <LedTo errand={entry.errand} />}
        </div>
      ) : (
        <Happened entry={entry} />
      )}
      {line === null ? null : <CardKey line={line} onCard={onCard} />}
    </li>
  );
};

interface PartsProps {
  /** The part that is showing. */
  part: Part;
  onPart: (part: Part) => void;
}

/**
 * The two parts of a day, as one switch with two sides to it: what was on
 * Kotako's mind, and everything that happened.
 */
const Parts = ({ part, onPart }: PartsProps) => (
  <div className="border-ink mt-2 flex w-fit rounded-[0.5rem_0.9rem_0.6rem_1rem] border-2 p-0.5">
    {PARTS.map((each) => (
      <button
        aria-pressed={each === part}
        className="text-ink/70 hover:text-ink aria-pressed:bg-ink aria-pressed:text-foam rounded-[0.35rem_0.7rem_0.4rem_0.8rem] px-3.5 py-0.5 text-base/7 font-bold sm:text-sm/6"
        key={each}
        onClick={() => {
          onPart(each);
        }}
        type="button"
      >
        {PART_LABELS[each]}
      </button>
    ))}
  </div>
);

/** What to say of a part of a day that has nothing in it. */
const NOTHING: Readonly<Record<Part, string>> = {
  events: "Nothing was written down on this day.",
  thoughts: "No thoughts were written down on this day.",
};

interface DayProps {
  entries: readonly DiaryEntry[];
  part: Part;
  /** The day of Kotako's life these are from. */
  day: number;
  onCard: (line: CardLine) => void;
}

/** One part of a day, newest first. */
const Day = ({ entries, part, day, onCard }: DayProps) => {
  const lines = partOf(entries, part).toReversed();

  if (lines.length === 0) {
    return <p className={`${SMALL} text-ink/70 pt-2`}>{NOTHING[part]}</p>;
  }

  return (
    <ol className="flex flex-col">
      {lines.map((entry) => (
        <Entry
          day={day}
          entry={entry}
          key={`${entry.at}:${entry.kind}:${entry.text}`}
          onCard={onCard}
        />
      ))}
    </ol>
  );
};

interface DaysProps {
  page: DiaryPage;
  /** Asks for another day, or for today with null. */
  onDay: (day: number | null) => void;
}

const TURN =
  "text-ink/70 hover:text-ink flex items-center gap-0.5 underline decoration-terracotta decoration-2 underline-offset-3";

/**
 * The day that is open, named in the middle of a line as the head of a page
 * is, with the way to the day before at one end of the line and the way to
 * the day after at the other.
 */
const Days = ({ page, onDay }: DaysProps) => (
  <nav
    aria-label="Days"
    className="border-rule grid grid-cols-[1fr_auto_1fr] items-baseline gap-3 border-b pb-2 text-base/7 font-semibold sm:text-sm/5"
  >
    <span className="font-display text-ink col-start-2 row-start-1 text-xl/7 font-bold tabular-nums">
      {describeDay(page.today - page.day)}
    </span>
    {page.day > 1 ? (
      <button
        className={`${TURN} col-start-1 row-start-1 justify-self-start`}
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
        className={`${TURN} col-start-3 row-start-1 justify-self-end`}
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

interface TodayProps {
  /** Asks for another day, or for today with null. */
  onDay: (day: number | null) => void;
}

/** The way back to today, from a day that could not be shown. */
const Today = ({ onDay }: TodayProps) => (
  <button
    className="hover:text-ink underline"
    onClick={() => {
      onDay(null);
    }}
    type="button"
  >
    Go to today.
  </button>
);

/**
 * What Kotako thought and what happened, a day at a time, and kept apart:
 * the thoughts show first, and the events are a tab away. A line of
 * Kotako's own can be made into a postcard.
 */
export const Diary = () => {
  const [asked, setAsked] = useState<number | null>(null);
  const [part, setPart] = useState<Part>("thoughts");
  const [card, setCard] = useState<CardLine | null>(null);

  const loaded = usePage<DiaryPage>(
    asked === null ? "/api/diary" : `/api/diary?day=${asked}`,
    asked === null ? REFRESH_MS : null
  );

  return (
    <>
      <Intro stamp={dropoff}>
        What Kotako thought, in Kotako&rsquo;s own words, with what it looked up
        and made. What happened around it is kept apart. The newest is at the
        top.
      </Intro>
      {loaded.status === "loading" ? (
        <Note>Opening the diary&hellip;</Note>
      ) : null}
      {loaded.status === "failed" && asked === null ? (
        <Note>The diary could not be reached. Try again in a moment.</Note>
      ) : null}
      {loaded.status === "failed" && asked !== null ? (
        <Note>
          That day could not be reached. <Today onDay={setAsked} />
        </Note>
      ) : null}
      {loaded.status === "missing" ? (
        <Note>
          There is no such day yet. <Today onDay={setAsked} />
        </Note>
      ) : null}
      {loaded.status === "ready" ? (
        <div className="flex flex-col gap-2">
          <Days onDay={setAsked} page={loaded.data} />
          <Parts onPart={setPart} part={part} />
          <Day
            day={loaded.data.day}
            entries={loaded.data.entries}
            onCard={setCard}
            part={part}
          />
        </div>
      ) : null}
      {card === null ? null : (
        <Postcard
          line={card}
          onClose={() => {
            setCard(null);
          }}
        />
      )}
    </>
  );
};
