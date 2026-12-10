import { describe, expect, it } from "bun:test";

import type { Thought } from "../../src/server/diary.ts";
import { diaryOf, errandOf, withoutRepeats } from "../../src/server/diary.ts";
import { labelAction } from "../../src/world/actions.ts";

const thought = (at: number, text: string): Thought => ({
  accepted: 1,
  action: "use_place",
  at,
  day: 1,
  energy: 0.1,
  heartbeat: at,
  mood: 0.4,
  place: "clams",
  text,
});

/** What a thought is said to have led to, given what Kotako did about it. */
const led = (action: string | null, accepted: number | null = 1) =>
  errandOf({ ...thought(10, "I wonder."), accepted, action });

describe("what a thought led to", () => {
  it("is what Kotako sat down to look up, in Kotako's own words", () => {
    const topic = 'why the tide goes "out" at all';

    expect(led(labelAction({ topic, type: "browse" }))).toStrictEqual({
      kind: "browse",
      words: topic,
    });
  });

  it("is what Kotako set to work on at the workbench", () => {
    expect(
      led(labelAction({ type: "make", what: "a boat of shells" }))
    ).toStrictEqual({ kind: "make", words: "a boat of shells" });
  });

  it("is nothing for anything else Kotako did, or for doing nothing", () => {
    expect(led(labelAction({ place: "shallows", type: "go_to" }))).toBeNull();
    expect(led(labelAction({ text: "Hello, frogs.", type: "say" }))).toBeNull();
    expect(led(labelAction({ type: "use_place" }))).toBeNull();
    expect(led(null, null)).toBeNull();
  });

  it("is never shown for what the world did not let Kotako start", () => {
    // Words that fail the check are refused, and so are kept from the page.
    const refused = labelAction({ topic: "something unkind", type: "browse" });

    expect(led(refused, 0)).toBeNull();
    expect(led(refused, null)).toBeNull();
  });

  it("goes in the diary with the thought, and with nothing that happened", () => {
    const entries = diaryOf(
      [
        {
          ...thought(20, "I'd like to know what it washes in."),
          action: labelAction({ topic: "tides", type: "browse" }),
        },
      ],
      [{ at: 10, kind: "arrived", text: "Kotako reached the Mooring." }]
    );

    expect(entries.map((entry) => entry.errand)).toStrictEqual([
      null,
      { kind: "browse", words: "tides" },
    ]);
  });
});

/** A thought on a turn, with what Kotako tried and whether the world let it. */
const had = (
  heartbeat: number,
  text: string,
  action: string,
  accepted: number
): Thought => ({
  ...thought(heartbeat * 10, text),
  accepted,
  action,
  heartbeat,
});

describe("a thought given again with the next try", () => {
  it("is one thought, kept as it was first had, with what Kotako did in the end", () => {
    const refused = had(7, "Who piled that cairn?", "think", 0);
    const retried = had(8, "Who piled that cairn?", "wait 15m", 1);

    expect(withoutRepeats([refused, retried])).toStrictEqual([
      { ...refused, accepted: 1, action: "wait 15m" },
    ]);
  });

  it("keeps what Kotako did the first time, if the world let Kotako do it", () => {
    const first = had(7, "Nice out.", 'browse "clouds"', 1);
    const second = had(8, "Nice out.", "wait 5m", 1);

    expect(withoutRepeats([first, second])).toStrictEqual([first]);
  });

  it("is still one thought however many tries it takes", () => {
    const first = had(7, "A model of the great sea fan.", 'make "a cairn"', 0);

    const tries = [
      first,
      had(8, "A model of the great sea fan.", "think", 0),
      had(9, "A model of the great sea fan.", "go_to wreck", 1),
    ];

    expect(withoutRepeats(tries)).toStrictEqual([
      { ...first, accepted: 1, action: "go_to wreck" },
    ]);
  });

  it("is a thought had again if any turn came between, or a word is different", () => {
    const later = [
      had(7, "Nice out.", "think", 0),
      had(9, "Nice out.", "wait 5m", 1),
    ];

    const reworded = [
      had(7, "Nice out.", "think", 0),
      had(8, "Nice out, that.", "wait 5m", 1),
    ];

    expect(withoutRepeats(later)).toStrictEqual(later);
    expect(withoutRepeats(reworded)).toStrictEqual(reworded);
    expect(withoutRepeats([])).toStrictEqual([]);
  });
});

describe("a day in the diary", () => {
  it("is what happened and what Kotako thought, in order", () => {
    const entries = diaryOf(
      [thought(20, "A good nibble."), thought(5, "Off for a snack.")],
      [{ at: 10, kind: "arrived", text: "Kotako reached the Clam Garden." }]
    );

    expect(entries.map((entry) => entry.text)).toStrictEqual([
      "Off for a snack.",
      "Kotako reached the Clam Garden.",
      "A good nibble.",
    ]);
  });

  it("puts what happened before what Kotako thought of it", () => {
    const entries = diaryOf(
      [thought(10, "Here at last.")],
      [{ at: 10, kind: "arrived", text: "Kotako reached the Clam Garden." }]
    );

    expect(entries.map((entry) => entry.kind)).toStrictEqual([
      "arrived",
      "thought",
    ]);
  });

  it("says where Kotako was and how Kotako felt, for a thought only", () => {
    const [happened, thinking] = diaryOf(
      [thought(10, "Here at last.")],
      [{ at: 10, kind: "arrived", text: "Kotako reached the Clam Garden." }]
    );

    expect(happened).toMatchObject({ mood: null, place: null });
    expect(thinking).toMatchObject({ mood: 0.4, place: "clams" });
  });

  it("carries the page that something Kotako read was on", () => {
    const entries = diaryOf(
      [thought(20, "Fancy that.")],
      [
        {
          at: 10,
          kind: "read",
          link: "https://example.org/tides",
          text: "Kotako read about tides.",
        },
        { at: 15, kind: "finished", text: "Kotako got up." },
      ]
    );

    expect(entries.map((entry) => entry.link)).toStrictEqual([
      "https://example.org/tides",
      null,
      null,
    ]);
  });
});
