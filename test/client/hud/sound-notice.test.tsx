import { afterEach, describe, expect, it } from "bun:test";

import { act } from "react";

import { draw, press, settle, withPage } from "../page.ts";
import { played, withSound } from "../sound-stand-in.ts";
import { found, named, wordsOf } from "./on-the-page.ts";

withPage();

withSound();

/**
 * Draws the notice. What it asks about reads the browser when it is loaded,
 * so it is loaded here, once there is a window, and not at the top.
 */
const drawNotice = async () => {
  const { SoundNotice } =
    await import("../../../src/client/hud/sound-notice.tsx");

  const sound = await import("../../../src/client/sound/sound.ts");

  return { sound, within: await draw(<SoundNotice />) };
};

describe("word that the reef's sound is off", () => {
  afterEach(async () => {
    const { setSound } = await import("../../../src/client/sound/sound.ts");
    act(() => {
      setSound(false);
    });
    localStorage.clear();
  });

  it("says so, and offers to turn it on", async () => {
    const { within } = await drawNotice();
    const notice = named(within, "Sound");

    expect(wordsOf(notice, "p")).toStrictEqual(["Sound is off"]);
    expect(
      [...notice.querySelectorAll("button")].map(
        (button) => button.getAttribute("aria-label") ?? button.textContent
      )
    ).toStrictEqual(["Turn it on", "Leave sound off"]);
  });

  it("turns the sound on when asked to, and goes", async () => {
    const { sound, within } = await drawNotice();
    await press(found(named(within, "Sound").querySelector("button")));
    await settle();

    expect(sound.isOn()).toBeTruthy();
    expect(played.map(({ did }) => did)).toContain("start");
    expect(within.querySelector("section")).toBeNull();
  });

  it("goes when told to leave the sound off, and leaves it off", async () => {
    const { sound, within } = await drawNotice();
    await press(named(within, "Leave sound off"));
    await settle();

    expect(sound.isOn()).toBeFalsy();
    expect(sound.hasAnswered()).toBeTruthy();
    expect(within.querySelector("section")).toBeNull();
  });

  it("does not ask again once it has been answered, either way", async () => {
    const first = await drawNotice();
    act(() => {
      first.sound.setSound(true);
      first.sound.setSound(false);
    });
    const again = await drawNotice();

    expect(first.sound.hasAnswered()).toBeTruthy();
    expect(again.within.querySelector("section")).toBeNull();
  });
});
