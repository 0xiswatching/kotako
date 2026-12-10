import { describe, expect, it } from "bun:test";

import {
  creditOf,
  describeCard,
  fileNameOf,
  lineOf,
  postOf,
  xPostFor,
} from "../../../src/client/postcard/line.ts";
import type { CardLine } from "../../../src/client/postcard/line.ts";
import { act } from "../../../src/world/actions.ts";
import type { DiaryEntry } from "../../../src/world/pages.ts";
import { createWorld } from "../../../src/world/world.ts";

const BORN = 1_800_000_000_000;

/** An entry of the diary of some kind, with some words. */
const entry = (kind: DiaryEntry["kind"], text: string): DiaryEntry => ({
  at: BORN,
  errand: null,
  kind,
  link: null,
  mood: kind === "thought" ? 0.4 : null,
  place: kind === "thought" ? "den" : null,
  text,
});

const WROTE: CardLine = { day: 12, text: "who moved my shell", written: true };

const THOUGHT: CardLine = {
  day: 3,
  text: "The wreck is quiet today.",
  written: false,
};

describe("the line of Kotako's in an entry of the diary", () => {
  it("is a thought, as Kotako thought it", () => {
    expect(lineOf(entry("thought", THOUGHT.text), 3)).toStrictEqual(THOUGHT);
  });

  it("is what Kotako wrote, out of the line the world wrote of it", () => {
    const world = createWorld(7, BORN);

    const { events } = act(
      world,
      { text: "who moved my shell", type: "say" },
      BORN
    );

    const told = events.find((event) => event.kind === "said");

    expect(told?.kind).toBe("said");
    expect(lineOf(entry("said", told?.text ?? ""), 12)).toStrictEqual(WROTE);
  });

  it("keeps the lines of something written over more than one", () => {
    expect(
      lineOf(entry("said", "Kotako wrote in ink: “one\ntwo”"), 1)?.text
    ).toBe("one\ntwo");
  });

  it("is nothing for what only happened, or for a saying it cannot read", () => {
    expect(lineOf(entry("arrived", "Kotako got to the Wreck."), 3)).toBeNull();
    expect(lineOf(entry("said", "Kotako wrote nothing."), 3)).toBeNull();
  });
});

describe("what a card says of a line", () => {
  it("says under it whether it was written or thought, and on what day", () => {
    expect(creditOf(WROTE)).toBe("written in ink on day 12");
    expect(creditOf(THOUGHT)).toBe("thought on day 3");
  });

  it("names its file for the day", () => {
    expect(fileNameOf(WROTE)).toBe("kotako-day-12.png");
  });

  it("says what it shows, for whoever cannot see it", () => {
    expect(describeCard(WROTE)).toBe(
      "A postcard of what Kotako wrote in ink on day 12: “who moved my shell”"
    );
    expect(describeCard(THOUGHT)).toBe(
      "A postcard of what Kotako thought on day 3: The wreck is quiet today."
    );
  });
});

describe("the words to post beside a card", () => {
  it("are the line and whose it is", () => {
    expect(postOf(WROTE)).toBe(
      "“who moved my shell”\n— Kotako, day 12 on the reef"
    );
  });

  it("cut a long line short, with a mark where it was cut", () => {
    const long = { ...THOUGHT, text: "word ".repeat(60).trim() };
    const [quoted] = postOf(long).split("\n");

    expect(quoted).toHaveLength(180 + 2);
    expect(quoted?.endsWith("word…”")).toBeTruthy();
  });

  it("begin a post on X with the site's address beside them", () => {
    const address = new URL(xPostFor(WROTE, "https://kotako.example"));

    expect(`${address.origin}${address.pathname}`).toBe(
      "https://x.com/intent/post"
    );
    expect(address.searchParams.get("text")).toBe(postOf(WROTE));
    expect(address.searchParams.get("url")).toBe("https://kotako.example");
  });
});
