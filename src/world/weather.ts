import { HOUR, dayPhase } from "./clock.ts";
import { hashUnit } from "./random.ts";

/**
 * The state of the sea, which is the reef's weather: calm, murky, running
 * with a surge, or warm. It is a pure function of the time and the world's
 * seed, so nothing has to be stored or ticked. It holds for two hours, then
 * may change.
 */

export type Weather = "calm" | "murky" | "surge" | "warm";

export const WEATHER_SLOT_MS = 2 * HOUR;

/** The chance of each state of the sea, in the order they are tried. */
const CHANCES: readonly (readonly [Weather, number])[] = [
  ["surge", 0.16],
  ["warm", 0.16],
  ["murky", 0.22],
];

const HALF = 0.5;

const slotIndex = (at: number): number => Math.floor(at / WEATHER_SLOT_MS);

export const weatherAt = (at: number, seed: number): Weather => {
  const roll = hashUnit(seed, slotIndex(at));
  let threshold = 0;

  for (const [weather, chance] of CHANCES) {
    threshold += chance;

    if (roll < threshold) {
      // The water only warms while the sun is high. Judging that at the
      // middle of the slot keeps the sea the same for the whole slot.
      const middle = (slotIndex(at) + HALF) * WEATHER_SLOT_MS;
      const phase = dayPhase(middle);
      const sunIsHigh = phase === "midday" || phase === "afternoon";

      return weather === "warm" && !sunIsHigh ? "calm" : weather;
    }
  }

  return "calm";
};

/** The next moment the sea could change after `at`. */
export const nextWeatherChangeAt = (at: number): number =>
  (slotIndex(at) + 1) * WEATHER_SLOT_MS;
