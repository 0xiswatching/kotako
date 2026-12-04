/** Colour helpers for the map, which is painted on a canvas. */

export type Rgb = readonly [number, number, number];

const HEX_PAIRS =
  /^#(?<red>[\da-f]{2})(?<green>[\da-f]{2})(?<blue>[\da-f]{2})$/iu;

const CHANNEL_MAX = 255;
const HEX_RADIX = 16;

/** Reads a colour written as "#A07C56". */
export const fromHex = (hex: string): Rgb => {
  const parts = HEX_PAIRS.exec(hex)?.groups;
  if (!parts) {
    throw new Error(`"${hex}" is not a six-digit hex colour.`);
  }
  return [
    Number.parseInt(parts.red ?? "", HEX_RADIX),
    Number.parseInt(parts.green ?? "", HEX_RADIX),
    Number.parseInt(parts.blue ?? "", HEX_RADIX),
  ];
};

/** A colour as the text a canvas expects. */
export const css = ([red, green, blue]: Rgb, alpha = 1): string =>
  `rgba(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)}, ${alpha})`;

/** A colour part of the way from one to another: 0 is `from`, 1 is `to`. */
export const mix = (from: Rgb, to: Rgb, amount: number): Rgb => [
  from[0] + (to[0] - from[0]) * amount,
  from[1] + (to[1] - from[1]) * amount,
  from[2] + (to[2] - from[2]) * amount,
];

/** Two tints laid over each other. */
export const multiply = (a: Rgb, b: Rgb): Rgb => [
  (a[0] * b[0]) / CHANNEL_MAX,
  (a[1] * b[1]) / CHANNEL_MAX,
  (a[2] * b[2]) / CHANNEL_MAX,
];

/** How much a tint darkens what it covers, from 0 (not at all) to 1. */
export const darkness = (tint: Rgb): number =>
  1 - Math.min(...tint) / CHANNEL_MAX;

/** Eases from 0 to 1 as `value` goes from 0 to 1, slow at both ends. */
export const smoothstep = (value: number): number => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};
