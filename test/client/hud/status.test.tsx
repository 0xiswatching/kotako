import { afterEach, describe, expect, it } from "bun:test";

import { Haze, Moon, Sun, ThermometerSun, Wind } from "lucide-react";

import { Asleep, Doing, Time } from "../../../src/client/hud/status.tsx";
import type { Activity } from "../../../src/world/activities.ts";
import { HOUR, MINUTE } from "../../../src/world/clock.ts";
import type { DayPhase } from "../../../src/world/clock.ts";
import type { Weather } from "../../../src/world/weather.ts";
import { draw, withPage } from "../page.ts";
import { click, found, strokesOf } from "./on-the-page.ts";

withPage();

/** Five past six in the morning by the reef's clock, which is UTC. */
const NOW = Date.UTC(2026, 0, 15, 6, 5);

/** A sleep with twenty minutes of it left. */
const ASLEEP: Activity = {
  endsAt: NOW + 20 * MINUTE,
  kind: "sleeping",
  placeId: "den",
  startedAt: NOW - 10 * MINUTE,
};

/** A Kotako kept in bed until someone lets it up, with no morning set. */
const KEPT_IN_BED: Activity = { ...ASLEEP, endsAt: null };

const WALKING: Activity = {
  endsAt: NOW + MINUTE,
  kind: "walking",
  placeId: "den",
  route: ["den", "wreck"],
  startedAt: NOW,
};

/** How many times that line has asked for the diary to be opened. */
const diary = { opened: 0 };

const onDiary = (): void => {
  diary.opened += 1;
};

/** The picture of the sea beside the time, in a sea at a time of day. */
const seaIn = async (weather: Weather, phase: DayPhase): Promise<string> => {
  const within = await draw(<Time now={NOW} phase={phase} weather={weather} />);

  return found(within.querySelector<SVGElement>("[aria-hidden] svg")).innerHTML;
};

describe("the first line of the caption", () => {
  it("gives the reef's time and the sea to a screen reader in a sentence", async () => {
    const within = await draw(
      <Time now={NOW} phase="morning" weather="murky" />
    );

    const [time] = within.querySelectorAll("p > span");

    expect(time?.textContent).toBe(
      "The time on the reef is 6:05 am. The sea is murky."
    );
  });

  it("names the sea in a word beside the time, for whoever can see it", async () => {
    const within = await draw(
      <Time now={NOW} phase="morning" weather="surge" />
    );

    const word = found(within.querySelector("[aria-hidden]"));

    expect(word.textContent).toBe("Surging");
  });

  it("has a picture for each state of the sea", async () => {
    expect(await seaIn("calm", "morning")).toBe(await strokesOf(Sun));
    expect(await seaIn("murky", "morning")).toBe(await strokesOf(Haze));
    expect(await seaIn("warm", "morning")).toBe(
      await strokesOf(ThermometerSun)
    );
    expect(await seaIn("surge", "morning")).toBe(await strokesOf(Wind));
  });

  it("has the moon there on a calm night, and the sea on any other", async () => {
    expect(await seaIn("calm", "night")).toBe(await strokesOf(Moon));
    expect(await seaIn("calm", "afternoon")).toBe(await strokesOf(Sun));
    expect(await seaIn("surge", "night")).toBe(await strokesOf(Wind));
  });
});

describe("what Kotako is doing", () => {
  it("is said in plain words", async () => {
    const within = await draw(<Doing activity={WALKING} />);

    expect(within.textContent).toBe("Swimming to the Wreck");
  });
});

describe("its last line while Kotako is asleep", () => {
  afterEach(() => {
    diary.opened = 0;
  });

  it("is not there while Kotako is up", async () => {
    const within = await draw(
      <Asleep activity={WALKING} clockScale={1} now={NOW} onDiary={onDiary} />
    );

    expect(within.textContent).toBe("");
  });

  it("says how long until Kotako wakes, and links to the day's diary", async () => {
    const within = await draw(
      <Asleep activity={ASLEEP} clockScale={1} now={NOW} onDiary={onDiary} />
    );

    const link = found(within.querySelector("a"));

    expect(within.textContent).toBe("Wakes in 20 minutes. Read today’s diary");
    expect(link.textContent).toBe("Read today’s diary");
    expect(link.getAttribute("href")).toBe("/diary");
  });

  it("gives the wait in the visitor's own time where the reef's clock runs fast", async () => {
    const long: Activity = { ...ASLEEP, endsAt: NOW + 8 * HOUR };

    const within = await draw(
      <Asleep activity={long} clockScale={24} now={NOW} onDiary={null} />
    );

    expect(within.textContent?.trim()).toBe("Wakes in 20 minutes.");
  });

  it("opens the diary over the reef when its link is pressed, and goes nowhere", async () => {
    const within = await draw(
      <Asleep activity={ASLEEP} clockScale={1} now={NOW} onDiary={onDiary} />
    );

    const pressed = await click(found(within.querySelector("a")));

    expect(diary.opened).toBe(1);
    expect(pressed.defaultPrevented).toBeTruthy();
  });

  it("leaves a click that asks for a new tab to the browser", async () => {
    const within = await draw(
      <Asleep activity={ASLEEP} clockScale={1} now={NOW} onDiary={onDiary} />
    );

    const pressed = await click(found(within.querySelector("a")), {
      metaKey: true,
    });

    expect(diary.opened).toBe(0);
    expect(pressed.defaultPrevented).toBeFalsy();
  });

  it("has the link alone for a Kotako with no waking to name", async () => {
    const within = await draw(
      <Asleep
        activity={KEPT_IN_BED}
        clockScale={1}
        now={NOW}
        onDiary={onDiary}
      />
    );

    expect(within.textContent).toBe("Read today’s diary");
  });

  it("has the wait alone while the diary is open", async () => {
    const within = await draw(
      <Asleep activity={ASLEEP} clockScale={1} now={NOW} onDiary={null} />
    );

    expect(within.textContent?.trim()).toBe("Wakes in 20 minutes.");
    expect(within.querySelector("a")).toBeNull();
  });

  it("is not there with neither a waking to name nor a diary to open", async () => {
    const within = await draw(
      <Asleep activity={KEPT_IN_BED} clockScale={1} now={NOW} onDiary={null} />
    );

    expect(within.textContent).toBe("");
  });
});
