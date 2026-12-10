import type { DiaryEntry } from "../../world/pages.ts";

/**
 * A line of Kotako's that a postcard can be made of: something it wrote in
 * ink, or something it thought. Both are the mind's own words, and a card
 * prints them as they were written and adds none of its own.
 */
export interface CardLine {
  /** Kotako's words. */
  text: string;
  /** Whether Kotako wrote them out in ink, and did not only think them. */
  written: boolean;
  /** The day of Kotako's life they are from. */
  day: number;
}

/**
 * How the diary says Kotako wrote something, which is how the world writes
 * it down (`src/world/actions.ts`), with the words themselves inside.
 */
const WROTE = /^Kotako wrote in ink: “(?<words>.+)”$/su;

/**
 * The line of Kotako's in an entry of the diary, on a day, or null for an
 * entry that is not one: only what Kotako thought and what Kotako wrote
 * are its own words.
 */
export const lineOf = (entry: DiaryEntry, day: number): CardLine | null => {
  if (entry.kind === "thought") {
    return { day, text: entry.text, written: false };
  }

  const words =
    entry.kind === "said" ? WROTE.exec(entry.text)?.groups?.words : undefined;

  return words === undefined ? null : { day, text: words, written: true };
};

/** How a card says whose the words are, under them. */
export const creditOf = ({ written, day }: CardLine): string =>
  written ? `written in ink on day ${day}` : `thought on day ${day}`;

/** What a card is called as a file. */
export const fileNameOf = ({ day }: CardLine): string =>
  `kotako-day-${day}.png`;

/** What a card shows, for whoever cannot see it. */
export const describeCard = (line: CardLine): string =>
  line.written
    ? `A postcard of what Kotako wrote in ink on day ${line.day}: “${line.text}”`
    : `A postcard of what Kotako thought on day ${line.day}: ${line.text}`;

/** The most of a line that goes into a post's own words. */
const QUOTED = 180;

/**
 * The words to post beside a card: the line, cut short if it is long, and
 * whose it is. The card itself carries the line whole.
 */
export const postOf = (line: CardLine): string => {
  const words =
    line.text.length > QUOTED
      ? `${line.text.slice(0, QUOTED - 1).trimEnd()}…`
      : line.text;

  return `“${words}”\n— Kotako, day ${line.day} on the reef`;
};

/** Where a post is begun on X, with words and a link already in it. */
export const xPostFor = (line: CardLine, site: string): string =>
  `https://x.com/intent/post?${new URLSearchParams({
    text: postOf(line),
    url: site,
  }).toString()}`;
