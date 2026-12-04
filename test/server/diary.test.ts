import { describe, expect, it } from "vitest";

import type { Thought } from "../../src/server/diary.ts";
import { diaryOf } from "../../src/server/diary.ts";

const thought = (at: number, text: string): Thought => ({
  accepted: 1,
  action: "use_place",
  at,
  day: 1,
  energy: 0.1,
  heartbeat: at,
  mood: 0.4,
  place: "patch",
  text,
});

describe("a day in the diary", () => {
  it("is what happened and what Pikku thought, in order", () => {
    const entries = diaryOf(
      [thought(20, "A good nibble."), thought(5, "Off for a snack.")],
      [{ at: 10, kind: "arrived", text: "Pikku reached the Leafy Patch." }]
    );

    expect(entries.map((entry) => entry.text)).toStrictEqual([
      "Off for a snack.",
      "Pikku reached the Leafy Patch.",
      "A good nibble.",
    ]);
  });

  it("puts what happened before what Pikku thought of it", () => {
    const entries = diaryOf(
      [thought(10, "Here at last.")],
      [{ at: 10, kind: "arrived", text: "Pikku reached the Leafy Patch." }]
    );

    expect(entries.map((entry) => entry.kind)).toStrictEqual([
      "arrived",
      "thought",
    ]);
  });

  it("says where Pikku was and how Pikku felt, for a thought only", () => {
    const [happened, thinking] = diaryOf(
      [thought(10, "Here at last.")],
      [{ at: 10, kind: "arrived", text: "Pikku reached the Leafy Patch." }]
    );

    expect(happened).toMatchObject({ mood: null, place: null });
    expect(thinking).toMatchObject({ mood: 0.4, place: "patch" });
  });

  it("carries the page that something Pikku read was on", () => {
    const entries = diaryOf(
      [thought(20, "Fancy that.")],
      [
        {
          at: 10,
          kind: "read",
          link: "https://example.org/tides",
          text: "Pikku read about tides.",
        },
        { at: 15, kind: "finished", text: "Pikku got up." },
      ]
    );

    expect(entries.map((entry) => entry.link)).toStrictEqual([
      "https://example.org/tides",
      null,
      null,
    ]);
  });
});
