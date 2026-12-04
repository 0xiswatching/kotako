import type { GiftFate, GiftKind } from "../../world/gifts.ts";
import { NOTE_MAX_LENGTH } from "../../world/gifts.ts";
import { PLACES } from "../../world/map.ts";
import type { GiftRefusal, KeptGift, OwnGift } from "../../world/pages.ts";

/** What a visitor is told when something cannot be left, and why. */
export const REFUSALS: Readonly<Record<GiftRefusal, string>> = {
  closed: "Pikku is not taking gifts at the moment.",
  empty: `A note needs something in it, and no more than ${NOTE_MAX_LENGTH} characters.`,
  full: "The island has all the gifts it can hold until Pikku finds a few. Try again later.",
  limit: "You have left all you can for today. Come back tomorrow.",
  person: "The check that you are a person did not pass. Try again.",
  picture: "That picture could not be used. Try another one.",
  unfit: "That is not something that can be left on the island.",
};

const FATES: Readonly<Record<GiftFate, string>> = {
  food: "It went back on the ferry. Notes and pictures only, never food.",
  gone: "Pikku had a look and let it go.",
  kept: "Pikku kept it.",
  lost: "The wind took it before Pikku could look.",
  unfit: "It could not be left on the island.",
};

export const nameOfKind = (kind: GiftKind): string =>
  kind === "note" ? "A note" : "A picture";

/** What has become of one of a visitor's own gifts, in a line. */
export const describeOwn = (gift: OwnGift): string => {
  if (gift.fate !== null || gift.place === null) {
    return FATES[gift.fate ?? "unfit"];
  }
  return `Waiting at ${PLACES[gift.place].name} for Pikku to come by.`;
};

/** Who left something Pikku kept, and where and when Pikku found it. */
export const describeKept = (gift: KeptGift): string =>
  `From ${gift.from}, found at ${PLACES[gift.place].name} on day ${gift.day}`;

/** How many gifts are waiting to be found, in a sentence. */
export const describeWaiting = (waiting: number): string => {
  if (waiting === 0) {
    return "Nothing is waiting on the island just now.";
  }
  return waiting === 1
    ? "One gift is waiting on the island for Pikku to find."
    : `${waiting} gifts are waiting on the island for Pikku to find.`;
};
