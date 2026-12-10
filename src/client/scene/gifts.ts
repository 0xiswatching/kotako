import type { GiftOnMap } from "../../world/gifts.ts";
import { DOORSTEP_PLACE, waitingIn } from "../../world/gifts.ts";
import { PLACES, PLACE_IDS } from "../../world/map.ts";

/** What is on the doorstep, in words, for anyone who cannot see it. */
export const describeDoorstep = (waiting: number): string =>
  `The doorstep at ${PLACES[DOORSTEP_PLACE].name}: ${waiting} waiting for Kotako to look in`;

/** What Kotako kept at a place, in words, for anyone who cannot see it. */
export const describeMarks = (place: string, kept: number): string =>
  `${place}: ${kept} that Kotako kept`;

/**
 * What visitors have left on the reef: a line for the doorstep if there
 * is anything on it, then one for each place with something Kotako kept.
 */
export const describeGifts = (gifts: readonly GiftOnMap[]): string[] => {
  const waiting = waitingIn(gifts);

  const kept = PLACE_IDS.map((id) => ({
    count: gifts.filter((gift) => gift.state === "kept" && gift.place === id)
      .length,
    id,
  })).filter((place) => place.count > 0);

  return [
    ...(waiting > 0 ? [describeDoorstep(waiting)] : []),
    ...kept.map((place) => describeMarks(PLACES[place.id].name, place.count)),
  ];
};
