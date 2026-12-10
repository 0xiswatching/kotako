import { describe, expect, it } from "bun:test";

import { Overhead } from "../../../src/client/hud/thought.tsx";
import type { Shown } from "../../../src/client/hud/thought.tsx";
import { draw, withPage } from "../page.ts";
import { found, wordsOf } from "./on-the-page.ts";

withPage();

/** A thought of a test's own, and something a test had Kotako say. */
const THOUGHT: Shown = {
  id: "10:thought",
  open: true,
  text: "A test thought.",
};

const SAID: Shown = { id: "10:said", open: true, text: "A test saying." };

/** A thought too long for an ordinary puff: one Kotako sat down to think. */
const LONG: Shown = { ...THOUGHT, text: "A long test thought. ".repeat(9) };

/** The puffs of ink on the page, from the top one down to the one by Kotako. */
const puffs = (within: ParentNode): HTMLElement[] => [
  ...within.querySelectorAll("blockquote"),
];

/** Whether a puff's drops are moved along to go on leading to Kotako. */
const leadsToKotako = (puff: Element | undefined): boolean =>
  found(puff?.querySelector("[aria-hidden]")).className.includes("--tail");

/** Whether a puff is in a hand, as something Kotako wrote out is. */
const inAHand = (puff: Element | undefined): boolean =>
  found(puff).className.includes("font-ink");

describe("what hangs over Kotako's head", () => {
  it("is nothing while Kotako has nothing in mind and says nothing", async () => {
    const within = await draw(<Overhead said={null} thought={null} />);

    expect(puffs(within)).toStrictEqual([]);
  });

  it("is a thought in Kotako's own words, with no quotation marks", async () => {
    const within = await draw(<Overhead said={null} thought={THOUGHT} />);

    expect(wordsOf(within, "blockquote")).toStrictEqual(["A test thought."]);
  });

  it("has what Kotako writes under the thought, in quotation marks", async () => {
    const within = await draw(<Overhead said={SAID} thought={THOUGHT} />);

    expect(wordsOf(within, "blockquote")).toStrictEqual([
      "A test thought.",
      "“A test saying.”",
    ]);
  });

  it("has what Kotako says alone when there is no thought with it", async () => {
    const within = await draw(<Overhead said={SAID} thought={null} />);

    expect(wordsOf(within, "blockquote")).toStrictEqual(["“A test saying.”"]);
  });

  it("leads the drops of the puff nearest Kotako to Kotako, and of no other", async () => {
    const alone = await draw(<Overhead said={null} thought={THOUGHT} />);
    const both = await draw(<Overhead said={SAID} thought={THOUGHT} />);
    const [thought, said] = puffs(both);

    expect(leadsToKotako(puffs(alone)[0])).toBeTruthy();
    expect(leadsToKotako(thought)).toBeFalsy();
    expect(leadsToKotako(said)).toBeTruthy();
  });

  it("has what Kotako wrote in a hand, and what it only thought in print", async () => {
    const within = await draw(<Overhead said={SAID} thought={THOUGHT} />);
    const [thought, said] = puffs(within);

    expect(inAHand(thought)).toBeFalsy();
    expect(inAHand(said)).toBeTruthy();
  });

  it("leaves a puff that is no longer up where it is, to fade", async () => {
    const within = await draw(
      <Overhead said={SAID} thought={{ ...THOUGHT, open: false }} />
    );

    const [thought, said] = puffs(within);

    expect(thought?.dataset.closed).toBe("");
    expect(said?.dataset.closed).toBeUndefined();
  });

  it("gives a long thought a wider puff than a short one", async () => {
    const short = await draw(<Overhead said={null} thought={THOUGHT} />);
    const long = await draw(<Overhead said={null} thought={LONG} />);

    expect(puffs(short)[0]?.className).toContain("18rem");
    expect(puffs(long)[0]?.className).toContain("26rem");
  });

  it("puts up a new puff for a new thought, even one in the same words", async () => {
    const within = await draw(<Overhead said={null} thought={THOUGHT} />);
    const [first] = puffs(within);
    await draw(<Overhead said={null} thought={{ ...THOUGHT }} />, within);
    const [same] = puffs(within);
    await draw(
      <Overhead said={null} thought={{ ...THOUGHT, id: "20:thought" }} />,
      within
    );
    const [next] = puffs(within);

    expect(same).toBe(first);
    expect(next).not.toBe(first);
    expect(next?.textContent).toBe("A test thought.");
  });
});
