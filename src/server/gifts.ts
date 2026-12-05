import { Buffer } from "node:buffer";

import type { AdminGift, GiftState } from "../world/admin.ts";
import type { Creature } from "../world/creature.ts";
import { dayNumber } from "../world/creature.ts";
import type { GiftFate, GiftKind } from "../world/gifts.ts";
import { PICTURE_TYPE } from "../world/gifts.ts";
import type { PlaceId } from "../world/map.ts";
import { PLACES } from "../world/map.ts";
import type { KeptGift, OwnGift } from "../world/pages.ts";
import type { WorldEvent } from "../world/world.ts";

/**
 * How what visitors leave is told: to Pikku and anyone watching once Pikku
 * has come across it, and on the page that shows what Pikku has kept.
 */

// The rows below are type aliases, not interfaces, so that they fit the row
// type SQLite expects.

/** A gift Pikku has come across, with what the judge needs to see. */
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

/** Something Pikku kept, as it is shown to anyone. */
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

/** One visitor's own gifts, as that visitor is shown them. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type OwnRow = {
  id: string;
  kind: GiftKind;
  place: PlaceId | null;
  real_at: number;
  outcome: GiftFate | null;
  told_at: number | null;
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

const told = (opened: Opened): string => {
  const { kind, name, outcome } = opened;
  const place = PLACES[opened.place].name;

  switch (outcome) {
    case "kept": {
      return kind === "note"
        ? `Pikku found a note from ${name} at ${place} and kept it. It says: “${opened.note ?? ""}”`
        : `Pikku found a picture from ${name} at ${place} and kept it. It shows: ${opened.caption ?? ""}`;
    }

    case "gone": {
      return `Pikku found a ${kind} from ${name} at ${place}, had a look and let the wind take it.`;
    }

    case "food": {
      return `Pikku found food from ${name} at ${place}. The island's rule is notes and pictures only, never food, so it went back on the ferry.`;
    }

    case "unfit": {
      return `Something was left for Pikku at ${place} that was not fit to keep. The tide took it.`;
    }

    default: {
      return `Something was left for Pikku at ${place}, but the wind took it before Pikku could look.`;
    }
  }
};

/**
 * What Pikku is told, and viewers are shown, once a gift has been looked at.
 * Only something Pikku kept is told in its own words, or in the judge's.
 */
export const newsOfGift = (opened: Opened, at: number): WorldEvent => ({
  at,
  kind: "gift",
  text: told(opened),
});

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

/** What became of it is kept back until Pikku and the viewers have been told. */
export const ownView = (row: OwnRow): OwnGift => ({
  fate: row.told_at === null ? null : row.outcome,
  id: row.id,
  kind: row.kind,
  leftAt: row.real_at,
  place: row.place,
});
