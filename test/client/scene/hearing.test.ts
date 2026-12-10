import { describe, expect, it } from "bun:test";

import { bubbleSources } from "../../../src/client/scene/adrift.ts";
import type { Heard } from "../../../src/client/scene/hearing.ts";
import {
  bubblesBy,
  edgeFrom,
  growthBy,
  mixFor,
  nightAt,
} from "../../../src/client/scene/hearing.ts";
import { POOL } from "../../../src/client/scene/island.ts";
import { HAUNTS, SEATS } from "../../../src/client/scene/layout.ts";
import { TREES } from "../../../src/client/scene/planting.ts";
import { BEDS } from "../../../src/client/sound/mix.ts";
import { PLACES } from "../../../src/world/map.ts";
import type { Point } from "../../../src/world/map.ts";
import type { Weather } from "../../../src/world/weather.ts";

const WEATHERS: readonly Weather[] = ["calm", "murky", "surge", "warm"];

/** The middle of the reef, as far from its edge as it gets. */
const MIDDLE: Point = { x: 480, y: 330 };
const NOON = 12;
const MIDNIGHT = 0;
const MORNING = 7;
const CLOSE = 6.5;
const WHOLE_REEF = 215;

const heard = (over: Partial<Heard> = {}): Heard => ({
  at: MIDDLE,
  back: CLOSE,
  browsing: false,
  eating: false,
  hour: NOON,
  listening: false,
  weather: "calm",
  writing: false,
  ...over,
});

/** A spot on the reef with no string of bubbles anywhere near it. */
const farFromBubbles = (): Point => {
  const sources = bubbleSources();

  const lonely = Object.values(PLACES).find((place) =>
    sources.every(
      (source) => Math.hypot(source.x - place.x, source.y - place.y) > 100
    )
  );

  if (!lonely) {
    throw new Error("Every place has a string of bubbles near it.");
  }

  return lonely;
};

describe("how far off the reef's edge is", () => {
  it("is nothing much at the Pass and a long way from the middle", () => {
    expect(edgeFrom(PLACES.pass)).toBeLessThan(8);
    expect(edgeFrom(MIDDLE)).toBeGreaterThan(40);
  });
});

describe("how much grows at a spot", () => {
  it("is as much as there can be where the tall things stand thickest", () => {
    const thickest = Math.max(...TREES.map((tree) => growthBy(tree)));

    expect(thickest).toBe(1);
  });

  it("is hardly anything out at the Pass", () => {
    expect(growthBy(PLACES.pass)).toBeLessThan(0.2);
  });
});

describe("how much bubbles up at a spot", () => {
  it("is all there can be among the vents of the Warm Seep", () => {
    expect(bubblesBy(POOL)).toBe(1);
  });

  it("is a little beside one string, and nothing away from them all", () => {
    // The fourth string comes up by the Wreck, with no other beside it.
    const atTheWreck = bubbleSources().at(3) ?? POOL;

    expect(bubblesBy(atTheWreck)).toBeGreaterThan(0.3);
    expect(bubblesBy(atTheWreck)).toBeLessThan(1);
    expect(bubblesBy(farFromBubbles())).toBe(0);
  });
});

describe("night", () => {
  it("is all there at midnight and gone by the middle of the day", () => {
    expect(nightAt(MIDNIGHT)).toBe(1);
    expect(nightAt(23)).toBe(1);
    expect(nightAt(NOON)).toBe(0);
  });
});

describe("what the reef sounds like", () => {
  it("is never louder than it can be, whatever the hour and the sea", () => {
    const levels = WEATHERS.flatMap((weather) =>
      [0, 3, 6, 9, 12, 15, 18, 21].flatMap((hour) =>
        [CLOSE, 60, WHOLE_REEF].flatMap((back) =>
          [...Object.values(PLACES), POOL].flatMap((at) =>
            BEDS.map(
              (bed) =>
                mixFor({
                  at,
                  back,
                  browsing: true,
                  eating: true,
                  hour,
                  listening: true,
                  weather,
                  writing: true,
                })[bed]
            )
          )
        )
      )
    );

    expect(Math.min(...levels)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...levels)).toBeLessThanOrEqual(1);
  });

  it("has the deep everywhere, and loudest at the reef's edge", () => {
    const edge = mixFor(heard({ at: PLACES.pass })).deep;
    const middle = mixFor(heard()).deep;

    expect(edge).toBeGreaterThan(0.7);
    expect(middle).toBeGreaterThan(0.3);
    expect(middle).toBeLessThan(edge * 0.7);
  });

  it("has the deep come up as the camera pulls back from the middle", () => {
    const close = mixFor(heard()).deep;
    const back = mixFor(heard({ back: WHOLE_REEF })).deep;

    expect(back).toBeGreaterThan(close * 1.5);
  });

  it("has more of the current when it runs hard, and among what grows", () => {
    const thicket = TREES.find((tree) => growthBy(tree) === 1) ?? MIDDLE;
    const slack = mixFor(heard({ at: thicket, weather: "warm" })).current;
    const running = mixFor(heard({ at: thicket, weather: "murky" })).current;
    const open = mixFor(heard({ at: PLACES.pass, weather: "murky" })).current;

    expect(running).toBeGreaterThan(slack * 3);
    expect(running).toBeGreaterThan(open * 2);
  });

  it("surges only in a surge", () => {
    expect(mixFor(heard({ weather: "surge" })).surge).toBe(1);
    expect(mixFor(heard({ weather: "murky" })).surge).toBe(0);
  });

  it("has Kotako heard eating only while it eats, and only from near by", () => {
    expect(mixFor(heard()).eating).toBe(0);
    expect(mixFor(heard({ eating: true })).eating).toBe(1);
    expect(mixFor(heard({ back: 15, eating: true })).eating).toBeLessThan(1);
    expect(mixFor(heard({ back: 15, eating: true })).eating).toBeGreaterThan(0);
    expect(mixFor(heard({ back: WHOLE_REEF, eating: true })).eating).toBe(0);
  });

  it("has the phone heard only while Kotako writes on it, and only from near by", () => {
    expect(mixFor(heard()).phone).toBe(0);
    expect(mixFor(heard({ browsing: true, eating: true })).phone).toBe(0);
    expect(mixFor(heard({ writing: true })).phone).toBe(1);
    expect(mixFor(heard({ back: 15, writing: true })).phone).toBeLessThan(1);
    expect(mixFor(heard({ back: 15, writing: true })).phone).toBeGreaterThan(0);
    expect(mixFor(heard({ back: WHOLE_REEF, writing: true })).phone).toBe(0);
  });

  it("has the panel heard only while Kotako is at it, and only from near by", () => {
    expect(mixFor(heard()).panel).toBe(0);
    expect(mixFor(heard({ eating: true, writing: true })).panel).toBe(0);
    expect(mixFor(heard({ browsing: true })).panel).toBe(1);
    expect(mixFor(heard({ back: 15, browsing: true })).panel).toBeLessThan(1);
    expect(mixFor(heard({ back: 15, browsing: true })).panel).toBeGreaterThan(
      0
    );
    expect(mixFor(heard({ back: WHOLE_REEF, browsing: true })).panel).toBe(0);
  });

  it("has the buoy's hum only while Kotako listens, and only near the Mooring", () => {
    const beside = SEATS.mooring.at;

    expect(mixFor(heard({ at: beside })).hum).toBe(0);
    expect(mixFor(heard({ at: beside, listening: true })).hum).toBeGreaterThan(
      0.9
    );
    expect(mixFor(heard({ at: PLACES.seep, listening: true })).hum).toBe(0);
    expect(
      mixFor(heard({ at: beside, back: WHOLE_REEF, listening: true })).hum
    ).toBe(0);
  });

  it("has the snapping shrimp at night, which a surge drowns", () => {
    const night = mixFor(heard({ hour: MIDNIGHT })).shrimp;

    expect(night).toBeGreaterThan(0.9);
    expect(mixFor(heard()).shrimp).toBe(0);
    expect(
      mixFor(heard({ hour: MIDNIGHT, weather: "surge" })).shrimp
    ).toBeLessThan(night / 4);
  });

  it("has the fish grunting at the Clam Garden, most of all after dark", () => {
    const garden = HAUNTS.clams?.at ?? MIDDLE;
    const dark = mixFor(heard({ at: garden, hour: MIDNIGHT })).fish;

    expect(dark).toBeGreaterThan(0.9);
    expect(mixFor(heard({ at: garden })).fish).toBeLessThan(dark / 2);
    expect(mixFor(heard({ at: PLACES.pass, hour: MIDNIGHT })).fish).toBe(0);
    expect(
      mixFor(heard({ at: garden, hour: MIDNIGHT, weather: "surge" })).fish
    ).toBeLessThan(dark / 4);
  });

  it("has the whales about sunrise and not at night, from anywhere on the reef", () => {
    const morning = mixFor(heard({ hour: MORNING })).whales;

    expect(morning).toBeGreaterThan(0.5);
    expect(mixFor(heard()).whales).toBeLessThan(morning / 2);
    expect(mixFor(heard({ hour: MIDNIGHT })).whales).toBe(0);
    expect(mixFor(heard({ at: PLACES.pass, hour: MORNING })).whales).toBe(
      morning
    );
  });

  it("has the whales carry: they are heard better from far back, and a surge drowns them", () => {
    const morning = mixFor(heard({ hour: MORNING })).whales;

    expect(
      mixFor(heard({ back: WHOLE_REEF, hour: MORNING })).whales
    ).toBeGreaterThan(morning * 1.5);
    expect(
      mixFor(heard({ hour: MORNING, weather: "surge" })).whales
    ).toBeLessThan(morning / 4);
  });

  it("has bubbles where a string of them comes up, and only from near by", () => {
    expect(mixFor(heard({ at: POOL })).bubbles).toBe(1);
    expect(mixFor(heard({ at: farFromBubbles() })).bubbles).toBe(0);
    expect(mixFor(heard({ at: POOL, back: WHOLE_REEF })).bubbles).toBe(0);
  });
});
