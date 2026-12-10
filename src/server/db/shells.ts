import type { ShellStatus } from "../gifts.ts";
import type { LandedRow, LandedTotals } from "../jobs/shell.ts";

/**
 * The shells the reef owes and has sent: one at the most for a kept gift,
 * to the address its visitor gave. A row is all that is kept of the
 * address, which is on Solana for anyone to read once a shell has landed.
 */

// oxlint-disable-next-line typescript/consistent-type-definitions
export type ShellRow = {
  gift: string;
  wallet: string;
  lamports: number;
  status: ShellStatus;
  real_at: number;
  tries: number;
  signature: string | null;
  last_valid: number | null;
  error: string | null;
};

const COLUMNS =
  "gift, wallet, lamports, status, real_at, tries, signature, last_valid, error";

/** The address a visitor gave with a gift, if they gave one. */
export const walletOfGift = (sql: SqlStorage, gift: string): string | null =>
  sql
    .exec<{ wallet: string | null }>(
      "SELECT wallet FROM gifts WHERE id = ?",
      gift
    )
    .toArray()[0]?.wallet ?? null;

/**
 * Forgets the address given with a gift, once the gift has been looked at
 * for the last time, whatever became of it: from then on the address is
 * kept only with a shell, if one is owed. A gift still to be looked at
 * again keeps it until then.
 */
export const forgetWallet = (sql: SqlStorage, gift: string): void => {
  sql.exec(
    `UPDATE gifts SET wallet = NULL
     WHERE id = ? AND status NOT IN ('waiting', 'judging')`,
    gift
  );
};

export interface Owed {
  gift: string;
  wallet: string;
  /** How much it is, in lamports. */
  lamports: number;
  realAt: number;
  /** When the day shells are counted over began, in real time. */
  dayStart: number;
  /** How many shells may be owed in that day. */
  aDay: number;
}

/**
 * Notes that a shell is owed for a gift, if the day has one left and the
 * address has not had one today. It says whether it did.
 */
export const oweShell = (sql: SqlStorage, owed: Owed): boolean =>
  sql.exec(
    `INSERT INTO shells (gift, wallet, lamports, status, real_at)
     SELECT ?, ?, ?, 'owed', ?
     WHERE (SELECT COUNT(*) FROM shells WHERE real_at >= ?) < ?
       AND NOT EXISTS (
         SELECT 1 FROM shells WHERE wallet = ? AND real_at >= ?
       )
     ON CONFLICT (gift) DO NOTHING`,
    owed.gift,
    owed.wallet,
    owed.lamports,
    owed.realAt,
    owed.dayStart,
    owed.aDay,
    owed.wallet,
    owed.dayStart
  ).rowsWritten > 0;

/**
 * The shell to see to next: one that has been sent and not heard of since,
 * if there is one, and otherwise the one that has been owed longest. Only
 * one is ever on its way at a time.
 */
export const nextShell = (sql: SqlStorage): ShellRow | null =>
  sql
    .exec<ShellRow>(
      `SELECT ${COLUMNS} FROM shells WHERE status IN ('sent', 'owed')
       ORDER BY status = 'sent' DESC, real_at, rowid LIMIT 1`
    )
    .toArray()[0] ?? null;

export interface Sending {
  signature: string;
  lastValid: number;
}

/**
 * Notes that a shell is about to be sent, and by what name it will go. It
 * is written down before anything is sent, so that a shell is never sent
 * without the reef knowing what to look for afterwards.
 */
export const markShellSent = (
  sql: SqlStorage,
  gift: string,
  sending: Sending
): void => {
  sql.exec(
    `UPDATE shells
     SET status = 'sent', signature = ?, last_valid = ?, tries = tries + 1,
         error = NULL
     WHERE gift = ?`,
    sending.signature,
    sending.lastValid,
    gift
  );
};

/** Notes what went wrong with a shell, without changing where it has got to. */
export const noteShellTrouble = (
  sql: SqlStorage,
  gift: string,
  error: string
): void => {
  sql.exec("UPDATE shells SET error = ? WHERE gift = ?", error, gift);
};

/** Notes that a shell landed, or that it failed for good. */
export const endShell = (
  sql: SqlStorage,
  gift: string,
  status: "landed" | "failed"
): void => {
  sql.exec("UPDATE shells SET status = ? WHERE gift = ?", status, gift);
};

/**
 * Takes back a shell whose sending never landed and now never will. It is
 * owed again, to be sent afresh, unless its tries are spent: then it has
 * failed.
 */
export const takeBackShell = (
  sql: SqlStorage,
  gift: string,
  tries: number
): void => {
  sql.exec(
    `UPDATE shells
     SET status = CASE WHEN tries >= ? THEN 'failed' ELSE 'owed' END,
         signature = CASE WHEN tries >= ? THEN signature ELSE NULL END,
         last_valid = NULL
     WHERE gift = ?`,
    tries,
    tries,
    gift
  );
};

/** Lets lapse every shell that has been owed since before a time. */
export const lapseShells = (sql: SqlStorage, before: number): void => {
  sql.exec(
    "UPDATE shells SET status = 'lapsed' WHERE status = 'owed' AND real_at < ?",
    before
  );
};

/**
 * The latest shells that landed, newest first. Nothing of the gift a shell
 * was for is read, nor the address it went to: the ledger is of what was
 * sent, and each is on Solana by its name for anyone who wants the rest.
 */
export const landedShells = (sql: SqlStorage, most: number): LandedRow[] =>
  sql
    .exec<LandedRow>(
      `SELECT signature, lamports, real_at FROM shells
       WHERE status = 'landed' AND signature IS NOT NULL
       ORDER BY real_at DESC, rowid DESC LIMIT ?`,
      most
    )
    .toArray();

/** How many shells have landed in all, and how many lamports they come to. */
export const landedTotals = (sql: SqlStorage): LandedTotals =>
  sql
    .exec<LandedTotals>(
      `SELECT COUNT(*) AS shells, COALESCE(SUM(lamports), 0) AS lamports
       FROM shells WHERE status = 'landed' AND signature IS NOT NULL`
    )
    .one();
