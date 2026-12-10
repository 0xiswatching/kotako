import type { Gesture } from "../../world/fish.ts";
import type { Untold } from "../fishes.ts";

/**
 * What the visiting fish did by Kotako. A fish is never saved, but what it
 * did by Kotako is, until Kotako has been told it, and the sea glass a
 * visitor leaves is counted, so that each leaves only a few a day.
 */

/** Something a fish did by Kotako. */
export interface Doing {
  /** The world time it was done. */
  at: number;
  /** The real time it was done. */
  realAt: number;
  kind: Gesture;
  /** The colour of the fish that did it. */
  hue: number;
  /** Who the fish's visitor is, as the server knows them. */
  who: string;
}

/** Writes down something a fish did by Kotako. */
export const noteDoing = (sql: SqlStorage, doing: Doing): void => {
  sql.exec(
    "INSERT INTO fish_doings (at, real_at, kind, hue, who) VALUES (?, ?, ?, ?, ?)",
    doing.at,
    doing.realAt,
    doing.kind,
    doing.hue,
    doing.who
  );
};

/** How many bits of sea glass someone has left since a moment, in real time. */
export const glassLeftBy = (
  sql: SqlStorage,
  who: string,
  since: number
): number =>
  sql
    .exec<{ count: number }>(
      "SELECT COUNT(*) AS count FROM fish_doings WHERE who = ? AND kind = 'glass' AND real_at >= ?",
      who,
      since
    )
    .one().count;

/**
 * What the fish did by Kotako since a moment in real time that Kotako has not
 * been told, of some kinds, oldest first. Anything from before then is too
 * long ago to be news.
 */
export const untoldDoings = (
  sql: SqlStorage,
  kinds: readonly Gesture[],
  since: number
): Untold[] =>
  sql
    .exec<{ id: number; kind: string; hue: number }>(
      `SELECT id, kind, hue FROM fish_doings
       WHERE told = 0 AND real_at >= ? AND kind IN (${kinds.map(() => "?").join(", ")})
       ORDER BY id`,
      since,
      ...kinds
    )
    .toArray()
    .map(({ hue, id, kind }) => ({ hue, id, kind }));

/** Marks what the fish did as told. */
export const markDoingsTold = (
  sql: SqlStorage,
  ids: readonly number[]
): void => {
  for (const id of ids) {
    sql.exec("UPDATE fish_doings SET told = 1 WHERE id = ?", id);
  }
};

/** Lets go of anything the fish did before a moment in real time. */
export const pruneDoings = (sql: SqlStorage, before: number): void => {
  sql.exec("DELETE FROM fish_doings WHERE real_at < ?", before);
};
