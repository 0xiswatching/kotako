import { describe, expect, it } from "bun:test";

import { HOUR, MINUTE, dayStartOf } from "../../src/world/clock.ts";
import {
  LANDMARKS,
  LANDMARK_IDS,
  isUncovered,
} from "../../src/world/landmarks.ts";
import { PLACE_IDS } from "../../src/world/map.ts";
import { MOON_MONTH_MS, moonAt } from "../../src/world/moon.ts";
import {
  isByTheSea,
  listed,
  lookAbout,
  lookAround,
  skySeen,
  tideSeenFrom,
} from "../../src/world/surroundings.ts";
import type { Tide } from "../../src/world/tide.ts";
import { TIDE_PERIOD_MS, tideAt } from "../../src/world/tide.ts";
import type { Weather } from "../../src/world/weather.ts";
import { WEATHER_SLOT_MS, weatherAt } from "../../src/world/weather.ts";

const SEED = 7;

/** Six in the morning on some day, when Kotako wakes. */
const WAKING = dayStartOf(20_000);
const MID_MORNING = WAKING + 3 * HOUR;
const LATE = WAKING + 15 * HOUR;

/** Every two hours from a morning on, for a year or so. */
const SLOTS = Array.from(
  { length: 4000 },
  (_, slot) => WAKING + slot * WEATHER_SLOT_MS
);

/** A moment when the sea is one thing and was another just before. */
const turning = (from: Weather, to: Weather): number => {
  const found = SLOTS.find(
    (at) =>
      weatherAt(at - WEATHER_SLOT_MS, SEED) === from &&
      weatherAt(at, SEED) === to
  );

  if (found === undefined) {
    throw new Error(`The sea never turns from ${from} to ${to}.`);
  }

  return found;
};

/** Ten at night on some night with no surge, and the moon as it is asked for. */
const nightOf = (phase: string): number => {
  const found = Array.from(
    { length: 400 },
    (_, day) => dayStartOf(20_000 + day) + 15 * HOUR
  ).find((at) => moonAt(at).phase === phase && weatherAt(at, SEED) !== "surge");

  if (found === undefined) {
    throw new Error(`There is never a still night with the moon ${phase}.`);
  }

  return found;
};

/** A moment by day when the tide is as asked, or the moment itself is. */
const tideWhen = (
  wanted: (tide: Tide) => boolean,
  at: (moment: number) => boolean = () => false
): number => {
  const found = Array.from(
    { length: 4000 },
    (_, step) => MID_MORNING + step * 10 * MINUTE
  ).find((moment) => wanted(tideAt(moment, SEED)) || at(moment));

  if (found === undefined) {
    throw new Error("The tide is never as asked.");
  }

  return found;
};

/** A look that begins with one thing, and one that begins with several. */
const ONE_THING = /^There is (?:an?|the) /u;
const SEVERAL_THINGS = /^There are (?!an? |the )(?:\S+ )?\S+s\b/u;

const LOOKS_EACH = 40;

/** Looks round every place and out at every landmark, at a good many moments. */
const everyLook = (): string[] => {
  const moments = Array.from(
    { length: LOOKS_EACH },
    (_, index) => MID_MORNING + index * 7 * MINUTE
  );

  return moments.flatMap((at) => [
    ...PLACE_IDS.map((placeId) => lookAround({ placeId }, at, SEED)),
    ...LANDMARK_IDS.map((landmark) =>
      lookAround({ landmark, placeId: LANDMARKS[landmark].near }, at, SEED)
    ),
  ]);
};

describe("having a look round", () => {
  it("has something to tell at every place", () => {
    for (const place of PLACE_IDS) {
      expect(lookAround({ placeId: place }, MID_MORNING, SEED)).toMatch(
        /^There (?:is|are) .+ and .+\.$/u
      );
    }
  });

  it("says there is one thing, and there are several", () => {
    const wrong = everyLook().filter(
      (seen) => !(ONE_THING.test(seen) || SEVERAL_THINGS.test(seen))
    );

    expect(
      everyLook().some((seen) => seen.startsWith("There are "))
    ).toBeTruthy();
    expect(wrong).toStrictEqual([]);
  });

  it("tells the same look the same way every time", () => {
    const first = lookAround({ placeId: "shallows" }, MID_MORNING, SEED);

    expect(lookAround({ placeId: "shallows" }, MID_MORNING, SEED)).toBe(first);
  });

  it("tells everything that stands at a place at every look, so nothing seems to have gone", () => {
    const looks = new Set(
      SLOTS.slice(0, 40).map(
        (at) => lookAround({ placeId: "den" }, at, SEED).split(". ")[0]
      )
    );

    expect(looks.size).toBe(1);
    expect([...looks][0]).toContain(
      "the mouth of the den, a crevice under a shelf of coral;"
    );
    expect([...looks][0]).toContain("a ledge inside");
    expect([...looks][0]).toContain(
      "; and a round boulder of brain coral beside the track to the Clam Garden"
    );
  });

  it("does not take in the same things on every wander", () => {
    const wanders = new Set(
      SLOTS.slice(0, 40).map((at) => lookAbout("den", at, SEED).split(". ")[0])
    );

    expect(wanders.size).toBeGreaterThan(5);
  });

  it("says how the light is at that hour", () => {
    expect(skySeen(MID_MORNING, SEED)[0]).toBe(
      "The morning light is clear, and the water is bright."
    );
    expect(skySeen(LATE, SEED)[0]).toContain("It is dark");
  });

  it("tells the evening as the picture has it, and not by the clock's night", () => {
    // Half past five, seven, a quarter to eight and half past eight.
    const evening = [11.5, 13, 13.75, 14.5].map(
      (hours) => skySeen(WAKING + hours * HOUR, SEED)[0] ?? ""
    );

    expect(evening[0]).toBe(
      "The sun is low, and the light comes in long from one side."
    );
    expect(evening[1]).toBe(
      "The sun is low, the water is going blue and the small lights of the reef are coming on."
    );
    expect(evening[2]).toBe(evening[1]);
    expect(evening[3]).toContain(
      "It is dark, and the small lights of the reef are lit."
    );
  });

  it("has it dark still until the sun is up", () => {
    const early = [-0.75, -0.25].map(
      (hours) => skySeen(WAKING + hours * HOUR, SEED)[0] ?? ""
    );

    expect(early[0]).toContain(
      "It is dark, and the small lights of the reef are lit."
    );
    expect(early[1]).toBe(
      "The sun is only just up, and the light in the water is thin."
    );
  });

  it("says what the sea is doing, and what it has left", () => {
    const after = turning("surge", "calm");
    const surging = turning("calm", "surge");

    expect(skySeen(after, SEED)).toContain(
      "The surge has left sand and scraps of weed lying over everything."
    );
    expect(skySeen(surging, SEED)).toContain(
      "A surge is running, and everything that can bend is swinging to and fro with it."
    );
    expect(skySeen(surging, SEED).join(" ")).not.toContain("has left sand");
  });

  it("has the eels settled after dark, and the shrimp still up", () => {
    expect(lookAround({ placeId: "clams" }, MID_MORNING, SEED)).toContain(
      "The garden eels are standing up out of the sand, swaying."
    );
    // At seven in the evening the picture still has them out.
    expect(
      lookAround({ placeId: "clams" }, WAKING + 13 * HOUR, SEED)
    ).toContain("The garden eels are standing up out of the sand, swaying.");
    expect(lookAround({ placeId: "clams" }, LATE, SEED)).toContain(
      "The eels have settled for the night."
    );
    expect(lookAround({ placeId: "seep" }, LATE, SEED)).toContain(
      "The cleaner shrimp are out on the stones, waving their feelers."
    );
  });

  it("has no animals to tell of where none live", () => {
    expect(lookAround({ placeId: "pass" }, MID_MORNING, SEED)).not.toMatch(
      /eels|crabs|shrimp|[Ff]ish/u
    );
  });

  it("has something to tell out at every landmark, and no animals in it", () => {
    for (const landmark of LANDMARK_IDS) {
      const seen = lookAround(
        { landmark, placeId: LANDMARKS[landmark].near },
        MID_MORNING,
        SEED
      );

      expect(seen).toMatch(
        /^There (?:is|are) .+\. The morning light is clear, and the water is bright\./u
      );
      expect(seen).not.toMatch(
        /\b(?:eels|hermit crabs|shrimp|silver fish)\b/iu
      );
    }
  });

  it("tells a look from a landmark differently from one at its place", () => {
    const from = lookAround(
      { landmark: "anemones", placeId: "clams" },
      MID_MORNING,
      SEED
    );

    expect(from).not.toBe(lookAround({ placeId: "clams" }, MID_MORNING, SEED));
    expect(from).not.toContain("a way off");
  });

  it("takes in some of a place on a wander round it, and how the day is", () => {
    for (const place of PLACE_IDS) {
      expect(lookAbout(place, MID_MORNING, SEED)).toMatch(
        /^The wander took in [^.]+ and [^.]+\. .*The morning light is clear, and the water is bright\./u
      );
    }

    expect(lookAbout("seep", LATE, SEED)).not.toMatch(/shrimp/iu);
  });

  it("says on a wander that what it did not take in has gone nowhere", () => {
    const told = SLOTS.slice(0, 40).map((at) =>
      lookAbout("shallows", at, SEED)
    );

    const without = told.filter(
      (wander) => !wander.includes("a sunken branch")
    );

    expect(without.length).toBeGreaterThan(5);
    expect(without.length).toBeLessThan(35);

    for (const wander of told) {
      expect(wander).toMatch(
        /^The wander took in [^.]+\. The rest of what stands here is where it always is\. /u
      );
    }
  });

  it("says how the moon is on a night with no surge", () => {
    expect(skySeen(nightOf("full"), SEED)[0]).toBe(
      "It is dark, and the small lights of the reef are lit. The stars show through the top of the water. The moon is full, and its light comes right down to the sand."
    );
    expect(skySeen(nightOf("new"), SEED)[0]).toContain(
      "There is no moon, and the water overhead is black."
    );
    expect(skySeen(nightOf("waxing crescent"), SEED)[0]).toContain(
      "a thin crescent, and growing"
    );
    expect(skySeen(nightOf("last quarter"), SEED)[0]).toContain(
      "Half of the moon is lit, and it is shrinking."
    );
  });

  it("has a different moon to tell of a week later", () => {
    const full = nightOf("full");

    expect(moonAt(full + MOON_MONTH_MS / 4).phase).toBe("last quarter");
    expect(moonAt(full + MOON_MONTH_MS / 2).phase).toBe("new");
  });

  it("says nothing of the moon by day, or on a night with a surge running", () => {
    const roughNight = SLOTS.find(
      (at) =>
        weatherAt(at, SEED) === "surge" &&
        skySeen(at, SEED)[0] ===
          "It is dark, and the small lights of the reef are lit."
    );

    expect(skySeen(MID_MORNING, SEED).join(" ")).not.toMatch(/moon/iu);
    expect(roughNight).toBeDefined();
  });

  it("says how the tide is wherever it shows", () => {
    const low = tideWhen((tide) => tide.state === "low" && !tide.spring);
    const rising = tideWhen((tide) => tide.state === "rising");

    expect(lookAround({ placeId: "shallows" }, low, SEED)).toContain(
      "The tide is out, and the top of the water is close overhead."
    );
    expect(lookAround({ placeId: "pass" }, rising, SEED)).toContain(
      "The tide is coming in."
    );
    expect(
      lookAround({ landmark: "anchor", placeId: "shallows" }, rising, SEED)
    ).toContain("The tide is coming in.");
    expect(lookAbout("shallows", rising, SEED)).toContain(
      "The tide is coming in."
    );
  });

  it("says when the tide has left the tide pools showing", () => {
    const out = tideWhen(
      () => false,
      (at) => isUncovered("pools", at, SEED)
    );

    const under = tideWhen(
      (tide) => tide.state === "low",
      (at) => !isUncovered("pools", at, SEED)
    );

    const showing =
      "The top of the reef is out of the water near by, wet and dark.";

    expect(lookAround({ placeId: "shallows" }, out, SEED)).toContain(showing);
    expect(lookAbout("shallows", out, SEED)).toContain(showing);
    expect(lookAround({ placeId: "shallows" }, under, SEED)).not.toContain(
      "out of the water"
    );
    // Nor from the Pass, which is too far off, nor out at the pools themselves.
    expect(lookAround({ placeId: "pass" }, out, SEED)).not.toContain(showing);
    expect(
      lookAround({ landmark: "pools", placeId: "shallows" }, out, SEED)
    ).not.toContain(showing);
  });

  it("says when the tide is one of the big ones", () => {
    const far = tideWhen((tide) => tide.state === "low" && tide.spring);
    const up = tideWhen((tide) => tide.state === "high" && tide.spring);

    expect(lookAround({ placeId: "shallows" }, far, SEED)).toContain(
      "The tide is a long way out, and the top of the water is closer than most days."
    );
    expect(lookAround({ placeId: "shallows" }, up, SEED)).toContain(
      "The tide is very high, with more water overhead than most days."
    );
  });

  it("says nothing of the tide where it does not show", () => {
    const inland = PLACE_IDS.filter((placeId) => !isByTheSea({ placeId }));

    expect(inland.toSorted()).toStrictEqual([
      "clams",
      "den",
      "dropoff",
      "mooring",
      "seep",
      "wreck",
    ]);

    for (const placeId of inland) {
      expect(lookAround({ placeId }, MID_MORNING, SEED)).not.toMatch(/tide/iu);
    }

    expect(tideSeenFrom({ placeId: "seep" }, MID_MORNING, SEED)).toBeNull();
    expect(isByTheSea({ landmark: "arch", placeId: "pass" })).toBeTruthy();
    expect(isByTheSea({ landmark: "fan", placeId: "dropoff" })).toBeFalsy();
  });

  it("tells the tide as it turns, in order, over one tide", () => {
    const high = tideWhen((tide) => tide.state === "high");

    const told = Array.from({ length: 12 }, (_, part) =>
      lookAround({ placeId: "pass" }, high + (part * TIDE_PERIOD_MS) / 12, SEED)
    ).join(" ");

    expect(told).toMatch(
      /high.+going out.+tide is (?:out|a long way out).+coming in/u
    );
  });

  it("sets things apart with semicolons where one has a comma of its own", () => {
    expect(
      listed(["a table coral, with shade under it", "a branch", "a shell"])
    ).toBe("a table coral, with shade under it; a branch; and a shell");
    expect(listed(["a ledge: a shelf of rock", "a fan"])).toBe(
      "a ledge: a shelf of rock; and a fan"
    );
  });

  it("puts a few things in a list as anyone would say them", () => {
    expect(listed(["a branch"])).toBe("a branch");
    expect(listed(["a branch", "a shell"])).toBe("a branch and a shell");
    expect(listed(["a branch", "a shell", "a stone"])).toBe(
      "a branch, a shell and a stone"
    );
  });
});

/** Mid-morning on the fifteenth of a month, on a day with no surge. */
const inMonth = (month: number): number => {
  const found = Array.from({ length: 12 }, (_, year) =>
    Date.UTC(2026 + year, month, 15, 17)
  ).find((at) => weatherAt(at, SEED) !== "surge");

  if (found === undefined) {
    throw new Error("A surge runs on the fifteenth every year.");
  }

  return found;
};

const JANUARY = 0;
const APRIL = 3;
const JULY = 6;
const OCTOBER = 9;

describe("what a look round says of the time of year", () => {
  it("says how the anemones are, out at the anemone field", () => {
    const field = { landmark: "anemones", placeId: "clams" } as const;

    expect(lookAround(field, inMonth(APRIL), SEED)).toContain(
      "The anemones are budding, and small new ones have come up between the old."
    );
    expect(lookAround(field, inMonth(JULY), SEED)).toContain(
      "The anemones are wide open, and the shelf is thick with them."
    );
    expect(lookAround(field, inMonth(OCTOBER), SEED)).toContain(
      "The anemones are thinning out, and some have drawn in."
    );
    expect(lookAround(field, inMonth(JANUARY), SEED)).toContain(
      "Most of the anemones are drawn in tight, like knobs on the rock."
    );
  });

  it("says how the sea grass and the young clams are, at the Clam Garden", () => {
    const garden = { placeId: "clams" } as const;

    expect(lookAround(garden, inMonth(APRIL), SEED)).toContain(
      "The sea grass is in flower."
    );
    expect(lookAround(garden, inMonth(JULY), SEED)).toContain(
      "The sea grass is heavy with seed. Young clams no bigger than a grain of gravel have settled in the sand."
    );
    expect(lookAround(garden, inMonth(OCTOBER), SEED)).toContain(
      "The sea grass has neither flower nor seed on it. This year's young clams have grown fat in the sand."
    );
    expect(lookAround(garden, inMonth(JANUARY), SEED)).not.toMatch(
      /young clams/u
    );
    expect(lookAbout("clams", inMonth(JULY), SEED)).toContain(
      "The sea grass is heavy with seed."
    );
  });

  it("says how the fry are, out at the bubble vents", () => {
    const vents = { landmark: "vents", placeId: "seep" } as const;

    expect(lookAround(vents, inMonth(JULY), SEED)).toContain(
      "A cloud of fry is hanging in the warm water over the vents."
    );
    expect(lookAround(vents, inMonth(OCTOBER), SEED)).toContain(
      "Only a few fry are about the vents."
    );
    expect(lookAround(vents, inMonth(JANUARY), SEED)).toContain(
      "No fry are about, and the vents bubble on by themselves."
    );
  });

  it("has the fry keep away after dark, whatever the time of year", () => {
    const vents = { landmark: "vents", placeId: "seep" } as const;
    const night = nightOf("full");

    expect(lookAround(vents, night, SEED)).toContain(
      "No fry are about, and the vents bubble on by themselves."
    );
    expect(lookAround(vents, night, SEED)).not.toMatch(/cloud of fry/u);
  });

  it("says nothing of the year anywhere else", () => {
    const told = /anemones are|sea grass (?:is|has)|young clams|\bfry\b/iu;

    for (const placeId of PLACE_IDS.filter((place) => place !== "clams")) {
      expect(lookAround({ placeId }, inMonth(JULY), SEED)).not.toMatch(told);
    }

    expect(
      lookAround({ landmark: "fan", placeId: "dropoff" }, inMonth(JULY), SEED)
    ).not.toMatch(told);
  });
});
