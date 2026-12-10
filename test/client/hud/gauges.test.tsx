import { describe, expect, it } from "bun:test";

import {
  Compass,
  Fish,
  Frown,
  Laugh,
  Meh,
  Moon,
  Shell,
  Shrimp,
  Smile,
} from "lucide-react";

import { Gauges } from "../../../src/client/hud/gauges.tsx";
import type { Needs } from "../../../src/world/needs.ts";
import { draw, withPage } from "../page.ts";
import { found, named, strokesOf, wordsOf } from "./on-the-page.ts";

withPage();

/** A Kotako that is well fed and rested, a little bored and rather lonely. */
const NEEDS: Needs = {
  belly: 0.72,
  comfort: 0.55,
  curiosity: 0.4,
  rest: 1,
  company: 0.2,
};

/** What a row says of itself to a screen reader: its name and how full. */
const read = (row: Element): string =>
  `${row.getAttribute("aria-label")}: ${row.getAttribute("aria-valuetext")}`;

/** What each row of a part of the card says of itself, in the order drawn. */
const rows = (within: ParentNode, part: string): string[] =>
  [...named(within, part).querySelectorAll("meter")].map(read);

/** What is drawn of a row, by the name of the row: its picture and its bar. */
const drawnOf = (within: ParentNode, name: string): HTMLElement =>
  found(
    named(within, name).parentElement?.querySelector<HTMLElement>(
      "[aria-hidden]"
    )
  );

/** How far along a row's bar is lit, from 0 to 1. */
const fillOf = (within: ParentNode, name: string): string =>
  found(
    drawnOf(within, name).querySelector<HTMLElement>(".tube")
  ).style.getPropertyValue("--fill");

/** The face before the mood's row when Kotako's mood is this. */
const faceAt = async (mood: number): Promise<string> => {
  const within = await draw(<Gauges energy={0} mood={mood} needs={NEEDS} />);
  const row = found(named(within, "Mood").parentElement);

  return found(row.querySelector("svg")).innerHTML;
};

describe("the bars on Kotako's card", () => {
  it("has one for each of Kotako's five needs, saying how full it is", async () => {
    const within = await draw(<Gauges energy={0} mood={0} needs={NEEDS} />);

    expect(rows(within, "Needs")).toStrictEqual([
      "Belly: 72%",
      "Rest: 100%",
      "Company: 20%",
      "Curiosity: 40%",
      "Comfort: 55%",
    ]);
  });

  it("has one each for mood and energy, which are given in words", async () => {
    const within = await draw(
      <Gauges energy={-0.6} mood={0.5} needs={NEEDS} />
    );

    expect(rows(within, "Feelings")).toStrictEqual([
      "Mood: Cheerful",
      "Energy: Worn out",
    ]);
  });

  it("names each row for whoever points at it, out beside the card", async () => {
    const within = await draw(<Gauges energy={0.3} mood={0.5} needs={NEEDS} />);

    expect(wordsOf(within, "p")).toStrictEqual([
      "Belly: 72%",
      "Rest: 100%",
      "Company: 20%",
      "Curiosity: 40%",
      "Comfort: 55%",
      "Mood: Cheerful",
      "Energy: Lively",
    ]);
    expect(
      [...within.querySelectorAll<HTMLElement>("p")].filter(
        (tip) => tip.dataset.side !== "after"
      )
    ).toStrictEqual([]);
  });

  it("lights a bar as far as the need is met, and a feeling from its worst", async () => {
    const within = await draw(<Gauges energy={-1} mood={0.5} needs={NEEDS} />);

    expect(named(within, "Belly").getAttribute("value")).toBe("72");
    expect(fillOf(within, "Belly")).toBe("0.72");
    expect(fillOf(within, "Mood")).toBe("0.75");
    expect(fillOf(within, "Energy")).toBe("0");
  });

  it("is cream while all is well, warmer once a need weighs and terracotta when it presses", async () => {
    const within = await draw(<Gauges energy={0} mood={0} needs={NEEDS} />);

    const tones = ["Belly", "Curiosity", "Company"].map(
      (name) => drawnOf(within, name).dataset.tone
    );

    expect(tones).toStrictEqual(["good", "middling", "low"]);
  });

  it("has a picture before each row for what answers the need", async () => {
    const within = await draw(<Gauges energy={0} mood={0} needs={NEEDS} />);

    const pictures = ["Belly", "Rest", "Company", "Curiosity", "Comfort"].map(
      (name) =>
        found(named(within, name).parentElement?.querySelector("svg")).innerHTML
    );

    expect(pictures).toStrictEqual([
      await strokesOf(Shrimp),
      await strokesOf(Moon),
      await strokesOf(Fish),
      await strokesOf(Compass),
      await strokesOf(Shell),
    ]);
  });

  it("wears a face to match Kotako's mood", async () => {
    const delighted = await faceAt(0.8);
    const content = await faceAt(0.2);
    const flat = await faceAt(0);
    const glum = await faceAt(-0.4);

    expect(delighted).toBe(await strokesOf(Laugh));
    expect(content).toBe(await strokesOf(Smile));
    expect(flat).toBe(await strokesOf(Meh));
    expect(glum).toBe(await strokesOf(Frown));
  });
});
