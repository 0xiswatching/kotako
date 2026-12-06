import type { Activity } from "./activities.ts";
import type { PlaceId } from "./map.ts";

/**
 * What a visitor can leave on the island for Pikku: a short note or a
 * picture. A gift goes into the letterbox and waits there until Pikku looks
 * in. The house rule is notes and pictures only, never food.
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
export const GIFTS_PER_VISITOR = 1;

/**
 * How many times one visitor may try to in a day. A try that is turned away
 * at the door for what it says or shows is not a gift, so it does not use
 * the day's gift up, but there are only so many of them.
 */
export const TRIES_PER_VISITOR = 3;

/**
 * How many gifts may be left in a day from one address, whoever leaves them.
 * A visitor is only a cookie, and one who throws it away is a new visitor,
 * so the address is counted as well. A household or a classroom shares one,
 * so it is more than a single visitor's.
 */
export const GIFTS_PER_ADDRESS = 3;

/** How many times anyone at one address may try in a day. */
export const TRIES_PER_ADDRESS = 9;

/** How many gifts the letterbox holds: no more than this may be waiting. */
export const GIFTS_WAITING = 12;

/**
 * The place the letterbox stands at, which is where everything a visitor
 * leaves goes. It is where Pikku sleeps, so Pikku is never away from it for
 * long.
 */
export const LETTERBOX_PLACE: PlaceId = "hollow";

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
  /** Still waiting in the letterbox, or found and kept. */
  state: "waiting" | "kept";
}

/** How many of the gifts on the map are still in the letterbox. */
export const waitingIn = (gifts: readonly GiftOnMap[]): number =>
  gifts.filter((gift) => gift.state === "waiting").length;

/** Anything that is not a letter, a number, a mark, punctuation or a space. */
const UNWANTED = /[^\p{L}\p{N}\p{M}\p{P}\p{S}\p{Zs}]/gu;
const SPACES = /\s+/gu;

/**
 * What takes up no room on the page though it counts as a letter, a mark or
 * a sign: the marks that choose between two drawings of a character, and the
 * letters that are drawn as nothing. A row of them can carry words that
 * nobody reading the page sees and a model may still read.
 *
 * One is let be: the mark that asks for a picture to be drawn in colour,
 * where it follows a picture. A heart is not a red one without it.
 */
const UNSEEN =
  /(?<!\p{Extended_Pictographic})\uFE0F|[^\P{Default_Ignorable_Code_Point}\uFE0F]|\u2800/gu;

/**
 * Every mark that could end words quoted “like this”, whichever way it
 * leans and however wide it is. A visitor's words are told to Pikku inside
 * such marks, so none may come in them: they become a mark that ends nothing.
 */
const CLOSING = /["“”„‟＂〝〞〟❝❞]/gu;
const PLAIN_MARK = "'";

/** Text on one line, with nothing in it that cannot be seen. */
const oneLine = (raw: string): string =>
  raw
    .replaceAll(SPACES, " ")
    .replaceAll(UNWANTED, "")
    .replaceAll(UNSEEN, "")
    .replaceAll(CLOSING, PLAIN_MARK)
    // Taking something out from between two spaces leaves them side by side.
    .replaceAll(SPACES, " ")
    .trim();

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

/** What Pikku does lying down with its eyes shut. */
const ASLEEP: ReadonlySet<string> = new Set(["nap", "sleeping"]);

/** Whether Pikku is awake, and so could look at something it has in hand. */
export const isAwake = (activity: Activity): boolean =>
  !ASLEEP.has(activity.kind);

/**
 * Whether Pikku could take what is in the letterbox out of it at this
 * moment: Pikku is at the place it stands at, awake, and neither passing
 * through nor off the track at a landmark.
 */
export const atLetterbox = (activity: Activity): boolean =>
  activity.placeId === LETTERBOX_PLACE &&
  activity.kind !== "walking" &&
  activity.landmark === undefined &&
  isAwake(activity);
