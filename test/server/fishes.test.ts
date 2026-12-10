import { describe, expect, it } from "bun:test";

import {
  FISH_EACH,
  answerAsk,
  describeDoings,
  isWords,
  newsOfGlass,
  readAsk,
} from "../../src/server/fishes.ts";
import type { Reef, Seat } from "../../src/server/fishes.ts";
import type { Json } from "../../src/server/json.ts";
import {
  ASK_MESSAGE,
  FISH_MOST,
  GESTURE_REST_MS,
  SWIM_REST_MS,
  besideKotako,
} from "../../src/world/fish.ts";
import type { VisitorFish } from "../../src/world/fish.ts";

const KOTAKO = { x: 400, y: 300 };

const SEAT: Seat = {
  fish: null,
  gesturedAt: 0,
  hue: 0.62,
  pattern: 1,
  swamAt: 0,
  who: "from:somewhere",
};

const REEF: Reef = {
  at: 5_000_000,
  fish: 0,
  glass: 3,
  kotako: KOTAKO,
  newId: "new-fish",
  own: 0,
  real: 9_000_000,
};

/** A fish that keeps by Kotako, and has for a long while. */
const BY_KOTAKO: VisitorFish = {
  follows: true,
  from: besideKotako("by", KOTAKO),
  gesture: null,
  hue: SEAT.hue,
  id: "by",
  pattern: SEAT.pattern,
  setOff: 0,
  to: KOTAKO,
};

/** A fish that is well off from Kotako. */
const OFF: VisitorFish = {
  ...BY_KOTAKO,
  follows: false,
  from: { x: 50, y: 50 },
  id: "off",
  to: { x: 50, y: 50 },
};

/** What a viewer may send: anything at all, as JSON. */
type Sent = Readonly<Record<string, Json>>;

const asked = (fields: Sent): string =>
  JSON.stringify({ type: ASK_MESSAGE, ...fields });

describe("what a viewer asks of its fish", () => {
  it("is read when it is one of the things a fish can do", () => {
    expect(readAsk(asked({ do: "join" }))).toStrictEqual({ do: "join" });
    expect(readAsk(asked({ do: "leave" }))).toStrictEqual({ do: "leave" });
    expect(readAsk(asked({ do: "follow" }))).toStrictEqual({ do: "follow" });
    expect(readAsk(asked({ do: "glass" }))).toStrictEqual({ do: "glass" });
  });

  it("is a swim to a point, kept on the map", () => {
    expect(readAsk(asked({ do: "swim", to: { x: 12, y: 34 } }))).toStrictEqual({
      do: "swim",
      to: { x: 12, y: 34 },
    });
    expect(
      readAsk(asked({ do: "swim", to: { x: -40, y: 99_999 } }))
    ).toStrictEqual({ do: "swim", to: { x: 0, y: 680 } });
  });

  it("is nothing when it is anything else", () => {
    expect(readAsk("not JSON")).toBeNull();
    expect(readAsk(JSON.stringify({ do: "join" }))).toBeNull();
    expect(readAsk(asked({ do: 5 }))).toBeNull();
    expect(readAsk(asked({ do: "say", text: "hello" }))).toBeNull();
    expect(readAsk(asked({ do: "swim" }))).toBeNull();
  });

  it("is nothing when a swim is to somewhere that is no point", () => {
    expect(readAsk(asked({ do: "swim", to: { x: "x", y: 3 } }))).toBeNull();
    expect(readAsk(asked({ do: "follow", to: { x: 1, y: 3 } }))).toStrictEqual({
      do: "follow",
    });
    expect(readAsk(asked({ do: "dance", to: { x: 1, y: 3 } }))).toBeNull();
  });

  it("comes as words, and not as bytes", () => {
    expect(isWords("words")).toBeTruthy();
    expect(isWords(new ArrayBuffer(2))).toBeFalsy();
  });
});

describe("becoming a fish", () => {
  it("brings a new fish in from a little way off, to keep by Kotako", () => {
    const { seat, why } = answerAsk(SEAT, { do: "join" }, REEF);

    expect(why).toBeNull();
    expect(seat.fish).toMatchObject({
      follows: true,
      gesture: null,
      hue: SEAT.hue,
      id: REEF.newId,
      pattern: SEAT.pattern,
      setOff: REEF.at,
      to: besideKotako(REEF.newId, KOTAKO),
    });
  });

  it("keeps the fish a visitor already is", () => {
    const seat = { ...SEAT, fish: BY_KOTAKO };

    expect(answerAsk(seat, { do: "join" }, REEF).seat.fish).toBe(BY_KOTAKO);
  });

  it("is turned down when the reef is full, or a place has fish enough", () => {
    expect(
      answerAsk(SEAT, { do: "join" }, { ...REEF, fish: FISH_MOST }).why
    ).toBe("The reef is full of fish just now. Try again soon.");
    expect(
      answerAsk(SEAT, { do: "join" }, { ...REEF, own: FISH_EACH }).why
    ).toBe("You are a fish on the reef already.");
  });

  it("is undone by leaving, and leaving with no fish is no matter", () => {
    const seat = { ...SEAT, fish: BY_KOTAKO };

    expect(answerAsk(seat, { do: "leave" }, REEF).seat.fish).toBeNull();
    expect(answerAsk(SEAT, { do: "bubbles" }, REEF)).toStrictEqual({
      done: null,
      seat: SEAT,
      why: null,
    });
  });
});

describe("swimming", () => {
  it("sets off from where the fish is now for where it was asked", () => {
    const seat = { ...SEAT, fish: OFF };
    const to = { x: 90, y: 90 };
    const { seat: after } = answerAsk(seat, { do: "swim", to }, REEF);

    expect(after.fish).toMatchObject({
      follows: false,
      from: OFF.to,
      setOff: REEF.at,
      to,
    });
    expect(after.swamAt).toBe(REEF.real);
  });

  it("follows Kotako when asked to", () => {
    const seat = { ...SEAT, fish: OFF };

    expect(
      answerAsk(seat, { do: "follow" }, REEF).seat.fish?.follows
    ).toBeTruthy();
  });

  it("waits a moment between one swim and the next", () => {
    const seat = {
      ...SEAT,
      fish: OFF,
      swamAt: REEF.real - SWIM_REST_MS + 1,
    };

    expect(answerAsk(seat, { do: "follow" }, REEF).why).toBe(
      "Your fish needs a moment first."
    );
  });
});

describe("what else a fish does", () => {
  it("is shown, and told to Kotako when the fish is by Kotako", () => {
    const seat = { ...SEAT, fish: BY_KOTAKO };
    const { done, seat: after } = answerAsk(seat, { do: "nudge" }, REEF);

    expect(done).toBe("nudge");
    expect(after.fish?.gesture).toStrictEqual({ at: REEF.at, kind: "nudge" });
    expect(after.gesturedAt).toBe(REEF.real);
  });

  it("is shown but not told when the fish is off by itself", () => {
    const seat = { ...SEAT, fish: OFF };
    const { done, seat: after } = answerAsk(seat, { do: "loop" }, REEF);

    expect(done).toBeNull();
    expect(after.fish?.gesture?.kind).toBe("loop");
  });

  it("waits a few moments between one and the next", () => {
    const seat = {
      ...SEAT,
      fish: BY_KOTAKO,
      gesturedAt: REEF.real - GESTURE_REST_MS + 1,
    };

    expect(answerAsk(seat, { do: "bubbles" }, REEF).why).toBe(
      "Your fish needs a moment first."
    );
  });

  it("is a nudge or sea glass only by Kotako", () => {
    const seat = { ...SEAT, fish: OFF };

    expect(answerAsk(seat, { do: "nudge" }, REEF).why).toBe(
      "Swim up to Kotako first."
    );
    expect(answerAsk(seat, { do: "glass" }, REEF).why).toBe(
      "Swim up to Kotako first."
    );
  });

  it("leaves sea glass only while there is some left for the day", () => {
    const seat = { ...SEAT, fish: BY_KOTAKO };

    expect(answerAsk(seat, { do: "glass" }, REEF).done).toBe("glass");
    expect(answerAsk(seat, { do: "glass" }, { ...REEF, glass: 0 }).why).toBe(
      "You have left all your sea glass for today."
    );
  });
});

describe("what Kotako is told of the fish", () => {
  it("is sea glass as news, by the fish's colour", () => {
    expect(newsOfGlass(0.62, 77)).toStrictEqual({
      at: 77,
      kind: "fish",
      text: "A little blue fish left Kotako a bit of sea glass.",
    });
  });

  it("is what each fish did, and how often, once", () => {
    expect(
      describeDoings([
        { hue: 0.62, id: 1, kind: "bubbles" },
        { hue: 0.62, id: 2, kind: "bubbles" },
        { hue: 0, id: 3, kind: "nudge" },
        { hue: 0.95, id: 4, kind: "loop" },
        { hue: 0.95, id: 5, kind: "loop" },
        { hue: 0.95, id: 6, kind: "loop" },
        { hue: 0.95, id: 7, kind: "a song" },
      ])
    ).toStrictEqual([
      "a blue fish blew bubbles at you twice",
      "a red fish nudged you",
      "a pink fish did a loop by you 3 times",
    ]);
  });

  it("is a few things at the most", () => {
    const many = [0, 0.1, 0.2, 0.3, 0.45, 0.62, 0.8, 0.95].map((hue, id) => ({
      hue,
      id,
      kind: "loop",
    }));

    expect(describeDoings(many)).toHaveLength(6);
  });
});
