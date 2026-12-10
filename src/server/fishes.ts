import {
  ASK_MESSAGE,
  FISH_MOST,
  GESTURES,
  GESTURE_REST_MS,
  GESTURE_WORDS,
  SWIM_REST_MS,
  besideKotako,
  colourOf,
  fishAt,
  isGesture,
  isNearKotako,
  onMap,
} from "../world/fish.ts";
import type { FishAsk, Gesture, VisitorFish } from "../world/fish.ts";
import type { Point } from "../world/map.ts";
import type { WorldEvent } from "../world/world.ts";
import type { Json } from "./json.ts";
import { isNumber, isText, readRecord } from "./json.ts";

/**
 * What the server makes of the fish visitors swim as: what a viewer asks of
 * its fish, and whether it may, and what Kotako is told of them. Nothing a
 * visitor sends is words: only which of a few things to do, and where to
 * swim to, and that is checked here before anything is made of it.
 */

/** A viewer's place on the reef, kept with its connection. */
export interface Seat {
  /** Who the visitor is, as the server knows them: never sent to anyone. */
  who: string;
  hue: number;
  pattern: number;
  /** Their fish, while they are one. */
  fish: VisitorFish | null;
  /** When their fish last set off somewhere, in real time. */
  swamAt: number;
  /** When their fish last did anything else, in real time. */
  gesturedAt: number;
}

/** Something a fish did by Kotako, kept until Kotako is told it. */
export interface Untold {
  id: number;
  kind: string;
  hue: number;
}

/** How many fish may come from one place at once, as from more than one page. */
export const FISH_EACH = 3;

/** How far from Kotako a new fish comes in, in map units. */
const COMES_IN_FROM = 60;

/** The asks that carry nothing but what they are. */
const BARE_ASKS: ReadonlyMap<string, FishAsk> = new Map<string, FishAsk>([
  ["join", { do: "join" }],
  ["leave", { do: "leave" }],
  ["follow", { do: "follow" }],
  ...GESTURES.map((gesture): [string, FishAsk] => [gesture, { do: gesture }]),
]);

/** Whether a number is one a point on the map can be made of. */
const isCoordinate = (value: Json | undefined): value is number =>
  isNumber(value) && Number.isFinite(value);

/**
 * What a viewer asked of its fish, or null for anything else. A swim is to a
 * point on the map; nothing else carries anything.
 */
export const readAsk = (text: string): FishAsk | null => {
  const asked = readRecord(text);

  if (asked === null || asked.type !== ASK_MESSAGE || !isText(asked.do)) {
    return null;
  }

  const bare = BARE_ASKS.get(asked.do);

  if (bare !== undefined) {
    return bare;
  }

  const to = readRecord(asked.to ?? null);

  if (asked.do !== "swim" || to === null) {
    return null;
  }

  return isCoordinate(to.x) && isCoordinate(to.y)
    ? { do: "swim", to: onMap({ x: to.x, y: to.y }) }
    : null;
};

/** Whether what a viewer sent is words, and not bytes. */
export const isWords = (
  data: string | ArrayBuffer | ArrayBufferView
): data is string => typeof data === "string";

/** What there is about the reef that an ask is answered against. */
export interface Reef {
  /** The world time now. */
  at: number;
  /** The real time now. */
  real: number;
  /** Where Kotako is now. */
  kotako: Point;
  /** How many fish there are on the reef. */
  fish: number;
  /** How many of them are this visitor's. */
  own: number;
  /** How many more bits of sea glass this visitor may leave today. */
  glass: number;
  /** A new fish's id, should one be wanted. */
  newId: string;
}

/** What came of an ask. */
export interface Answered {
  seat: Seat;
  /** Why it could not be done, as the visitor is told it, or null if it was. */
  why: string | null;
  /** Something done by Kotako, which Kotako is to be told. */
  done: Gesture | null;
}

const refused = (seat: Seat, why: string): Answered => ({
  done: null,
  seat,
  why,
});

const went = (seat: Seat, fish: VisitorFish | null): Answered => ({
  done: null,
  seat: { ...seat, fish },
  why: null,
});

/** A new fish, coming in towards Kotako from a little way off. */
const newFish = (seat: Seat, reef: Reef): VisitorFish => {
  const spot = besideKotako(reef.newId, reef.kotako);
  const away = Math.atan2(spot.y - reef.kotako.y, spot.x - reef.kotako.x);

  return {
    follows: true,
    from: onMap({
      x: reef.kotako.x + Math.cos(away) * COMES_IN_FROM,
      y: reef.kotako.y + Math.sin(away) * COMES_IN_FROM,
    }),
    gesture: null,
    hue: seat.hue,
    id: reef.newId,
    pattern: seat.pattern,
    setOff: reef.at,
    to: spot,
  };
};

const join = (seat: Seat, reef: Reef): Answered => {
  if (seat.fish !== null) {
    return went(seat, seat.fish);
  }

  if (reef.fish >= FISH_MOST) {
    return refused(seat, "The reef is full of fish just now. Try again soon.");
  }

  if (reef.own >= FISH_EACH) {
    return refused(seat, "You are a fish on the reef already.");
  }

  return went({ ...seat, swamAt: reef.real }, newFish(seat, reef));
};

/** Sets a fish off from where it is now. */
const setOff = (
  seat: Seat,
  fish: VisitorFish,
  reef: Reef,
  way: { follows: boolean; to: Point }
): Answered =>
  went(
    { ...seat, swamAt: reef.real },
    {
      ...fish,
      follows: way.follows,
      from: fishAt(fish, reef.at, reef.kotako),
      setOff: reef.at,
      to: way.to,
    }
  );

/** Why a gesture cannot be made just now, or null if it can. */
const gestureBarred = (
  seat: Seat,
  fish: VisitorFish,
  kind: Gesture,
  reef: Reef
): string | null => {
  if (reef.real - seat.gesturedAt < GESTURE_REST_MS) {
    return "Your fish needs a moment first.";
  }

  const near = isNearKotako(fish, reef.at, reef.kotako);
  const byKotako = kind === "nudge" || kind === "glass";

  if (byKotako && !near) {
    return "Swim up to Kotako first.";
  }

  return kind === "glass" && reef.glass <= 0
    ? "You have left all your sea glass for today."
    : null;
};

const gesture = (
  seat: Seat,
  fish: VisitorFish,
  kind: Gesture,
  reef: Reef
): Answered => {
  const why = gestureBarred(seat, fish, kind, reef);

  if (why !== null) {
    return refused(seat, why);
  }

  return {
    done: isNearKotako(fish, reef.at, reef.kotako) ? kind : null,
    seat: {
      ...seat,
      fish: { ...fish, gesture: { at: reef.at, kind } },
      gesturedAt: reef.real,
    },
    why: null,
  };
};

/**
 * Answers what a viewer asked of its fish: does it, if it may be done, or
 * says why not. A fish swims once a second at most, and does anything else
 * once every few.
 */
export const answerAsk = (seat: Seat, ask: FishAsk, reef: Reef): Answered => {
  if (ask.do === "join") {
    return join(seat, reef);
  }

  const { fish } = seat;

  if (fish === null || ask.do === "leave") {
    return went(seat, null);
  }

  if (ask.do === "swim" || ask.do === "follow") {
    if (reef.real - seat.swamAt < SWIM_REST_MS) {
      return refused(seat, "Your fish needs a moment first.");
    }

    return ask.do === "swim"
      ? setOff(seat, fish, reef, { follows: false, to: ask.to })
      : setOff(seat, fish, reef, { follows: true, to: reef.kotako });
  }

  return gesture(seat, fish, ask.do, reef);
};

/** The sea glass a fish left, as news for Kotako and for the diary. */
export const newsOfGlass = (hue: number, at: number): WorldEvent => ({
  at,
  kind: "fish",
  text: `A little ${colourOf(hue)} fish left Kotako a bit of sea glass.`,
});

/** How many times over, in words. */
const timesOver = (count: number): string => {
  if (count === 1) {
    return "";
  }

  return count === 2 ? " twice" : ` ${count} times`;
};

/** How many of what fish did by Kotako are told, at the most. */
const TOLD_MOST = 6;

/**
 * What the fish did by Kotako, as Kotako is told it: each fish's colour and
 * what it did, and how often, so that a fish that did the same thing over
 * and over is told once.
 */
export const describeDoings = (doings: readonly Untold[]): string[] => {
  const counted = new Map<string, { said: string; count: number }>();

  for (const { hue, kind } of doings) {
    if (!isGesture(kind)) {
      continue;
    }

    const said = `a ${colourOf(hue)} fish ${GESTURE_WORDS[kind]}`;
    const held = counted.get(said);
    counted.set(said, { count: (held?.count ?? 0) + 1, said });
  }

  return [...counted.values()]
    .slice(0, TOLD_MOST)
    .map(({ count, said }) => `${said}${timesOver(count)}`);
};
