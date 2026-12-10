import { describe, expect, it, spyOn } from "bun:test";

import { createRpc } from "../../src/server/jobs/coin.ts";
import type { Rpc } from "../../src/server/jobs/coin.ts";
import {
  BLOCKS_OVER,
  LAMPORTS_A_SOL,
  LAMPORTS_KEPT,
  SHELL_SOL_MIN,
  fateOfShell,
  lamportsOf,
  ledgerOf,
  prepareShell,
  purseFor,
  readShellSettings,
  sendShell,
} from "../../src/server/jobs/shell.ts";
import type { Purse } from "../../src/server/jobs/shell.ts";
import { BLOCKS_GOOD_FOR, createFakeSolana } from "../fake-solana-rpc.ts";
import type { FakeChain, FakeSolana } from "../fake-solana-rpc.ts";

/**
 * The wallet, the visitor and the block here are the ones the tests of a
 * transaction use, so that what is made ready to send is known to the
 * byte: Solana's own library signed the same and gave the same. The wallet
 * is one only the tests have, with nothing in it.
 */
const SECRET =
  "3bToozbJ3dM7nF8xF1SCh1doH2ieJSrvukFSSHLpTEfUb1xQxhnh3EV7sug1DxigJbBR3ZaMWef57RQkrSBbXQy6";

const WALLET = "CJRfAqJZP8FtT3DK9isusg5mVUXw1CMREc9ML1DrJXSg";
const VISITOR = "ah2QheH5B2hWPmcdXiJABhkpzDdY8kHwtqnZXfUtYsy";

const SIGNATURE =
  "2suyp15TUn7xbGfVjPmZ9VRvUeTo8FAKffjthhmpkjtjKfXZJcwdV9BFh33BrkmRvFND87MqvovUDcGxySjEn9U";

const WIRE =
  "AQGejk36W95JnSrIIMsLvpky1HXlV+iunj2AkgjZy50eOMOQ5RAd8P4rVac5F7Oipx8MqejGftMaR77veLcf+wcBAAEDp+dPmdwlEEIBbVOCGZIlvNlXqqVhgdPvwOkEEAJGD8EIoWwcKyitagr+VBH4jNhooonjKCNqqjMeJtrJrQzj0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAXb8qkE5qKGFlxcfDDISiIvE1FJ8UXnIGXiCdIGSKgiQBAgIAAQwCAAAAQEtMAAAAAAA=";

/** A shell of five thousandths of a SOL, which is what the bytes above send. */
const SHELL = 5_000_000;

const SETTINGS = { aDay: 20, secret: SECRET, sol: 0.005 };
const URL_OF_IT = "https://solana.test/";

/** A wallet with plenty of SOL in it. */
const FUNDED: Partial<FakeChain> = { sol: 1 };

/** A pretend Solana, and the purse that sends shells by it. */
const setUp = async (
  chain: Partial<FakeChain> = FUNDED
): Promise<{ purse: Purse; solana: FakeSolana }> => {
  const solana = createFakeSolana(chain);
  const rpc = createRpc(URL_OF_IT, solana.send);
  const purse = await purseFor(SETTINGS, rpc);

  if (purse === null) {
    throw new Error("The tests' own secret was not taken for one.");
  }

  return { purse, solana };
};

/** Why a shell could not be made ready, or that it was. */
const whyNot = async (chain: Partial<FakeChain>): Promise<string> => {
  const { purse } = await setUp(chain);
  const ready = await prepareShell(purse, VISITOR, SHELL);

  return ready.ok ? "ready" : ready.why;
};

const UNFUNDED = "The wallet shells are sent from has not enough in it.";

describe("the settings for shells", () => {
  it("are how much SOL one is, how many a day, and the wallet's secret", () => {
    expect(readShellSettings("0.005", "20", ` ${SECRET}\n`)).toStrictEqual(
      SETTINGS
    );
    expect(readShellSettings("0.001", "1", SECRET)?.sol).toBe(SHELL_SOL_MIN);
  });

  it("are none without a wallet to send from", () => {
    expect(readShellSettings("0.005", "20", undefined)).toBeNull();
    expect(readShellSettings("0.005", "20", "  ")).toBeNull();
  });

  it("are none without a sensible amount, or with one too small to send", () => {
    expect(readShellSettings("", "20", SECRET)).toBeNull();
    expect(readShellSettings(undefined, "20", SECRET)).toBeNull();
    expect(readShellSettings("0", "20", SECRET)).toBeNull();
    expect(readShellSettings("-5", "20", SECRET)).toBeNull();
    expect(readShellSettings("a little", "20", SECRET)).toBeNull();
    expect(readShellSettings("Infinity", "20", SECRET)).toBeNull();
    expect(readShellSettings("0.0009", "20", SECRET)).toBeNull();
  });

  it("are none without a whole number of shells a day", () => {
    expect(readShellSettings("0.005", undefined, SECRET)).toBeNull();
    expect(readShellSettings("0.005", "0", SECRET)).toBeNull();
    expect(readShellSettings("0.005", "1.5", SECRET)).toBeNull();
    expect(readShellSettings("0.005", "many", SECRET)).toBeNull();
  });

  it("count an amount in lamports, to the last of them", () => {
    expect(lamportsOf(0.005)).toBe(SHELL);
    expect(lamportsOf(0.1 + 0.2)).toBe(300_000_000);
    expect(lamportsOf(1)).toBe(LAMPORTS_A_SOL);
  });
});

describe("the purse shells are sent from", () => {
  it("is the wallet its secret is for", async () => {
    const { purse } = await setUp();

    expect(purse.wallet.address).toBe(WALLET);
  });

  it("is none for a secret that is not one", async () => {
    const rpc = createRpc(URL_OF_IT, createFakeSolana().send);
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    const purse = await purseFor({ ...SETTINGS, secret: "wrong" }, rpc);
    const said = warn.mock.calls.map(([line]) => String(line));
    warn.mockRestore();

    expect(purse).toBeNull();
    expect(said).toStrictEqual([
      "The secret of the wallet shells are sent from is not one.",
    ]);
  });
});

describe("a shell made ready to send", () => {
  it("is signed, to the byte, and good until the block Solana says", async () => {
    const { purse, solana } = await setUp();
    const ready = await prepareShell(purse, VISITOR, SHELL);

    expect(ready).toStrictEqual({
      lastValid: 1000 + BLOCKS_GOOD_FOR,
      ok: true,
      signed: { signature: SIGNATURE, wire: WIRE },
    });
    expect(solana.chain.sent).toStrictEqual([]);
  });

  it("is not made unless the wallet can send it and keep what it has to", async () => {
    const short = { [WALLET]: SHELL + LAMPORTS_KEPT - 1 };
    const enough = { [WALLET]: SHELL + LAMPORTS_KEPT };

    expect(await whyNot({ sol: 0 })).toBe(UNFUNDED);
    expect(await whyNot({ lamports: short })).toBe(UNFUNDED);
    expect(await whyNot({ lamports: enough })).toBe("ready");
  });

  it("is not made when Solana cannot say what the wallet has", async () => {
    const { purse } = await setUp();

    const rpc: Rpc = async (method, params) =>
      method === "getBalance"
        ? "not an answer"
        : await purse.rpc(method, params);

    const ready = await prepareShell({ ...purse, rpc }, VISITOR, SHELL);

    expect(ready).toStrictEqual({ ok: false, why: UNFUNDED });
  });

  it("is not made when Solana gives no block to send it by", async () => {
    expect(await whyNot({ ...FUNDED, blockhash: null })).toBe(
      "Solana gave no recent block to send it by."
    );
  });
});

describe("sending a shell", () => {
  it("hands Solana the whole of it, as it was signed", async () => {
    const { purse, solana } = await setUp();
    await sendShell(purse.rpc, WIRE);

    expect(solana.chain.sent).toStrictEqual([WIRE]);
    expect(solana.asked.at(-1)?.params[1]).toMatchObject({
      encoding: "base64",
    });
  });

  it("throws what Solana said when it will not take it", async () => {
    const { purse } = await setUp({ refusing: "Blockhash not found" });

    await expect(sendShell(purse.rpc, WIRE)).rejects.toThrow(
      "sendTransaction: Blockhash not found"
    );
  });
});

/** A chain on which the shell's sending has got so far, or come to grief. */
const statusOf = (
  confirmationStatus: string,
  err: string | null = null
): Partial<FakeChain> => ({
  statuses: { [SIGNATURE]: { confirmationStatus, err } },
});

/** A Solana whose answers cannot be made out. */
const garbled = async (): Promise<string> => {
  await Promise.resolve();

  return "not an answer";
};

describe("what has become of a shell that was sent", () => {
  const LAST = 1000 + BLOCKS_GOOD_FOR;

  /** What becomes of it on a chain where it has some status, at some height. */
  const fateOn = async (chain: Partial<FakeChain>) => {
    const { purse } = await setUp(chain);

    return fateOfShell(purse.rpc, SIGNATURE, LAST);
  };

  it("has landed once most of the network has agreed on its block", async () => {
    expect(await fateOn(statusOf("confirmed"))).toBe("landed");
    expect(await fateOn(statusOf("finalized"))).toBe("landed");
  });

  it("is still on its way while its block is only just made", async () => {
    expect(await fateOn(statusOf("processed"))).toBe("waiting");
  });

  it("has failed if its block has it with an error", async () => {
    expect(await fateOn(statusOf("finalized", "InsufficientFunds"))).toBe(
      "failed"
    );
  });

  it("may still land while nothing is known of it and its last block has not gone by", async () => {
    expect(await fateOn({ height: LAST })).toBe("waiting");
    expect(await fateOn({ height: LAST + BLOCKS_OVER })).toBe("waiting");
  });

  it("never will once its last block is well past, and nothing is known of it", async () => {
    expect(await fateOn({ height: LAST + BLOCKS_OVER + 1 })).toBe("expired");
  });

  it("is asked after once more before that is said, in case one server was behind the rest", async () => {
    const { purse, solana } = await setUp({ height: LAST + BLOCKS_OVER + 1 });

    // A server that had not heard of it says nothing, and the next has it.
    const rpc: Rpc = async (method, params) => {
      const answer = await purse.rpc(method, params);

      if (method === "getBlockHeight") {
        Object.assign(solana.chain, statusOf("finalized"));
      }

      return answer;
    };

    expect(await fateOfShell(rpc, SIGNATURE, LAST)).toBe("landed");
    expect(solana.asked.map(({ method }) => method)).toStrictEqual([
      "getSignatureStatuses",
      "getBlockHeight",
      "getSignatureStatuses",
    ]);
  });

  it("is taken to be on its way when Solana's answer cannot be made out", async () => {
    expect(await fateOfShell(garbled, SIGNATURE, LAST)).toBe("waiting");
  });
});

describe("the ledger of shells sent", () => {
  /** Noon on the ninth of December 2026, UTC, and the midnight before it. */
  const NOON = Date.UTC(2026, 11, 9, 12);
  const MIDNIGHT = Date.UTC(2026, 11, 9);

  it("lists each that landed by its name, in SOL, and by its day alone", () => {
    const ledger = ledgerOf(
      [
        { lamports: 20_000_000, real_at: NOON, signature: SIGNATURE },
        { lamports: SHELL, real_at: MIDNIGHT - 1, signature: "an-older-one" },
      ],
      { lamports: 45_000_000, shells: 3 }
    );

    expect(ledger).toStrictEqual({
      shells: [
        { day: MIDNIGHT, signature: SIGNATURE, sol: 0.02 },
        {
          day: MIDNIGHT - 24 * 60 * 60 * 1000,
          signature: "an-older-one",
          sol: 0.005,
        },
      ],
      sol: 0.045,
      total: 3,
    });
  });

  it("is empty on a reef that has sent none", () => {
    expect(ledgerOf([], { lamports: 0, shells: 0 })).toStrictEqual({
      shells: [],
      sol: 0,
      total: 0,
    });
  });
});
