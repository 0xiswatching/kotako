import type { GiftFate, GiftKind } from "../../world/gifts.ts";
import { NOTE_MAX_LENGTH } from "../../world/gifts.ts";
import { PLACES } from "../../world/map.ts";
import type {
  GiftRefusal,
  KeptGift,
  OwnGift,
  OwnShell,
} from "../../world/pages.ts";

/** What a visitor is told when something cannot be left, and why. */
export const REFUSALS: Readonly<Record<GiftRefusal, string>> = {
  closed: "Kotako is not taking gifts at the moment.",
  empty: `A note needs something in it, and no more than ${NOTE_MAX_LENGTH} characters.`,
  full: "The doorstep is full until Kotako has been through it. Try again later.",
  limit: "Nothing more can be left from here for now. Try again in a day.",
  person: "The check that you are a person did not pass. Try again.",
  picture: "That picture could not be used. Try another one.",
  unfit: "That is not something that can be left on the reef.",
  wallet:
    "That is not the address of a wallet on Solana. Check it, or leave it out.",
};

/** How much more a note has room for, in a few words. */
export const describeRoom = (left: number): string =>
  left === 1 ? "1 character left" : `${left} characters left`;

/**
 * What stands in place of a visitor's own gifts when there are none to
 * list: that there are none, only once the reef has said so.
 */
export const NOTHING_OWN = {
  failed: "What you have left could not be looked up just now.",
  loading: "Looking\u2026",
  missing: "What you have left could not be looked up just now.",
  ready: "You have not left anything yet.",
} as const;

/** What a visitor is told once something of theirs is on the doorstep. */
export const describeArrival = ({ kind, place }: OwnGift): string => {
  const where = place === null ? "the reef" : PLACES[place].name;

  return `Your ${kind} is on the doorstep at ${where}. Kotako looks in when Kotako is next home and awake.`;
};

const FATES: Readonly<Record<GiftFate, string>> = {
  food: "It went back up to the surface. Notes and pictures only, never food.",
  gone: "Kotako had a look and let it go.",
  kept: "Kotako kept it.",
  lost: "The current took it before Kotako could look.",
  unfit: "It could not be left on the reef.",
};

export const nameOfKind = (kind: GiftKind): string =>
  kind === "note" ? "A note" : "A picture";

/** What has become of one of a visitor's own gifts, in a line. */
export const describeOwn = (gift: OwnGift): string => {
  if (gift.fate !== null || gift.place === null) {
    return FATES[gift.fate ?? "unfit"];
  }

  return `It went onto the doorstep at ${PLACES[gift.place].name}. Kotako has not looked at it yet.`;
};

const SOL = new Intl.NumberFormat("en-US", { maximumFractionDigits: 9 });

/** So much SOL, as it is written out. */
export const describeSol = (sol: number): string => `${SOL.format(sol)} SOL`;

/** Where the shell sent back for a kept gift has got to, in a line. */
export const describeShell = ({ sol, state }: OwnShell): string => {
  const shell = `A shell of ${describeSol(sol)}`;

  switch (state) {
    case "landed": {
      return `${shell} was sent to the address you gave.`;
    }

    case "sent": {
      return `${shell} is on its way to the address you gave.`;
    }

    case "failed": {
      return `${shell} could not be sent to the address you gave.`;
    }

    default: {
      return `${shell} will be sent to the address you gave.`;
    }
  }
};

/** Where anyone can look up a shell that was sent, by the name it goes by. */
export const shellAddress = (signature: string): string =>
  `https://solscan.io/tx/${signature}`;

/** Who left something Kotako kept, and where Kotako found it. */
export const describeKept = (gift: KeptGift): string =>
  `From ${gift.from}, found at ${PLACES[gift.place].name}`;

/** How many more things a visitor may leave today, in a few words. */
export const describeLeft = (left: number): string => {
  if (left === 0) {
    return "No more today";
  }

  return left === 1 ? "One more today" : `${left} more today`;
};

/** How many gifts are on the doorstep, in a sentence. */
export const describeWaiting = (waiting: number): string => {
  if (waiting === 0) {
    return "The doorstep is empty just now.";
  }

  return waiting === 1
    ? "One gift is on the doorstep, waiting for Kotako to look in."
    : `${waiting} gifts are on the doorstep, waiting for Kotako to look in.`;
};
