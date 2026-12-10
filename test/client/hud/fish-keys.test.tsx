import { describe, expect, it } from "bun:test";

import { FishPad, FishSwitch } from "../../../src/client/hud/fish-keys.tsx";
import type { You } from "../../../src/client/live/fish-messages.ts";
import type { FishAsk } from "../../../src/world/fish.ts";
import { draw, press, settle, withPage } from "../page.ts";
import { named, wordsOf } from "./on-the-page.ts";

withPage();

const NOBODY: You = { glass: null, id: null, why: null };
const A_FISH: You = { glass: 2, id: "mine", why: null };

/** Where a test has no use for the ride key. */
const NOTHING = (): void => undefined;

/** What a test asks of a fish with, and what it asked. */
interface Asking {
  asked: FishAsk[];
  ask: (ask: FishAsk) => void;
}

/** What was asked of the fish, first to last. */
const asking = (): Asking => {
  const asked: FishAsk[] = [];

  return {
    ask: (ask) => {
      asked.push(ask);
    },
    asked,
  };
};

describe("the key for being a fish", () => {
  it("makes the visitor a fish, and takes them off the reef again", async () => {
    const { ask, asked } = asking();
    const before = await draw(<FishSwitch ask={ask} connected you={NOBODY} />);
    const offKey = named(before, "Be a fish");
    const off = offKey.getAttribute("aria-pressed");
    await press(offKey);
    const after = await draw(<FishSwitch ask={ask} connected you={A_FISH} />);
    const on = named(after, "Be a fish").getAttribute("aria-pressed");
    await press(named(after, "Be a fish"));

    expect([off, on]).toStrictEqual(["false", "true"]);
    expect(asked).toStrictEqual([{ do: "join" }, { do: "leave" }]);
  });

  it("is not there while the reef cannot be reached", async () => {
    const { ask } = asking();

    const within = await draw(
      <FishSwitch ask={ask} connected={false} you={NOBODY} />
    );

    expect(within.querySelector("button")).toBeNull();
  });
});

describe("what a fish can do", () => {
  it("is nothing for a visitor who is not a fish", async () => {
    const { ask } = asking();

    const within = await draw(
      <FishPad ask={ask} onRide={NOTHING} riding={false} you={NOBODY} />
    );

    expect(within.querySelector("section")).toBeNull();
  });

  it("says how to get about, and does each thing when asked", async () => {
    const { ask, asked } = asking();

    const within = await draw(
      <FishPad ask={ask} onRide={NOTHING} riding={false} you={A_FISH} />
    );

    const names = [...within.querySelectorAll("button")].map((button) =>
      button.getAttribute("aria-label")
    );

    for (const button of within.querySelectorAll(
      "button:not([aria-pressed])"
    )) {
      // oxlint-disable-next-line no-await-in-loop -- each press is its own.
      await press(button);
    }

    expect(wordsOf(within, "section > p")).toStrictEqual([
      "Tap the sea floor to swim there, or tap Kotako to follow it.",
    ]);
    expect(names).toStrictEqual([
      "Follow Kotako",
      "Blow bubbles",
      "Do a loop",
      "Nudge Kotako",
      "Leave a bit of sea glass (2 left today)",
      "Ride behind your fish",
    ]);
    expect(asked.map((one) => one.do)).toStrictEqual([
      "follow",
      "bubbles",
      "loop",
      "nudge",
      "glass",
    ]);
  });

  it("has no sea glass to leave once the day's is left", async () => {
    const { ask } = asking();

    const within = await draw(
      <FishPad
        ask={ask}
        onRide={NOTHING}
        riding={false}
        you={{ ...A_FISH, glass: 0 }}
      />
    );

    expect(
      named(within, "Leave a bit of sea glass (0 left today)").hasAttribute(
        "disabled"
      )
    ).toBeTruthy();
  });

  it("says for a little while why something could not be done", async () => {
    const { ask } = asking();

    const within = await draw(
      <FishPad
        ask={ask}
        onRide={NOTHING}
        riding={false}
        you={{ ...A_FISH, why: "Swim up to Kotako first." }}
      />
    );

    const said = wordsOf(within, "section > p");
    await settle(3600);

    expect(said).toStrictEqual(["Swim up to Kotako first."]);
    expect(wordsOf(within, "section > p")).toStrictEqual([
      "Tap the sea floor to swim there, or tap Kotako to follow it.",
    ]);
  });

  it("has the camera ride behind the fish, and go back to Kotako", async () => {
    const { ask } = asking();
    let rides = 0;

    const onRide = (): void => {
      rides += 1;
    };

    const off = await draw(
      <FishPad ask={ask} onRide={onRide} riding={false} you={A_FISH} />
    );

    const offKey = named(off, "Ride behind your fish");
    const wasPressed = offKey.getAttribute("aria-pressed");
    await press(offKey);

    const on = await draw(
      <FishPad ask={ask} onRide={onRide} riding you={A_FISH} />
    );

    const onKey = named(on, "Back to watching Kotako");

    expect([wasPressed, onKey.getAttribute("aria-pressed")]).toStrictEqual([
      "false",
      "true",
    ]);
    expect(rides).toBe(1);
  });
});
