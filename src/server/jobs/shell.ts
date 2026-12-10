import type { ShellsPage } from "../../world/pages.ts";
import { spendingDayStart } from "../budget.ts";
import { isList, isNumber, isObject, isText } from "../json.ts";
import type { Json } from "../json.ts";
import { walletFrom } from "../solana/keys.ts";
import type { Wallet } from "../solana/keys.ts";
import { moveSol, signFor } from "../solana/transaction.ts";
import type { Signed } from "../solana/transaction.ts";
import type { Rpc } from "./coin.ts";

/**
 * A shell back for a kept gift: a small, fixed amount of SOL, sent to the
 * address a visitor gave with what they left. This is the one place the
 * reef sends anything, so it is all rule and no judgement. The amount is
 * set by whoever runs the reef, so many may be sent in a day and no more,
 * and they come from a wallet of their own that holds only what may be
 * given away. Kotako's mind has no part in it and is told nothing of it:
 * what a visitor wrote can change neither how much is sent nor where.
 */

/** How often the reef looks at the shells it owes, in real milliseconds. */
export const SHELLS_EVERY_MS = 20_000;

/** How many times a shell is sent before it is given up on. */
export const SHELL_TRIES = 3;

/** How long a shell may be owed, in real milliseconds, before it lapses. */
export const SHELL_KEPT_MS = 24 * 60 * 60 * 1000;

/** How many lamports there are to one SOL. */
export const LAMPORTS_A_SOL = 1_000_000_000;

/**
 * The least a shell may be, in SOL. A wallet nothing has ever been sent to
 * is not there until something is, and Solana will not make one that holds
 * less than a small deposit, which is a little under this.
 */
export const SHELL_SOL_MIN = 0.001;

/**
 * What the wallet has to have left over after a shell is sent, in lamports:
 * what Solana charges for the sending, and the same small deposit for the
 * wallet itself, without which the sending is refused.
 */
export const LAMPORTS_KEPT = 1_000_000;

/**
 * How many blocks past its last a sending has to be before it is taken not
 * to have happened: about another minute. A sending that has not landed by
 * its last block never will, and this is room over that for a server that
 * is behind the rest.
 */
export const BLOCKS_OVER = 150;

export interface ShellSettings {
  /** How much a shell is, in SOL. */
  sol: number;
  /** How many shells may be owed in a day. */
  aDay: number;
  /** The secret of the wallet they are sent from. */
  secret: string;
}

/**
 * The settings for shells, or null on a reef that gives none: one with no
 * wallet to send from, no sensible number of shells, or an amount that is
 * not one or is too small to send.
 */
export const readShellSettings = (
  sol: string | undefined,
  aDay: string | undefined,
  secret: string | undefined
): ShellSettings | null => {
  const each = Number(sol ?? "");
  const most = Number(aDay ?? "");

  if (
    secret === undefined ||
    secret.trim() === "" ||
    !(each >= SHELL_SOL_MIN) ||
    !Number.isFinite(each) ||
    !Number.isInteger(most) ||
    most <= 0
  ) {
    return null;
  }

  return { aDay: most, secret: secret.trim(), sol: each };
};

/** An amount of SOL in lamports, which are what is counted and sent. */
export const lamportsOf = (sol: number): number =>
  Math.round(sol * LAMPORTS_A_SOL);

/** What shells are sent with: the wallet and the way to Solana. */
export interface Purse {
  wallet: Wallet;
  rpc: Rpc;
}

/**
 * The purse for some settings, or null if their secret is not one, which
 * is said where whoever runs the reef will see it.
 */
export const purseFor = async (
  settings: ShellSettings,
  rpc: Rpc
): Promise<Purse | null> => {
  const wallet = await walletFrom(settings.secret);

  if (wallet === null) {
    console.warn("The secret of the wallet shells are sent from is not one.");

    return null;
  }

  return { rpc, wallet };
};

/** What is under a name in something that may not be an object at all. */
const under = (value: Json | undefined, name: string): Json | undefined =>
  isObject(value) ? value[name] : undefined;

/** A shell signed and ready to send, or why none could be made ready. */
export type Prepared =
  | { ok: true; signed: Signed; lastValid: number }
  | { ok: false; why: string };

const notReady = (why: string): Prepared => ({ ok: false, why });

/**
 * Makes one shell ready to send to a wallet, and signs it. Nothing is sent
 * here. It is not made ready if the wallet it is sent from has not enough
 * in it to send it and keep what it has to: such a sending would only fail,
 * and cost a try.
 */
export const prepareShell = async (
  { rpc, wallet }: Purse,
  to: string,
  lamports: number
): Promise<Prepared> => {
  const [balance, latest] = await Promise.all([
    rpc("getBalance", [wallet.address]),
    rpc("getLatestBlockhash", [{ commitment: "confirmed" }]),
  ]);

  const held = under(balance, "value");

  if (!isNumber(held) || held < lamports + LAMPORTS_KEPT) {
    return notReady("The wallet shells are sent from has not enough in it.");
  }

  const blockhash = under(under(latest, "value"), "blockhash");
  const lastValid = under(under(latest, "value"), "lastValidBlockHeight");

  if (!isText(blockhash) || !isNumber(lastValid)) {
    return notReady("Solana gave no recent block to send it by.");
  }

  const signed = await signFor(
    wallet,
    [moveSol({ from: wallet.address, lamports: BigInt(lamports), to })],
    blockhash
  );

  return { lastValid, ok: true, signed };
};

/** Sends a shell that has been made ready. It throws if Solana refuses it. */
export const sendShell = async (rpc: Rpc, wire: string): Promise<void> => {
  await rpc("sendTransaction", [
    wire,
    { encoding: "base64", maxRetries: 5, preflightCommitment: "confirmed" },
  ]);
};

/**
 * What has become of a shell that was sent. It has landed once Solana has
 * it in a block most of the network has agreed on, and failed if it is in
 * one with an error. Until its last block has gone by it may still land.
 * After that it never will, and may be sent again without being sent twice.
 */
export type ShellFate = "landed" | "failed" | "waiting" | "expired";

/** What Solana knows of a sending by its name, or null if it knows nothing. */
const knownFate = async (
  rpc: Rpc,
  signature: string
): Promise<Exclude<ShellFate, "expired"> | null> => {
  const statuses = under(
    await rpc("getSignatureStatuses", [
      [signature],
      { searchTransactionHistory: true },
    ]),
    "value"
  );

  const status = isList(statuses) ? statuses[0] : null;

  if (!isObject(status)) {
    return null;
  }

  if ((status.err ?? null) !== null) {
    return "failed";
  }

  const agreed =
    status.confirmationStatus === "confirmed" ||
    status.confirmationStatus === "finalized";

  return agreed ? "landed" : "waiting";
};

/**
 * Saying that a sending never happened is what lets it be sent again, so
 * it is not said lightly. Solana is many servers, and one that is behind
 * the rest may not have heard of a sending that landed. So the sending has
 * to be unknown, then well past its last block, and then unknown still
 * when asked a second time.
 */
export const fateOfShell = async (
  rpc: Rpc,
  signature: string,
  lastValid: number
): Promise<ShellFate> => {
  const known = await knownFate(rpc, signature);

  if (known !== null) {
    return known;
  }

  const height = await rpc("getBlockHeight", [{ commitment: "confirmed" }]);

  if (!isNumber(height) || height <= lastValid + BLOCKS_OVER) {
    return "waiting";
  }

  return (await knownFate(rpc, signature)) ?? "expired";
};

/** One shell that landed, as it is kept. */
// A type alias, not an interface, so it fits the row type SQLite expects.
// oxlint-disable-next-line typescript/consistent-type-definitions
export type LandedRow = {
  signature: string;
  lamports: number;
  real_at: number;
};

/** How many shells have landed in all, and how many lamports they come to. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type LandedTotals = {
  shells: number;
  lamports: number;
};

/** How many of the shells that landed the ledger lists: the latest of them. */
export const SHELLS_SHOWN = 50;

/**
 * The reef's record of the shells it has sent, for anyone to read: each
 * that landed by the name it goes by on Solana, with how much it was and
 * the day its gift was kept. It says nothing of the gift or of who left it,
 * and gives the day and not the hour, so that the record itself does not
 * set a shell beside the gift it was for.
 */
export const ledgerOf = (
  landed: readonly LandedRow[],
  totals: LandedTotals
): ShellsPage => ({
  shells: landed.map((row) => ({
    day: spendingDayStart(row.real_at),
    signature: row.signature,
    sol: row.lamports / LAMPORTS_A_SOL,
  })),
  sol: totals.lamports / LAMPORTS_A_SOL,
  total: totals.shells,
});
