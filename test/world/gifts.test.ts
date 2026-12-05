import { describe, expect, it } from "vitest";

import type { Activity } from "../../src/world/activities.ts";
import {
  NAME_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  NO_NAME,
  landingPlace,
  noticingAt,
  tidyName,
  tidyNote,
} from "../../src/world/gifts.ts";
import { PLACE_IDS } from "../../src/world/map.ts";

describe("the name a visitor goes by", () => {
  it("is one line, with nothing in it that cannot be seen", () => {
    expect(tidyName("  Sam\n the​\u0007 Brave ")).toBe("Sam the Brave");
  });

  it("is cut to length, and plain when none is given", () => {
    expect(tidyName("x".repeat(60))).toHaveLength(NAME_MAX_LENGTH);
    expect(tidyName("   ")).toBe(NO_NAME);
    expect(tidyName("​")).toBe(NO_NAME);
  });
});

describe("a note from a visitor", () => {
  it("is put on one line", () => {
    expect(tidyNote(" Hello\r\nfrom  the mainland! ")).toBe(
      "Hello from the mainland!"
    );
  });

  it("may be as long as the limit, counting each letter once", () => {
    expect(tidyNote("é".repeat(NOTE_MAX_LENGTH))).toHaveLength(NOTE_MAX_LENGTH);
    expect(tidyNote("🦫".repeat(NOTE_MAX_LENGTH))).not.toBeNull();
  });

  it("is turned away if it is empty or too long", () => {
    expect(tidyNote("  \n ")).toBeNull();
    expect(tidyNote("x".repeat(NOTE_MAX_LENGTH + 1))).toBeNull();
  });
});

describe("where a gift lands", () => {
  it("is never where Pikku is standing", () => {
    const landed = PLACE_IDS.flatMap((pikkuAt) =>
      Array.from({ length: 40 }, (_unused, count) =>
        landingPlace(pikkuAt, [], 7, count) === pikkuAt ? 1 : 0
      )
    );

    expect(landed).not.toContain(1);
  });

  it("is a place with nothing waiting, while there is one", () => {
    const taken = PLACE_IDS.filter(
      (place) => place !== "cove" && place !== "hollow"
    );

    const landed = Array.from({ length: 40 }, (_unused, count) =>
      landingPlace("hollow", taken, 7, count)
    );

    expect(new Set(landed)).toStrictEqual(new Set(["cove"]));
  });

  it("is anywhere else once every place has something", () => {
    const landed = Array.from({ length: 200 }, (_unused, count) =>
      landingPlace("hollow", PLACE_IDS, 7, count)
    );

    expect(new Set(landed).size).toBe(PLACE_IDS.length - 1);
    expect(landingPlace("hollow", [], 7, 3)).toBe(
      landingPlace("hollow", [], 7, 3)
    );
  });
});

const doing = (kind: Activity["kind"]): Activity => ({
  endsAt: null,
  kind,
  placeId: "cove",
  startedAt: 0,
});

describe("where Pikku could come across a gift", () => {
  it("is the place Pikku is at", () => {
    expect(noticingAt(doing("idle"))).toBe("cove");
  });

  it("is nowhere while Pikku is asleep or on the way somewhere", () => {
    expect(noticingAt(doing("sleeping"))).toBeNull();
    expect(noticingAt(doing("walking"))).toBeNull();
  });
});
