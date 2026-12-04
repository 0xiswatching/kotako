import { PICTURE_MAX_BYTES, PICTURE_MAX_SIDE } from "../world/gifts.ts";

/**
 * A picture from a visitor, made safe to keep. Only JPEGs are taken. Each one
 * is read from end to end, and everything in it that is not needed to show
 * the picture is left out: where and when it was taken, the camera, comments,
 * any small copy of the picture tucked inside it, and anything tacked on
 * after the picture ends.
 */

export type Cleaned =
  | { ok: true; bytes: Uint8Array; width: number; height: number }
  | { ok: false; why: string };

const MARKER = 0xff;
const START_OF_IMAGE = 0xd8;
const END_OF_IMAGE = 0xd9;
const START_OF_SCAN = 0xda;
/**
 * The marker that says how the colours are stored. Without it some pictures
 * change colour. It is always this long, and is only kept if it is.
 */
const APP14 = 0xee;
const APP14_LENGTH = 14;
const APP_FIRST = 0xe0;
const APP_LAST = 0xef;
const COMMENT = 0xfe;
const RESTART_FIRST = 0xd0;
const RESTART_LAST = 0xd7;
const STUFFING = 0x00;
/** Frame headers, which carry the size. Three in the same range are not. */
const FRAME_FIRST = 0xc0;
const FRAME_LAST = 0xcf;
const NOT_FRAMES = new Set([0xc4, 0xc8, 0xcc]);
const BYTE = 256;

const bad = (why: string): Cleaned => ({ ok: false, why });

/**
 * Whether a segment is left out. Every segment an application adds is, but
 * for the one that says how the colours are stored.
 */
const isDropped = (marker: number, length: number): boolean =>
  marker === COMMENT ||
  (marker >= APP_FIRST &&
    marker <= APP_LAST &&
    !(marker === APP14 && length === APP14_LENGTH));

/**
 * What every picture that is kept begins with: the mark of a plain JPEG
 * (JFIF 1.1), with nothing said about its density and no small copy inside.
 */
const HEADER = Uint8Array.of(
  0xff,
  0xd8,
  0xff,
  0xe0,
  0x00,
  0x10,
  0x4a,
  0x46,
  0x49,
  0x46,
  0x00,
  0x01,
  0x01,
  0x00,
  0x00,
  0x01,
  0x00,
  0x01,
  0x00,
  0x00
);

const isFrame = (marker: number): boolean =>
  marker >= FRAME_FIRST && marker <= FRAME_LAST && !NOT_FRAMES.has(marker);

/** Where the compressed picture data that starts at `from` ends. */
const endOfScan = (bytes: Uint8Array, from: number): number => {
  let at = from;
  while (at + 1 < bytes.length) {
    const next = bytes[at + 1] ?? 0;
    const inData =
      bytes[at] !== MARKER ||
      next === STUFFING ||
      next === MARKER ||
      (next >= RESTART_FIRST && next <= RESTART_LAST);
    if (!inData) {
      return at;
    }
    at += 1;
  }
  return bytes.length;
};

interface Walk {
  kept: Uint8Array[];
  width: number;
  height: number;
  ended: boolean;
}

/** Reads the segments of a JPEG in order, keeping only what is needed. */
const walk = (bytes: Uint8Array): Walk | string => {
  const found: Walk = { ended: false, height: 0, kept: [], width: 0 };
  let at = 2;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== MARKER) {
      return "It is not put together like a JPEG.";
    }
    const marker = bytes[at + 1] ?? 0;
    if (marker === END_OF_IMAGE) {
      found.ended = true;
      return found;
    }
    const length = (bytes[at + 2] ?? 0) * BYTE + (bytes[at + 3] ?? 0);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) {
      return "It stops part of the way through.";
    }
    if (isFrame(marker)) {
      found.height = (bytes[at + 5] ?? 0) * BYTE + (bytes[at + 6] ?? 0);
      found.width = (bytes[at + 7] ?? 0) * BYTE + (bytes[at + 8] ?? 0);
    }
    const scanEnd = marker === START_OF_SCAN ? endOfScan(bytes, end) : end;
    if (!isDropped(marker, length)) {
      found.kept.push(bytes.subarray(at, scanEnd));
    }
    at = scanEnd;
  }
  return found;
};

const join = (parts: readonly Uint8Array[]): Uint8Array => {
  let size = 0;
  for (const part of parts) {
    size += part.length;
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
};

/**
 * Checks that the bytes are a JPEG of a sensible size and returns it with
 * everything but the picture itself taken out.
 */
export const cleanPicture = (bytes: Uint8Array): Cleaned => {
  if (bytes.length > PICTURE_MAX_BYTES) {
    return bad("It is too big.");
  }
  if (bytes[0] !== MARKER || bytes[1] !== START_OF_IMAGE) {
    return bad("It is not a JPEG.");
  }
  const found = walk(bytes);
  if (typeof found === "string") {
    return bad(found);
  }
  if (!found.ended || found.width === 0 || found.height === 0) {
    return bad("It stops part of the way through.");
  }
  if (found.width > PICTURE_MAX_SIDE || found.height > PICTURE_MAX_SIDE) {
    return bad("It is too large across.");
  }
  return {
    bytes: join([HEADER, ...found.kept, Uint8Array.of(MARKER, END_OF_IMAGE)]),
    height: found.height,
    ok: true,
    width: found.width,
  };
};
