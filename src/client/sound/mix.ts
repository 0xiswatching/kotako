/**
 * The reef's sounds, and how loud each is at one moment: from 0, which is
 * not there at all, to 1, which is as loud as that sound ever gets.
 *
 * - `deep` is the sea itself, which is never quite silent.
 * - `current` is water moving through kelp and sea grass.
 * - `surge` is the heavy water of a surge.
 * - `shrimp` is the crackle of snapping shrimp, after dark.
 * - `fish` is the grunting and knocking of reef fish, at the Clam Garden.
 * - `whales` is whale song from a long way off, about sunrise.
 * - `bubbles` is a string of bubbles going up from the sand.
 * - `hum` is the tune in the buoy's hum, while Kotako listens to it.
 * - `eating` is Kotako cracking a shell open.
 * - `phone` and `panel` are what Kotako writes on and looks things up on.
 */

export const BEDS = [
  "deep",
  "current",
  "surge",
  "shrimp",
  "fish",
  "whales",
  "bubbles",
  "hum",
  "eating",
  "phone",
  "panel",
] as const;

export type Bed = (typeof BEDS)[number];

export type Mix = Readonly<Record<Bed, number>>;

export const SILENCE: Mix = {
  bubbles: 0,
  current: 0,
  deep: 0,
  eating: 0,
  fish: 0,
  hum: 0,
  panel: 0,
  phone: 0,
  shrimp: 0,
  surge: 0,
  whales: 0,
};
