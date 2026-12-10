import type { Json, JsonObject } from "../../server/json.ts";
import { isList, isNumber, isText, readRecord } from "../../server/json.ts";
import { FISH_MESSAGE, YOU_MESSAGE, isGesture } from "../../world/fish.ts";
import type { Gesture, VisitorFish } from "../../world/fish.ts";
import type { Point } from "../../world/map.ts";

/**
 * What the server says of the fish visitors swim as, read with care: it is
 * the server's, but it comes over the wire like anything else, so each is
 * made afresh from the fields it should have, and anything amiss is passed
 * over.
 */

/** This viewer's fish, as far as the server has said. */
export interface You {
  /** Which fish is theirs, or null while they are not one. */
  id: string | null;
  /** Why what they last asked of it could not be done, if it could not. */
  why: string | null;
  /** How many more bits of sea glass they may leave today. */
  glass: number | null;
}

/** A number that can be drawn with. */
const isFinite = (value: Json | undefined): value is number =>
  isNumber(value) && Number.isFinite(value);

const readPoint = (value: Json | undefined): Point | null => {
  const fields = readRecord(value ?? null);

  return fields && isFinite(fields.x) && isFinite(fields.y)
    ? { x: fields.x, y: fields.y }
    : null;
};

const readGesture = (
  value: Json | undefined
): { kind: Gesture; at: number } | null => {
  const fields = readRecord(value ?? null);

  return fields &&
    isText(fields.kind) &&
    isGesture(fields.kind) &&
    isFinite(fields.at)
    ? { at: fields.at, kind: fields.kind }
    : null;
};

const readFish = (value: Json): VisitorFish | null => {
  const fields = readRecord(value);
  const from = readPoint(fields?.from);
  const to = readPoint(fields?.to);

  if (
    !fields ||
    from === null ||
    to === null ||
    !isText(fields.id) ||
    !isFinite(fields.hue) ||
    !isFinite(fields.pattern) ||
    !isFinite(fields.setOff)
  ) {
    return null;
  }

  return {
    follows: fields.follows === true,
    from,
    gesture: readGesture(fields.gesture),
    hue: fields.hue,
    id: fields.id,
    pattern: fields.pattern,
    setOff: fields.setOff,
    to,
  };
};

/** What the server said: the fish, this viewer's own fish, or neither. */
export type Heard =
  | { type: "fish"; fish: VisitorFish[] }
  | { type: "you"; you: You }
  | null;

const readYou = (fields: JsonObject): { type: "you"; you: You } | null => {
  const { glass, id, why } = fields;

  const fit =
    (id === null || isText(id)) &&
    (why === null || isText(why)) &&
    (glass === null || isFinite(glass));

  return fit ? { type: "you", you: { glass, id, why } } : null;
};

/** Reads what the server sent about the fish. */
export const readHeard = (text: string): Heard => {
  const fields = readRecord(text);

  if (fields?.type === FISH_MESSAGE && isList(fields.fish)) {
    return {
      fish: fields.fish.flatMap((one) => readFish(one) ?? []),
      type: "fish",
    };
  }

  return fields?.type === YOU_MESSAGE ? readYou(fields) : null;
};
