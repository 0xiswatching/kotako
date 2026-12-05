import type { GiftOnMap } from "../../world/gifts.ts";
import { PLACES, PLACE_IDS } from "../../world/map.ts";

/** What is at a place, in words, for anyone who cannot see it. */
export const describeMarks = (
  place: string,
  gifts: readonly GiftOnMap[]
): string => {
  const waiting = gifts.filter((gift) => gift.state === "waiting").length;
  const kept = gifts.length - waiting;

  const parts = [
    ...(waiting > 0 ? [`${waiting} waiting to be found`] : []),
    ...(kept > 0 ? [`${kept} that Pikku kept`] : []),
  ];

  return `${place}: ${parts.join(", ")}`;
};

/** What visitors have left on the island, a line for each place with any. */
export const describeGifts = (gifts: readonly GiftOnMap[]): string[] =>
  PLACE_IDS.map((id) => ({
    gifts: gifts.filter((gift) => gift.place === id),
    id,
  }))
    .filter((place) => place.gifts.length > 0)
    .map((place) => describeMarks(PLACES[place.id].name, place.gifts));
