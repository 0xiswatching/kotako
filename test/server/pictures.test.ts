import { describe, expect, it } from "vitest";

import { cleanPicture } from "../../src/server/pictures.ts";
import { PICTURE_MAX_BYTES, PICTURE_MAX_SIDE } from "../../src/world/gifts.ts";
import { tinyJpeg } from "./fixtures/tiny-jpeg.ts";

const text = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => String.fromCodePoint(byte)).join("");

/** The markers of each segment, in order, up to the picture data. */
const markers = (bytes: Uint8Array): number[] => {
  const found: number[] = [];
  let at = 2;
  while (at + 3 < bytes.length) {
    const marker = bytes[at + 1] ?? 0;
    found.push(marker);
    if (marker === 0xda) {
      break;
    }
    at += 2 + (bytes[at + 2] ?? 0) * 256 + (bytes[at + 3] ?? 0);
  }
  return found;
};

/** The picture with the size in its header changed. */
const resized = (width: number, height: number): Uint8Array => {
  const bytes = tinyJpeg();
  const frame = text(bytes).indexOf("ÿÀ");
  bytes.set(
    [
      Math.floor(height / 256),
      height % 256,
      Math.floor(width / 256),
      width % 256,
    ],
    frame + 5
  );
  return bytes;
};

describe("a picture from a visitor", () => {
  it("is read for its size", () => {
    expect(cleanPicture(tinyJpeg())).toMatchObject({
      height: 12,
      ok: true,
      width: 16,
    });
  });

  it("loses the camera's notes and keeps the picture", () => {
    const before = tinyJpeg();
    const cleaned = cleanPicture(before);
    const after = cleaned.ok ? cleaned.bytes : new Uint8Array();

    expect(text(before)).toContain("Exif");
    expect(text(after)).not.toContain("Exif");
    expect(text(after)).not.toContain("Photoshop");
    expect(markers(before)).toContain(0xe1);
    // What is left starts with the plain header, then the picture's own parts.
    expect(markers(after)).toStrictEqual(
      markers(before).filter((marker) => marker !== 0xe1 && marker !== 0xed)
    );
  });

  it("loses a small copy of itself, and anything dressed up as colour notes", () => {
    const original = tinyJpeg();
    // A second header with room for a thumbnail, and an oversized colour note.
    const thumbnail = Uint8Array.of(
      0xff,
      0xe0,
      0,
      8,
      0x4a,
      0x46,
      0x58,
      0x58,
      0,
      0x10
    );
    const stuffed = Uint8Array.of(0xff, 0xee, 0, 6, 0x53, 0x50, 0x59, 0x21);
    const adobe = Uint8Array.of(
      0xff,
      0xee,
      0,
      14,
      0x41,
      0x64,
      0x6f,
      0x62,
      0x65,
      0,
      100,
      0,
      0,
      0,
      0,
      1
    );
    const padded = new Uint8Array([
      ...original.subarray(0, 2),
      ...thumbnail,
      ...stuffed,
      ...adobe,
      ...original.subarray(2),
    ]);
    const cleaned = cleanPicture(padded);
    const after = cleaned.ok ? cleaned.bytes : new Uint8Array();

    expect(text(after)).not.toContain("JFXX");
    expect(text(after)).not.toContain("SPY!");
    expect(text(after)).toContain("Adobe");
    expect(markers(after).slice(0, 2)).toStrictEqual([0xe0, 0xee]);
  });

  it("comes out the same when it is cleaned twice", () => {
    const once = cleanPicture(tinyJpeg());
    const twice = cleanPicture(once.ok ? once.bytes : new Uint8Array());

    expect(twice).toStrictEqual(once);
  });

  it("loses anything added after the picture ends", () => {
    const original = tinyJpeg();
    const padded = new Uint8Array(original.length + 6);
    padded.set(original);
    padded.set([80, 75, 3, 4, 9, 9], original.length);

    expect(cleanPicture(padded)).toStrictEqual(cleanPicture(original));
  });

  it("is turned away if it is not a whole JPEG", () => {
    const png = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10);
    const cut = tinyJpeg().subarray(0, 400);

    expect(cleanPicture(png)).toStrictEqual({
      ok: false,
      why: "It is not a JPEG.",
    });
    expect(cleanPicture(cut).ok).toBeFalsy();
    expect(cleanPicture(new Uint8Array()).ok).toBeFalsy();
  });

  it("is turned away if it is too big", () => {
    const heavy = new Uint8Array(PICTURE_MAX_BYTES + 1);
    heavy.set(tinyJpeg());

    expect(cleanPicture(heavy)).toStrictEqual({
      ok: false,
      why: "It is too big.",
    });
    expect(cleanPicture(resized(PICTURE_MAX_SIDE + 1, 10))).toStrictEqual({
      ok: false,
      why: "It is too large across.",
    });
    expect(cleanPicture(resized(PICTURE_MAX_SIDE, 10)).ok).toBeTruthy();
  });
});
