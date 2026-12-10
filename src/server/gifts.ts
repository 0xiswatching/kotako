import { Buffer } from "node:buffer";

import type { AdminGift, GiftState } from "../world/admin.ts";
import { dayIndex } from "../world/clock.ts";
import type { Creature } from "../world/creature.ts";
import { dayNumber } from "../world/creature.ts";
import type { GiftFate, GiftKind } from "../world/gifts.ts";
import { NO_NAME, PICTURE_TYPE, tidyName, tidyNote } from "../world/gifts.ts";
import type { PlaceId } from "../world/map.ts";
import type { KeptGift, OwnGift } from "../world/pages.ts";
import type { WorldEvent } from "../world/world.ts";

/**
 * How what visitors leave is told: to Kotako and anyone watching once Kotako
 * has come across it, and on the page that shows what Kotako has kept.
 */

// The rows below are type aliases, not interfaces, so that they fit the row
// type SQLite expects.

/** A gift Kotako has come across, with what the judge needs to see. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Found = {
  id: string;
  name: string;
  kind: GiftKind;
  note: string | null;
  picture: string | null;
  place: PlaceId;
};

/** A gift that has been judged, as it is told. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Opened = {
  id: string;
  name: string;
  kind: GiftKind;
  note: string | null;
  place: PlaceId;
  outcome: GiftFate;
  caption: string | null;
};

/** A gift Kotako has already been told of, by the name that was on it. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Earlier = {
  name: string;
  kind: GiftKind;
  outcome: GiftFate;
  told_at: number;
};

/** Something Kotako kept, as it is shown to anyone. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type KeptRow = {
  id: string;
  name: string;
  kind: GiftKind;
  note: string | null;
  caption: string | null;
  place: PlaceId;
  told_at: number;
};

/** How many lamports there are to one SOL. */
const LAMPORTS_A_SOL = 1_000_000_000;

/**
 * Where a shell has got to. It is owed until it is sent, and sent until
 * Solana says it has landed or failed. One that could not be sent in time
 * has lapsed.
 */
export type ShellStatus = "owed" | "sent" | "landed" | "failed" | "lapsed";

/** One visitor's own gifts, as that visitor is shown them. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type OwnRow = {
  id: string;
  kind: GiftKind;
  place: PlaceId | null;
  real_at: number;
  outcome: GiftFate | null;
  told_at: number | null;
  /** Where the shell sent back for it has got to, if one is owed. */
  shell: ShellStatus | null;
  lamports: number | null;
  signature: string | null;
};

/** A gift as an admin is shown it, whatever became of it. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type AdminRow = {
  id: string;
  name: string;
  kind: GiftKind;
  note: string | null;
  caption: string | null;
  picture: string | null;
  place: PlaceId | null;
  real_at: number;
  status: "waiting" | "judging" | "judged";
  outcome: GiftFate | null;
  found_at: number | null;
  told_at: number | null;
  removed_at: number | null;
};

/** Where in the bucket a gift's picture is kept. */
export const pictureKey = (id: string): string => `gifts/${id}.jpg`;

/** A picture as a model is shown it: all of it, in one address. */
export const pictureUrl = (
  bytes: Uint8Array,
  type: string = PICTURE_TYPE
): string => `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;

/**
 * What a gift is told as. A visitor's words were tidied when they were left,
 * and are tidied again here by the rules of today: whatever was left before
 * a rule was made is told by it all the same, and the marks a note is quoted
 * in are ones it cannot hold.
 */
const told = (opened: Opened): string => {
  const { kind, outcome } = opened;
  const name = tidyName(opened.name);

  switch (outcome) {
    case "kept": {
      return kind === "note"
        ? `Kotako found a note from ${name} on the doorstep and kept it. It says: “${tidyNote(opened.note ?? "") ?? ""}”`
        : `Kotako found a picture from ${name} on the doorstep and kept it. It shows: ${opened.caption ?? ""}`;
    }

    case "gone": {
      return `Kotako found a ${kind} from ${name} on the doorstep, had a look and let the current take it.`;
    }

    case "food": {
      return `Kotako found food from ${name} on the doorstep. The reef's rule is notes and pictures only, never food, so it went back up to the surface.`;
    }

    case "unfit": {
      return "Something was left on the doorstep for Kotako that was not fit to keep. It went back up to the surface.";
    }

    default: {
      return "Something was left on the doorstep for Kotako, but the current took it before Kotako could look.";
    }
  }
};

/** What became of the things Kotako is told the name on. */
const NAMED: ReadonlySet<GiftFate> = new Set(["kept", "gone", "food"]);

/**
 * Who a gift is from, as far as Kotako can tell: the name on it, whatever its
 * capitals. Null for one with no name on it, which could be from anybody.
 * There are no accounts, so two visitors who go by one name are one to Kotako.
 */
const giverOf = (name: string): string | null => {
  const giver = name.normalize("NFKC").toLowerCase();

  return giver === "" || giver === NO_NAME ? null : giver;
};

/** What one name has left before, and the last of it. */
export interface Before {
  count: number;
  last: Earlier;
}

/** Adds a gift Kotako has been told of to what its name has left. */
const noted = (known: Map<string, Before>, gift: Earlier): void => {
  const giver = giverOf(gift.name);

  if (giver !== null && NAMED.has(gift.outcome)) {
    known.set(giver, {
      count: (known.get(giver)?.count ?? 0) + 1,
      last: gift,
    });
  }
};

/** What a gift from before was, and what became of it, in a few words. */
const whatOf = ({ kind, outcome }: Earlier): string => {
  if (outcome === "food") {
    return "food, which went back up to the surface";
  }

  return outcome === "kept"
    ? `a ${kind} Kotako kept`
    : `a ${kind} Kotako let go`;
};

/** How long ago something was, in days as Kotako counts them. */
const whenOf = (then: number, at: number): string => {
  const days = dayIndex(at) - dayIndex(then);

  if (days <= 0) {
    return "earlier today";
  }

  return days === 1 ? "yesterday" : `${days} days ago`;
};

/**
 * What Kotako alone is told when the name on a gift is one Kotako has seen on
 * a gift before. It is what happened and no more: what Kotako makes of it is
 * Kotako's own.
 */
const again = (name: string, { count, last }: Before, at: number): string => {
  const then = `${whatOf(last)}, ${whenOf(last.told_at, at)}`;

  return count === 1
    ? `${name} has left Kotako one thing before this: ${then}.`
    : `${name} has left Kotako ${count} things before this. The last was ${then}.`;
};

/**
 * What Kotako is told, and viewers are shown, once a gift has been looked at.
 * Only something Kotako kept is told in its own words, or in the judge's.
 * What its name has left before is told to Kotako and to nobody else.
 */
export const newsOfGift = (
  opened: Opened,
  at: number,
  before: Before | null = null
): WorldEvent => {
  const news: WorldEvent = { at, kind: "gift", text: told(opened) };

  if (before !== null && NAMED.has(opened.outcome)) {
    news.aside = again(tidyName(opened.name), before, at);
  }

  return news;
};

/**
 * The news of every gift that has been looked at and not yet told, in the
 * order given. `earlier` is everything Kotako has been told of before, oldest
 * first. Two things from one name in the same lot count one after the other.
 */
export const newsOfGifts = (
  over: readonly Opened[],
  earlier: readonly Earlier[],
  at: number
): { id: string; news: WorldEvent }[] => {
  const known = new Map<string, Before>();

  for (const gift of earlier) {
    noted(known, gift);
  }

  return over.map((opened) => {
    const giver = giverOf(opened.name);
    const before = giver === null ? null : (known.get(giver) ?? null);
    const news = newsOfGift(opened, at, before);
    noted(known, { ...opened, told_at: at });

    return { id: opened.id, news };
  });
};

export const keptView = (row: KeptRow, creature: Creature): KeptGift => ({
  at: row.told_at,
  caption: row.kind === "picture" ? row.caption : null,
  day: dayNumber(creature, row.told_at),
  from: row.name,
  id: row.id,
  kind: row.kind,
  note: row.kind === "note" ? row.note : null,
  place: row.place,
});

/**
 * Where a gift has got to. One that was turned away at the door was never
 * found, which is what tells it from one the judge found unfit.
 */
const stateOf = (row: AdminRow): GiftState => {
  if (row.removed_at !== null) {
    return "removed";
  }

  if (row.status !== "judged") {
    return row.status;
  }

  return row.found_at === null ? "refused" : (row.outcome ?? "lost");
};

export const adminView = (row: AdminRow): AdminGift => ({
  caption: row.caption,
  from: row.name,
  id: row.id,
  kind: row.kind,
  leftAt: row.real_at,
  note: row.note,
  pictured: row.picture !== null,
  place: row.place,
  shown:
    row.removed_at === null && row.outcome === "kept" && row.told_at !== null,
  state: stateOf(row),
});

/**
 * News with what was told of a gift taken out of it. News of a gift is the
 * same line wherever it is kept, so it is found by what it says and when.
 */
export const withoutNews = (
  inbox: readonly WorldEvent[],
  gone: readonly WorldEvent[]
): WorldEvent[] =>
  inbox.filter(
    (event) =>
      !gone.some(
        (news) =>
          news.at === event.at &&
          news.kind === event.kind &&
          news.text === event.text
      )
  );

/** What became of it is kept back until Kotako and the viewers have been told. */
export const ownView = (row: OwnRow): OwnGift => {
  const gift: OwnGift = {
    fate: row.told_at === null ? null : row.outcome,
    id: row.id,
    kind: row.kind,
    leftAt: row.real_at,
    place: row.place,
  };

  // A shell says the gift was kept, so it waits for the same telling. One
  // that lapsed before it could be sent is as good as none.
  if (
    row.told_at === null ||
    row.shell === null ||
    row.shell === "lapsed" ||
    row.lamports === null
  ) {
    return gift;
  }

  return {
    ...gift,
    shell: {
      signature: row.signature,
      sol: row.lamports / LAMPORTS_A_SOL,
      state: row.shell,
    },
  };
};
