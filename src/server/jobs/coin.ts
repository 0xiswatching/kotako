import type {
  CoinHolder,
  CoinOnReef,
  CoinShell,
  CoinTreasury,
} from "../../world/viewer.ts";
import type { Json, JsonObject } from "../json.ts";
import { isList, isNumber, isObject, isText, readJson } from "../json.ts";

/**
 * Kotako's coin, as the reef reads it from Solana: who holds the most of it,
 * and what is in the treasury. All of it is public, and reading it needs no
 * key and no wallet. Nothing here sends anything, and none of it is told to
 * Kotako: the picture is drawn from it, with a fish to a holder.
 */

/** How often the coin is read, in real milliseconds. */
export const COIN_EVERY_MS = 5 * 60 * 1000;

/**
 * How much more of all the coin a holder has to have than it had at the
 * last reading for that to count as a whale's buying: half of one percent.
 */
export const WHALE_SHARE = 0.005;

/** How many of the largest accounts Solana gives, which is all it will. */
const LARGEST = 20;

/** How much of an address is kept to tell a holder by. */
const ID_LENGTH = 8;

/** What owns an ordinary wallet, and nothing that is a pool or a program. */
const SYSTEM_PROGRAM = "11111111111111111111111111111111";

const LAMPORTS_A_SOL = 1_000_000_000;
const TEN = 10;

/** An address on Solana: 32 bytes, written in base 58. */
const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/u;

export interface CoinSettings {
  /** The coin's mint. */
  mint: string;
  /** The wallet whose holdings are the treasury, if one is named. */
  treasury: string | null;
  /** Where Solana is asked. */
  rpcUrl: string;
}

/**
 * The settings for the coin, or null on a reef with none: one whose mint is
 * not set, or is not an address.
 */
export const readCoinSettings = (
  mint: string | undefined,
  treasury: string | undefined,
  rpcUrl: string | undefined
): CoinSettings | null => {
  if (
    mint === undefined ||
    !ADDRESS.test(mint) ||
    rpcUrl === undefined ||
    !URL.canParse(rpcUrl)
  ) {
    return null;
  }

  return {
    mint,
    rpcUrl,
    treasury:
      treasury !== undefined && ADDRESS.test(treasury) ? treasury : null,
  };
};

/** Asks Solana one thing, and gives back its answer or throws. */
export type Rpc = (method: string, params: Json[]) => Promise<Json>;

/** How Solana is reached. Tests give their own. */
export type Send = (url: string, init: RequestInit) => Promise<Response>;

/** How long one question may take. */
const ASK_LIMIT_MS = 15_000;

export const createRpc =
  (url: string, send: Send = fetch): Rpc =>
  async (method, params) => {
    const response = await send(url, {
      body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
      headers: { "content-type": "application/json" },
      method: "POST",
      signal: AbortSignal.timeout(ASK_LIMIT_MS),
    });

    const answer = readJson(await response.text());

    if (!isObject(answer)) {
      throw new Error(`${method}: Solana answered ${response.status}.`);
    }

    if (isObject(answer.error)) {
      const { message } = answer.error;

      throw new Error(
        `${method}: ${isText(message) ? message : "refused, with no reason."}`
      );
    }

    return answer.result ?? null;
  };

/** The list an answer holds under `value`, or none. */
const valuesOf = (answer: Json): Json[] =>
  isObject(answer) && isList(answer.value) ? answer.value : [];

/** An amount of a coin as Solana writes it, as a plain number of coins. */
const amountOf = (held: Json | undefined): number => {
  if (!isObject(held) || !isText(held.amount) || !isNumber(held.decimals)) {
    return 0;
  }

  return Number(held.amount) / TEN ** held.decimals;
};

/** What is under a name in something that may not be an object at all. */
const under = (value: Json | undefined, name: string): Json | undefined =>
  isObject(value) ? value[name] : undefined;

/** What a parsed account says of itself: its `data.parsed.info`. */
const infoOf = (account: Json | undefined): JsonObject | null => {
  const info = under(under(under(account, "data"), "parsed"), "info");

  return isObject(info) ? info : null;
};

/** One of the largest accounts of the coin, with whose it is. */
interface Held {
  wallet: string;
  amount: number;
}

/**
 * The largest holders that are ordinary wallets, biggest first, each with
 * its share of all the coin there is. An account that a pool or a program
 * holds is left out: the pool a coin is traded in is always among the
 * largest, and it is nobody. A wallet with more than one account is counted
 * once.
 */
export const readHolders = async (
  rpc: Rpc,
  mint: string
): Promise<CoinHolder[]> => {
  const [largest, supply] = await Promise.all([
    rpc("getTokenLargestAccounts", [mint]),
    rpc("getTokenSupply", [mint]),
  ]);

  const accounts = valuesOf(largest).flatMap((account) =>
    isObject(account) && isText(account.address) ? [account.address] : []
  );

  const total = amountOf(under(supply, "value"));

  if (accounts.length === 0 || total <= 0) {
    return [];
  }

  const parsed = valuesOf(
    await rpc("getMultipleAccounts", [accounts, { encoding: "jsonParsed" }])
  );

  const held = parsed.flatMap((account): Held[] => {
    const info = infoOf(account);

    return info !== null && isText(info.owner)
      ? [{ amount: amountOf(info.tokenAmount), wallet: info.owner }]
      : [];
  });

  const wallets = [...new Set(held.map(({ wallet }) => wallet))];

  // Whatever owns a holder says what it is: a person's wallet is owned by
  // the system itself, and a pool's by the program that runs the pool.
  const owners = valuesOf(
    await rpc("getMultipleAccounts", [
      wallets,
      { dataSlice: { length: 0, offset: 0 }, encoding: "base64" },
    ])
  );

  const people = new Set(
    wallets.filter(
      (_wallet, index) => under(owners[index], "owner") === SYSTEM_PROGRAM
    )
  );

  const sums = new Map<string, number>();

  for (const { amount, wallet } of held) {
    if (people.has(wallet)) {
      sums.set(wallet, (sums.get(wallet) ?? 0) + amount);
    }
  }

  return [...sums]
    .map(([wallet, amount]) => ({
      id: wallet.slice(0, ID_LENGTH),
      share: amount / total,
    }))
    .toSorted((one, other) => other.share - one.share);
};

/**
 * How much of the coin a wallet holds, in every account it has of it, or
 * null if that cannot be read. A coin that is not launched yet has no mint
 * to ask after, and its treasury may have SOL in it all the same.
 */
const coinsHeldBy = async (
  rpc: Rpc,
  wallet: string,
  mint: string
): Promise<number | null> => {
  try {
    const accounts = await rpc("getTokenAccountsByOwner", [
      wallet,
      { mint },
      { encoding: "jsonParsed" },
    ]);

    let coins = 0;

    for (const account of valuesOf(accounts)) {
      coins += amountOf(infoOf(under(account, "account"))?.tokenAmount);
    }

    return coins;
  } catch {
    return null;
  }
};

/** What the treasury's wallet holds: its SOL, and Kotako's own coin. */
export const readTreasury = async (
  rpc: Rpc,
  treasury: string,
  mint: string
): Promise<CoinTreasury> => {
  const [balance, coins] = await Promise.all([
    rpc("getBalance", [treasury]),
    coinsHeldBy(rpc, treasury, mint),
  ]);

  const lamports = under(balance, "value");

  return { coins, sol: isNumber(lamports) ? lamports / LAMPORTS_A_SOL : 0 };
};

/**
 * Whether one of the holders has taken a good deal more since the last
 * reading. A holder that was not among the largest then is taken to have
 * held as much as the smallest of them did, when the list was full: it was
 * just under it, and has not come from nothing.
 */
export const hasWhaleBought = (
  before: readonly CoinHolder[],
  after: readonly CoinHolder[]
): boolean => {
  const had = new Map(before.map(({ id, share }) => [id, share]));

  const unseen =
    before.length >= LARGEST
      ? Math.min(...before.map(({ share }) => share))
      : 0;

  return after.some(
    ({ id, share }) => share - (had.get(id) ?? unseen) >= WHALE_SHARE
  );
};

/** What a reading came to, and what went wrong with either half of it. */
export interface CoinLook {
  coin: CoinOnReef;
  problems: string[];
}

const reasonFor = (cause: unknown): string =>
  cause instanceof Error ? cause.message : String(cause);

/**
 * Reads the coin once. Each half is read apart from the other, and one that
 * cannot be read is kept as it last was: a coin that is not launched yet
 * has no holders to give, and a busy server may refuse one question and
 * answer the other. What the reef sends back for a kept gift is not read
 * from Solana: it is the reef's own rule, handed in to be shown with the rest.
 */
export const lookAtCoin = async (
  settings: CoinSettings,
  rpc: Rpc,
  last: CoinOnReef | null,
  at: number,
  shell: CoinShell | null = null
): Promise<CoinLook> => {
  const [holders, treasury] = await Promise.allSettled([
    readHolders(rpc, settings.mint),
    settings.treasury === null
      ? Promise.resolve(null)
      : readTreasury(rpc, settings.treasury, settings.mint),
  ]);

  const problems: string[] = [];

  for (const half of [holders, treasury]) {
    if (half.status === "rejected") {
      problems.push(reasonFor(half.reason));
    }
  }

  const before = last?.holders ?? null;
  const now = holders.status === "fulfilled" ? holders.value : before;

  const bought =
    holders.status === "fulfilled" &&
    before !== null &&
    hasWhaleBought(before, holders.value);

  return {
    coin: {
      holders: now ?? [],
      mint: settings.mint,
      shell,
      treasury:
        treasury.status === "fulfilled"
          ? treasury.value
          : (last?.treasury ?? null),
      treasuryAddress: settings.treasury,
      whaleAt: bought ? at : (last?.whaleAt ?? null),
    },
    problems,
  };
};
