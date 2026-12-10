import type { Send } from "../src/server/jobs/coin.ts";
import type { Json } from "../src/server/json.ts";
import { isList, isObject, isText, readJson } from "../src/server/json.ts";

/**
 * A pretend Solana, for the tests to ask in place of the real one. It
 * answers the few questions the reef asks about Kotako's coin, and about a
 * sending of SOL, in the forms the real one answers in, from a made-up coin
 * held by made-up wallets.
 * Nothing leaves the machine.
 */

/** What owns an ordinary wallet. */
export const SYSTEM = "11111111111111111111111111111111";

/** What owns a pool's holdings: a program, which is nobody. */
export const POOL_PROGRAM = "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA";

/** One account that holds some of the coin. */
export interface FakeAccount {
  /** The account's own address. */
  address: string;
  /** The wallet it belongs to. */
  wallet: string;
  /** How many coins are in it. */
  coins: number;
  /** What owns that wallet. Left out, it is a person's. */
  program?: string | null;
}

export interface FakeChain {
  /** Whether the coin has been made yet. */
  launched: boolean;
  /** How many coins there are in all. */
  supply: number;
  accounts: FakeAccount[];
  /** What the treasury has, in SOL, and in accounts of the coin. */
  sol: number;
  treasuryCoins: number[];
  /** Questions it is too busy to answer, by their names. */
  busy: string[];
  /** What a wallet has in lamports, by its address, where it is not `sol`. */
  lamports: Record<string, number>;
  /** The hash of the latest block, and how high the chain has got. */
  blockhash: string | null;
  height: number;
  /** Every transaction sent, as it was sent, oldest first. */
  sent: string[];
  /** Why a transaction that is sent is refused, if it is to be. */
  refusing: string | null;
  /** What has become of each transaction, by its signature. */
  statuses: Record<string, Json>;
}

export interface Question {
  method: string;
  params: Json[];
}

const DECIMALS = 6;
const LAMPORTS_A_SOL = 1_000_000_000;
const LARGEST = 20;

/** How many blocks a transaction is good for after the block it names. */
export const BLOCKS_GOOD_FOR = 150;

const amount = (coins: number) => ({
  amount: String(Math.round(coins * 10 ** DECIMALS)),
  decimals: DECIMALS,
  uiAmount: coins,
  uiAmountString: String(coins),
});

const valued = (value: Json): Json => ({
  context: { apiVersion: "4.5.0", slot: 1 },
  value,
});

/** The addresses a question about many accounts names. */
const namedIn = (params: Json[]): string[] => {
  const [addresses] = params;

  return isList(addresses) ? addresses.filter((one) => isText(one)) : [];
};

const answerTo = (chain: FakeChain, { method, params }: Question): Json => {
  switch (method) {
    case "getTokenLargestAccounts": {
      return valued(
        chain.accounts
          .toSorted((one, other) => other.coins - one.coins)
          .slice(0, LARGEST)
          .map(({ address, coins }) => ({ address, ...amount(coins) }))
      );
    }

    case "getTokenSupply": {
      return valued(amount(chain.supply));
    }

    case "getBalance": {
      const [wallet] = params;

      return valued(
        (isText(wallet) ? chain.lamports[wallet] : undefined) ??
          chain.sol * LAMPORTS_A_SOL
      );
    }

    case "getLatestBlockhash": {
      return valued({
        blockhash: chain.blockhash,
        lastValidBlockHeight: chain.height + BLOCKS_GOOD_FOR,
      });
    }

    case "getBlockHeight": {
      return chain.height;
    }

    case "getSignatureStatuses": {
      const [signatures] = params;

      return valued(
        isList(signatures)
          ? signatures.map((one) =>
              isText(one) ? (chain.statuses[one] ?? null) : null
            )
          : []
      );
    }

    case "sendTransaction": {
      const [wire] = params;
      chain.sent.push(isText(wire) ? wire : "");

      return "sent";
    }

    case "getTokenAccountsByOwner": {
      return valued(
        chain.treasuryCoins.map((coins, index) => ({
          account: {
            data: { parsed: { info: { tokenAmount: amount(coins) } } },
          },
          pubkey: `treasury-account-${index}`,
        }))
      );
    }

    default: {
      const [, options] = params;
      const parsed = isObject(options) && options.encoding === "jsonParsed";

      return valued(
        namedIn(params).map((address): Json => {
          if (parsed) {
            const held = chain.accounts.find((one) => one.address === address);

            return held
              ? {
                  data: {
                    parsed: {
                      info: {
                        owner: held.wallet,
                        tokenAmount: amount(held.coins),
                      },
                      type: "account",
                    },
                    program: "spl-token",
                  },
                  owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
                }
              : null;
          }

          const owned = chain.accounts.find((one) => one.wallet === address);

          return owned?.program === null
            ? null
            : { data: ["", "base64"], owner: owned?.program ?? SYSTEM };
        })
      );
    }
  }
};

export interface FakeSolana {
  /** The coin as it stands, to be changed between one asking and the next. */
  chain: FakeChain;
  /** Everything asked, oldest first. */
  asked: Question[];
  send: Send;
}

/** An answer as Solana sends one: with what was found, or with why not. */
const found = (result: Json): Response =>
  Response.json({ id: 1, jsonrpc: "2.0", result });

const refused = (code: number, message: string): Response =>
  Response.json({ error: { code, message }, id: 1, jsonrpc: "2.0" });

export const createFakeSolana = (
  chain: Partial<FakeChain> = {}
): FakeSolana => {
  const fake: FakeSolana = {
    asked: [],
    chain: {
      accounts: [],
      blockhash: "7Jwz6CkR4rYxw8gPRcVpCpXWyQSRPk9nzTUY3srAqfGw",
      busy: [],
      height: 1000,
      lamports: {},
      launched: true,
      refusing: null,
      sent: [],
      statuses: {},
      sol: 0,
      supply: 1_000_000_000,
      treasuryCoins: [],
      ...chain,
    },
    send: (_url, init) => {
      const question = readJson(String(init.body));

      const asked: Question = {
        method:
          isObject(question) && isText(question.method) ? question.method : "",
        params:
          isObject(question) && isList(question.params) ? question.params : [],
      };

      fake.asked.push(asked);

      if (fake.chain.busy.includes(asked.method)) {
        return Promise.resolve(
          refused(429, "Too many requests for a specific RPC call")
        );
      }

      if (asked.method === "sendTransaction" && fake.chain.refusing !== null) {
        return Promise.resolve(refused(-32_002, fake.chain.refusing));
      }

      const ofTheCoin =
        asked.method === "getTokenLargestAccounts" ||
        asked.method === "getTokenSupply";

      if (!fake.chain.launched && ofTheCoin) {
        return Promise.resolve(
          refused(-32_602, "Invalid param: could not find account")
        );
      }

      // Nor can anyone be asked what they hold of a coin that is not there.
      if (!fake.chain.launched && asked.method === "getTokenAccountsByOwner") {
        return Promise.resolve(
          refused(-32_602, "Invalid param: could not find mint")
        );
      }

      return Promise.resolve(found(answerTo(fake.chain, asked)));
    },
  };

  return fake;
};
