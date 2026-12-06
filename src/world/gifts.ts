import type { Activity } from "./activities.ts";
import type { PlaceId } from "./map.ts";
import { PLACE_IDS } from "./map.ts";
import { hashUnit } from "./random.ts";

/**
 * What a visitor can leave on the island for Pikku: a short note or a
 * picture. A gift lands at one of the places and waits there until Pikku
 * comes across it. The house rule is notes and pictures only, never food.
 */

export type GiftKind = "note" | "picture";

export const NOTE_MAX_LENGTH = 140;
export const NAME_MAX_LENGTH = 24;

/** What a visitor who gives no name is called. */
export const NO_NAME = "a visitor";

/** The form field that carries proof that a visitor is a person. */
export const TOKEN_FIELD = "cf-turnstile-response";

/** The one kind of picture that is taken. */
export const PICTURE_TYPE = "image/jpeg";

/** The most a picture may weigh, in bytes, as it arrives. */
export const PICTURE_MAX_BYTES = 1_000_000;

/** The most a picture may measure along either side, in pixels. */
export const PICTURE_MAX_SIDE = 2048;

/** How many gifts one visitor may leave in a day. */
export const GIFTS_PER_VISITOR = 3;

/** How many gifts may be waiting on the island at once. */
export const GIFTS_WAITING = 12;

/** How many gifts Pikku kept are still shown where they were found. */
export const GIFTS_SHOWN = 6;

/**
 * What became of a gift: Pikku kept it, Pikku let it go, it was food, it was
 * not fit to be left, or it was lost before Pikku could look at it.
 */
export type GiftFate = "kept" | "gone" | "food" | "unfit" | "lost";

/** A gift as anyone watching sees it on the map. */
export interface GiftOnMap {
  id: string;
  place: PlaceId;
  kind: GiftKind;
  /** Still waiting to be found, or found and kept. */
  state: "waiting" | "kept";
}

/** Anything that is not a letter, a number, a mark, punctuation or a space. */
const UNWANTED = /[^\p{L}\p{N}\p{M}\p{P}\p{S}\p{Zs}]/gu;
const SPACES = /\s+/gu;

/** Text on one line, with nothing in it that cannot be seen. */
const oneLine = (raw: string): string =>
  raw.replaceAll(SPACES, " ").replaceAll(UNWANTED, "").trim();

/** The name a visitor goes by, cut to length. With none given, a plain one. */
export const tidyName = (raw: string): string => {
  const name = [...oneLine(raw)].slice(0, NAME_MAX_LENGTH).join("").trim();

  return name === "" ? NO_NAME : name;
};

/** A note on one line, or null if there is nothing in it or too much. */
export const tidyNote = (raw: string): string | null => {
  const note = oneLine(raw);

  return note === "" || [...note].length > NOTE_MAX_LENGTH ? null : note;
};

/**
 * Where a new gift lands. It is never where Pikku is standing, so it always
 * has to be come across, and a place with nothing waiting is taken before
 * one with something. Which of those it is depends on the roll alone.
 */
export const landingPlace = (
  pikkuAt: PlaceId,
  taken: readonly PlaceId[],
  seed: number,
  count: number
): PlaceId => {
  const away = PLACE_IDS.filter((place) => place !== pikkuAt);
  const empty = away.filter((place) => !taken.includes(place));
  const options = empty.length > 0 ? empty : away;
  const roll = hashUnit(seed, count);

  return options[Math.floor(roll * options.length)] ?? away[0] ?? pikkuAt;
};

/**
 * Where Pikku could come across a gift at this moment: the place Pikku is
 * at, unless Pikku is asleep, only passing through, or off the track at a
 * landmark, where nothing is left.
 */
export const noticingAt = (activity: Activity): PlaceId | null =>
  activity.kind === "sleeping" ||
  activity.kind === "walking" ||
  activity.landmark !== undefined
    ? null
    : activity.placeId;
