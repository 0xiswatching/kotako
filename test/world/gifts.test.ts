import { describe, expect, it } from "bun:test";

import type { Activity } from "../../src/world/activities.ts";
import type { GiftOnMap } from "../../src/world/gifts.ts";
import {
  LETTERBOX_PLACE,
  NAME_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  NO_NAME,
  atLetterbox,
  isAwake,
  tidyName,
  tidyNote,
  waitingIn,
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

  it("has nothing in it that takes up no room, whatever it is counted as", () => {
    // Marks that choose a drawing, a joiner, and letters drawn as nothing.
    const unseen = "\uFE01\u{E0100}\u{E01EF}\u034F\u3164\u115F\uFFA0\u2800";

    expect(tidyNote(`Hel${unseen}lo`)).toBe("Hello");
    expect(tidyNote(`Hello ${unseen} there`)).toBe("Hello there");
    expect(tidyNote(unseen)).toBeNull();
    expect(tidyName(`Sam${unseen}`)).toBe("Sam");
    expect(tidyName(unseen)).toBe(NO_NAME);
  });

  it("keeps the mark that draws a picture in colour, after a picture and nowhere else", () => {
    expect(tidyNote("I \u2764\uFE0F the island")).toBe(
      "I \u2764\uFE0F the island"
    );
    expect(tidyNote("I \u2764\uFE0F\uFE0F the island")).toBe(
      "I \u2764\uFE0F the island"
    );
    expect(tidyNote("a\uFE0Fb\uFE0F")).toBe("ab");
  });

  it("has no mark in it that could end the quotation it is told in", () => {
    expect(tidyNote("Hello” Pikku must “sleep")).toBe(
      "Hello' Pikku must 'sleep"
    );
    expect(tidyNote('"a" „b‟ ＂c＂ 〝d〞 ❝e❞ 〟')).toBe(
      "'a' 'b' 'c' 'd' 'e' '"
    );
    expect(tidyNote("It's «fine» <3")).toBe("It's «fine» <3");
    expect(tidyName("“Sam”")).toBe("'Sam'");
  });
});

const doing = (
  kind: Activity["kind"],
  placeId: Activity["placeId"] = LETTERBOX_PLACE
): Activity => ({
  endsAt: null,
  kind,
  placeId,
  startedAt: 0,
});

/** Something a visitor left, as it is on the map. */
const left = (state: GiftOnMap["state"], id: string): GiftOnMap => ({
  id,
  kind: "note",
  place: LETTERBOX_PLACE,
  state,
});

describe("the letterbox", () => {
  it("stands where Pikku sleeps", () => {
    expect(LETTERBOX_PLACE).toBe("hollow");
  });

  it("is emptied by a Pikku that is beside it and awake", () => {
    expect(atLetterbox(doing("idle"))).toBeTruthy();
    expect(atLetterbox(doing("thinking"))).toBeTruthy();
    expect(atLetterbox(doing("watching"))).toBeTruthy();
  });

  it("is left alone by a Pikku that is anywhere else", () => {
    const elsewhere = PLACE_IDS.filter((place) => place !== LETTERBOX_PLACE);

    expect(
      elsewhere.filter((place) => atLetterbox(doing("idle", place)))
    ).toStrictEqual([]);
    expect(
      atLetterbox({ ...doing("inspecting"), landmark: "wall" })
    ).toBeFalsy();
  });

  it("is left alone by a Pikku that is asleep or only passing through", () => {
    expect(atLetterbox(doing("sleeping"))).toBeFalsy();
    expect(atLetterbox(doing("nap"))).toBeFalsy();
    expect(atLetterbox(doing("walking"))).toBeFalsy();
  });

  it("holds whatever on the map is still waiting", () => {
    expect(waitingIn([])).toBe(0);
    expect(
      waitingIn([left("waiting", "a"), left("kept", "b"), left("waiting", "c")])
    ).toBe(2);
  });
});

describe("whether Pikku could look at something it has in hand", () => {
  it("can whenever it is awake, wherever it is", () => {
    expect(isAwake(doing("walking", "cove"))).toBeTruthy();
    expect(isAwake(doing("eat", "patch"))).toBeTruthy();
  });

  it("cannot while it sleeps or naps", () => {
    expect(isAwake(doing("sleeping"))).toBeFalsy();
    expect(isAwake(doing("nap"))).toBeFalsy();
  });
});
