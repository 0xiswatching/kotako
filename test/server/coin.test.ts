import { describe, expect, it } from "bun:test";

import {
  WHALE_SHARE,
  createRpc,
  hasWhaleBought,
  lookAtCoin,
  readCoinSettings,
  readHolders,
  readTreasury,
} from "../../src/server/jobs/coin.ts";
import type { Rpc, Send } from "../../src/server/jobs/coin.ts";
import type { Json } from "../../src/server/json.ts";
import type { CoinOnReef } from "../../src/world/viewer.ts";
import { POOL_PROGRAM, createFakeSolana } from "../fake-solana-rpc.ts";
import type { FakeAccount } from "../fake-solana-rpc.ts";

const MINT = "82sxdXNCc8dN7xeUNLxbbeNMnAg2NRi57oVxPEjspump";
const TREASURY = "Amd35u2od7rTkDELabxAZY6uiXHV2BmffPG2WVyhtako";
const URL_OF_IT = "https://solana.test/";

const SETTINGS = { mint: MINT, rpcUrl: URL_OF_IT, treasury: TREASURY };

/** A wallet's account of the coin, with so many millions in it. */
const holding = (wallet: string, millions: number): FakeAccount => ({
  address: `account-of-${wallet}`,
  coins: millions * 1_000_000,
  wallet,
});

/** A coin a pool holds a fifth of, with three people after it. */
const COIN = [
  { ...holding("PoolPoolPool", 200), program: POOL_PROGRAM },
  holding("AnnaAnnaAnna", 30),
  holding("BenBenBenBen", 50),
  holding("CalCalCalCal", 10),
];

/** A way to Solana that answers with whatever it is given. */
const answering =
  (body: string, status = 200): Send =>
  () =>
    Promise.resolve(new Response(body, { status }));

/** A Solana whose answers about the coin are not in the form expected. */
const garbled: Rpc = async (method): Promise<Json> => {
  await Promise.resolve();

  if (method === "getTokenLargestAccounts") {
    return { value: [{ address: "an-account" }, "not an account", {}] };
  }

  if (method === "getTokenSupply") {
    return { value: { amount: "1000000", decimals: 6 } };
  }

  return { value: [{ data: "not parsed" }, null] };
};

/** One that knows nothing of the wallet it is asked about. */
const blank: Rpc = async () => {
  await Promise.resolve();

  return { value: [{ account: "not an account" }] };
};

describe("the settings for Kotako's coin", () => {
  it("are the mint, the treasury and where Solana is asked", () => {
    expect(readCoinSettings(MINT, TREASURY, URL_OF_IT)).toStrictEqual(SETTINGS);
  });

  it("are none on a reef with no mint, or with one that is not an address", () => {
    expect(readCoinSettings("", TREASURY, URL_OF_IT)).toBeNull();
    expect(readCoinSettings(undefined, TREASURY, URL_OF_IT)).toBeNull();
    expect(readCoinSettings("not an address", TREASURY, URL_OF_IT)).toBeNull();
  });

  it("are none with nowhere to ask Solana", () => {
    expect(readCoinSettings(MINT, TREASURY, undefined)).toBeNull();
    expect(readCoinSettings(MINT, TREASURY, "nowhere")).toBeNull();
  });

  it("do without a treasury that is not set, or is not an address", () => {
    expect(readCoinSettings(MINT, undefined, URL_OF_IT)?.treasury).toBeNull();
    expect(readCoinSettings(MINT, "0", URL_OF_IT)?.treasury).toBeNull();
  });
});

describe("asking Solana one thing", () => {
  it("sends the question as Solana takes it, and gives back the answer", async () => {
    const solana = createFakeSolana({ supply: 5 });
    const rpc = createRpc(URL_OF_IT, solana.send);
    const answer = await rpc("getTokenSupply", [MINT]);

    expect(answer).toMatchObject({ value: { amount: "5000000", decimals: 6 } });
    expect(solana.asked).toStrictEqual([
      { method: "getTokenSupply", params: [MINT] },
    ]);
  });

  it("throws what Solana gave as its reason for refusing", async () => {
    const solana = createFakeSolana({ busy: ["getBalance"] });
    const rpc = createRpc(URL_OF_IT, solana.send);

    await expect(rpc("getBalance", [TREASURY])).rejects.toThrow(
      "getBalance: Too many requests for a specific RPC call"
    );
  });

  it("throws for a refusal with no reason, and for an answer that is not one", async () => {
    const unexplained = createRpc(URL_OF_IT, answering('{"error":{}}'));
    const down = createRpc(URL_OF_IT, answering("Bad gateway", 502));

    await expect(unexplained("getBalance", [])).rejects.toThrow(
      "getBalance: refused, with no reason."
    );
    await expect(down("getBalance", [])).rejects.toThrow(
      "getBalance: Solana answered 502."
    );
  });

  it("gives nothing for an answer with nothing in it", async () => {
    const rpc = createRpc(URL_OF_IT, answering("{}"));

    expect(await rpc("getBalance", [])).toBeNull();
  });
});

describe("who holds Kotako's coin", () => {
  it("is its largest holders that are people, biggest first, each with its share", async () => {
    const solana = createFakeSolana({ accounts: COIN });
    const holders = await readHolders(createRpc(URL_OF_IT, solana.send), MINT);

    expect(holders).toStrictEqual([
      { id: "BenBenBe", share: 0.05 },
      { id: "AnnaAnna", share: 0.03 },
      { id: "CalCalCa", share: 0.01 },
    ]);
  });

  it("counts a wallet with two accounts once, and leaves out one that is not there at all", async () => {
    const solana = createFakeSolana({
      accounts: [
        holding("AnnaAnnaAnna", 30),
        { ...holding("AnnaAnnaAnna", 15), address: "her-other-account" },
        { ...holding("GoneGoneGone", 40), program: null },
      ],
    });

    const holders = await readHolders(createRpc(URL_OF_IT, solana.send), MINT);

    expect(holders).toStrictEqual([{ id: "AnnaAnna", share: 0.045 }]);
  });

  it("is nobody for a coin nobody holds, or of which there is none", async () => {
    const empty = createFakeSolana();
    const none = createFakeSolana({ accounts: COIN, supply: 0 });

    expect(
      await readHolders(createRpc(URL_OF_IT, empty.send), MINT)
    ).toStrictEqual([]);
    expect(
      await readHolders(createRpc(URL_OF_IT, none.send), MINT)
    ).toStrictEqual([]);
    expect(empty.asked.map(({ method }) => method)).not.toContain(
      "getMultipleAccounts"
    );
  });

  it("takes no notice of what is not in the form it expects", async () => {
    expect(await readHolders(garbled, MINT)).toStrictEqual([]);
  });

  it("cannot be read before the coin is launched", async () => {
    const solana = createFakeSolana({ launched: false });

    await expect(
      readHolders(createRpc(URL_OF_IT, solana.send), MINT)
    ).rejects.toThrow("could not find account");
  });
});

describe("what the treasury holds", () => {
  it("is its SOL, and all of Kotako's coin in every account it has of it", async () => {
    const solana = createFakeSolana({ sol: 2.5, treasuryCoins: [1000, 250] });
    const rpc = createRpc(URL_OF_IT, solana.send);

    expect(await readTreasury(rpc, TREASURY, MINT)).toStrictEqual({
      coins: 1250,
      sol: 2.5,
    });
  });

  it("is its SOL alone before the coin is launched, when there is no coin to hold", async () => {
    const solana = createFakeSolana({ launched: false, sol: 0.75 });
    const rpc = createRpc(URL_OF_IT, solana.send);

    expect(await readTreasury(rpc, TREASURY, MINT)).toStrictEqual({
      coins: null,
      sol: 0.75,
    });
  });

  it("is nothing for a wallet nothing is known of", async () => {
    expect(await readTreasury(blank, TREASURY, MINT)).toStrictEqual({
      coins: 0,
      sol: 0,
    });
  });
});

describe("whether a whale has bought", () => {
  const BEFORE = [
    { id: "ben", share: 0.05 },
    { id: "anna", share: 0.03 },
  ];

  it("is so when a holder has a good deal more than it had", () => {
    expect(
      hasWhaleBought(BEFORE, [
        { id: "ben", share: 0.05 + 2 * WHALE_SHARE },
        { id: "anna", share: 0.03 },
      ])
    ).toBeTruthy();
  });

  it("is not for a little more, or for less", () => {
    expect(
      hasWhaleBought(BEFORE, [
        { id: "ben", share: 0.051 },
        { id: "anna", share: 0.01 },
      ])
    ).toBeFalsy();
  });

  it("is so for someone new among a few, who came with a good deal", () => {
    expect(
      hasWhaleBought(BEFORE, [...BEFORE, { id: "cal", share: 0.02 }])
    ).toBeTruthy();
  });

  it("takes someone new to a full list to have been just under it before", () => {
    const full = Array.from({ length: 20 }, (_, index) => ({
      id: `holder-${index}`,
      share: 0.02,
    }));

    const [, ...rest] = full;

    expect(
      hasWhaleBought(full, [...rest, { id: "new", share: 0.022 }])
    ).toBeFalsy();
    expect(
      hasWhaleBought(full, [...rest, { id: "new", share: 0.03 }])
    ).toBeTruthy();
  });
});

describe("a look at Kotako's coin", () => {
  const LAST: CoinOnReef = {
    holders: [
      { id: "BenBenBe", share: 0.05 },
      { id: "AnnaAnna", share: 0.03 },
      { id: "CalCalCa", share: 0.01 },
    ],
    mint: MINT,
    shell: null,
    treasury: { coins: 5, sol: 1 },
    treasuryAddress: TREASURY,
    whaleAt: null,
  };

  it("is its holders and its treasury, with nothing gone wrong", async () => {
    const solana = createFakeSolana({ accounts: COIN, sol: 2 });
    const rpc = createRpc(URL_OF_IT, solana.send);
    const look = await lookAtCoin(SETTINGS, rpc, null, 1000);

    expect(look).toStrictEqual({
      coin: {
        holders: LAST.holders,
        mint: MINT,
        shell: null,
        treasury: { coins: 0, sol: 2 },
        treasuryAddress: TREASURY,
        whaleAt: null,
      },
      problems: [],
    });
  });

  it("notes when a whale bought, and keeps that until the next one does", async () => {
    const solana = createFakeSolana({
      accounts: [...COIN, holding("DotDotDotDot", 20)],
    });

    const rpc = createRpc(URL_OF_IT, solana.send);
    const bought = await lookAtCoin(SETTINGS, rpc, LAST, 2000);
    const after = await lookAtCoin(SETTINGS, rpc, bought.coin, 3000);

    expect(bought.coin.whaleAt).toBe(2000);
    expect(after.coin.whaleAt).toBe(2000);
  });

  it("keeps what it last knew of a half that cannot be read, and says why", async () => {
    const solana = createFakeSolana({
      accounts: COIN,
      busy: ["getTokenLargestAccounts", "getBalance"],
    });

    const rpc = createRpc(URL_OF_IT, solana.send);
    const look = await lookAtCoin(SETTINGS, rpc, LAST, 2000);

    expect(look.coin).toStrictEqual(LAST);
    expect(look.problems).toStrictEqual([
      "getTokenLargestAccounts: Too many requests for a specific RPC call",
      "getBalance: Too many requests for a specific RPC call",
    ]);
  });

  it("has nobody and nothing for a coin that is not launched and was never read", async () => {
    const solana = createFakeSolana({ busy: ["getBalance"], launched: false });
    const rpc = createRpc(URL_OF_IT, solana.send);
    const look = await lookAtCoin(SETTINGS, rpc, null, 2000);

    expect(look.coin).toStrictEqual({
      holders: [],
      mint: MINT,
      shell: null,
      treasury: null,
      treasuryAddress: TREASURY,
      whaleAt: null,
    });
    expect(look.problems).toHaveLength(2);
  });

  it("asks nothing of a treasury that is not named", async () => {
    const solana = createFakeSolana({ accounts: COIN, sol: 2 });
    const rpc = createRpc(URL_OF_IT, solana.send);

    const look = await lookAtCoin(
      { ...SETTINGS, treasury: null },
      rpc,
      null,
      1
    );

    expect(look.coin.treasury).toBeNull();
    expect(look.coin.treasuryAddress).toBeNull();
    expect(solana.asked.map(({ method }) => method)).not.toContain(
      "getBalance"
    );
  });
});
