import { describe, expect, it } from "bun:test";
import { setTimeout as wait } from "node:timers/promises";

import { act } from "react";

import { useResting } from "../../../src/client/hud/use-resting.ts";
import { draw, withPage } from "../page.ts";

withPage();

/** How long the page under test is left alone before it rests, in real ms. */
const SOON = 20;

/** Long enough for that to have gone by. */
const LATER = 60;

/** Lets real time go by, as leaving the page alone does. */
const leaveAlone = async (ms: number): Promise<void> => {
  await act(async () => {
    await wait(ms);
  });
};

/** Does something on the page that says someone is there. */
const stir = async (kind: string): Promise<void> => {
  await act(() => {
    window.dispatchEvent(new Event(kind));
  });
};

/** A page that says whether it has been left alone. */
const Reef = () => <output>{useResting(SOON) ? "resting" : "awake"}</output>;

/** What a page that had gone to rest says once this is done on it. */
const wokenBy = async (kind: string): Promise<string> => {
  const within = await draw(<Reef />);
  await leaveAlone(LATER);
  await stir(kind);

  return within.textContent;
};

describe("whether the page has been left alone", () => {
  it("is awake to begin with", async () => {
    const within = await draw(<Reef />);

    expect(within.textContent).toBe("awake");
  });

  it("rests once nobody has touched it for a while", async () => {
    const within = await draw(<Reef />);
    await leaveAlone(LATER);

    expect(within.textContent).toBe("resting");
  });

  it("wakes when someone points, presses, types or scrolls", async () => {
    const woken = [
      await wokenBy("pointermove"),
      await wokenBy("pointerdown"),
      await wokenBy("keydown"),
      await wokenBy("wheel"),
    ];

    expect(woken).toStrictEqual(["awake", "awake", "awake", "awake"]);
  });

  it("rests again when it is left alone again", async () => {
    const within = await draw(<Reef />);
    await leaveAlone(LATER);
    await stir("pointermove");
    await leaveAlone(LATER);

    expect(within.textContent).toBe("resting");
  });

  it("stops watching once the page is gone", async () => {
    const within = await draw(<Reef />);
    await draw(null, within);
    await leaveAlone(LATER);
    await stir("pointermove");

    expect(within.textContent).toBe("");
  });
});
