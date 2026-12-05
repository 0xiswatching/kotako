import { Color } from "three";

/**
 * The colours of the island. Everything is matte and flat: a thing has one
 * colour, give or take, and its shape is read from the light on its facets.
 */

/** A colour as the renderer works with it: red, green and blue, 0 to 1. */
export type Rgb = readonly [number, number, number];

/** Reads a colour written as "#A07C56". */
export const hex = (value: string): Rgb => {
  const colour = new Color(value);
  return [colour.r, colour.g, colour.b];
};

/** A colour part of the way from one to another: 0 is `from`, 1 is `to`. */
export const blend = (from: Rgb, to: Rgb, amount: number): Rgb => [
  from[0] + (to[0] - from[0]) * amount,
  from[1] + (to[1] - from[1]) * amount,
  from[2] + (to[2] - from[2]) * amount,
];

/** A colour made lighter (above 1) or darker (below 1). */
export const shade = (colour: Rgb, by: number): Rgb => [
  colour[0] * by,
  colour[1] * by,
  colour[2] * by,
];

/** A colour nudged a little lighter or darker, so facets tell apart. */
export const vary = (colour: Rgb, roll: number, amount = 0.05): Rgb =>
  shade(colour, 1 + (roll - 0.5) * 2 * amount);

export const STONE = hex("#E9D0A2");
export const STONE_FACE = hex("#DDBD8C");
export const STONE_PALE = hex("#F1DEB6");
export const SAND = hex("#F0DDB0");
export const SAND_WET = hex("#D9C294");
export const TRACK = hex("#F2E2BE");
export const SEABED = hex("#EEE6C4");
export const SEABED_DEEP = hex("#4E8F8C");

export const SEA_SHALLOW = hex("#58DACD");
export const SEA = hex("#2FB6B4");
export const SEA_DEEP = hex("#2FA2BE");
export const POOL_WATER = hex("#3FBDB8");

export const TIMBER = hex("#C08A4E");
export const TIMBER_DARK = hex("#A06F3B");
export const TIMBER_PALE = hex("#D9B27C");
export const TERRACOTTA = hex("#D8713F");
export const TERRACOTTA_DARK = hex("#B85C33");
export const PLASTER = hex("#F1E3C6");
export const PLASTER_SHADE = hex("#DCC8A2");
export const CANVAS = hex("#F4EBD6");
/** The dark inside a window by day, paper, and the glass of a screen. */
export const INDOORS = hex("#6E5744");
export const PAPER = hex("#FBF6EA");
export const SCREEN = hex("#48645C");
export const LAMP_GLASS = hex("#FFD98A");

export const OLIVE = hex("#7E9450");
export const OLIVE_DARK = hex("#667B42");
export const OLIVE_PALE = hex("#96A862");
export const TRUNK = hex("#9B6B42");
export const AGAVE = hex("#93A050");
export const LEAF = hex("#7FB25A");
export const LEAF_DARK = hex("#689A4A");
export const STRAW = hex("#DDBF7C");
export const STRAW_DARK = hex("#C2A160");

export const COAT = hex("#C4703E");
export const COAT_MUZZLE = hex("#CB7B45");
export const COAT_LEG = hex("#AC5E34");
export const COAT_FOOT = hex("#8E4A29");
export const COAT_EAR = hex("#A65932");
export const EYE = hex("#1F1410");
export const CATCHLIGHT = hex("#FFE7C2");
