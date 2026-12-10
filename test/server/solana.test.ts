import { describe, expect, it } from "bun:test";

import {
  addressBytes,
  isWalletAddress,
} from "../../src/server/solana/address.ts";
import { decodeBase58, encodeBase58 } from "../../src/server/solana/base58.ts";
import { isOnCurve } from "../../src/server/solana/curve.ts";
import { newSecret, pairOf, walletFrom } from "../../src/server/solana/keys.ts";
import type { Instruction } from "../../src/server/solana/transaction.ts";
import {
  messageFor,
  moveSol,
  shortLength,
  signFor,
} from "../../src/server/solana/transaction.ts";

/**
 * Everything here was worked out once with Solana's own libraries, which
 * the reef does not carry, and is kept as what they gave: the addresses,
 * and each transaction whole, which those libraries read back and found
 * rightly signed. The wallet is one only the tests have, with nothing in it.
 */
const SECRET =
  "3bToozbJ3dM7nF8xF1SCh1doH2ieJSrvukFSSHLpTEfUb1xQxhnh3EV7sug1DxigJbBR3ZaMWef57RQkrSBbXQy6";

const PAYER = "CJRfAqJZP8FtT3DK9isusg5mVUXw1CMREc9ML1DrJXSg";
const VISITOR = "ah2QheH5B2hWPmcdXiJABhkpzDdY8kHwtqnZXfUtYsy";
const BLOCKHASH = "7Jwz6CkR4rYxw8gPRcVpCpXWyQSRPk9nzTUY3srAqfGw";

/** Five thousandths of a SOL from the tests' wallet to the visitor, as Solana's own library signed it. */
const SENT = {
  signature:
    "2suyp15TUn7xbGfVjPmZ9VRvUeTo8FAKffjthhmpkjtjKfXZJcwdV9BFh33BrkmRvFND87MqvovUDcGxySjEn9U",
  wire: "AQGejk36W95JnSrIIMsLvpky1HXlV+iunj2AkgjZy50eOMOQ5RAd8P4rVac5F7Oipx8MqejGftMaR77veLcf+wcBAAEDp+dPmdwlEEIBbVOCGZIlvNlXqqVhgdPvwOkEEAJGD8EIoWwcKyitagr+VBH4jNhooonjKCNqqjMeJtrJrQzj0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAXb8qkE5qKGFlxcfDDISiIvE1FJ8UXnIGXiCdIGSKgiQBAgIAAQwCAAAAQEtMAAAAAAA=",
};

/** 32 bytes that are a point on the curve, and 32 that are not. */
const ON_THE_CURVE = [
  "BzBEK8eeTv4n9ZzyQjnt1b9xXEZHKzdUDxTShdr5bN1L",
  "EvnKAeLkifQnPRenj5szrsLKxyX7VXfRyPyHmD6o17GP",
];

const OFF_THE_CURVE = [
  "7rJiRsYiDTztzneT4tZKtXiCzLfBMSUSxDYyvCyNRJNu",
  "EjuciWMZ4MshEHD6Q8FiayZoqRYUdf9Dg4Wq2boGWG42",
];

/** The one thing a sending does. */
const sending = (): Instruction[] => [
  moveSol({ from: PAYER, lamports: 5_000_000n, to: VISITOR }),
];

/** The wallet the tests have, which its secret is known to be good for. */
const wallet = async () => {
  const found = await walletFrom(SECRET);

  if (found === null) {
    throw new Error("The tests' own secret was not taken for one.");
  }

  return found;
};

describe("base 58", () => {
  it("writes bytes as Solana does, and reads them back", () => {
    const bytes = Uint8Array.of(0, 0, 1, 2, 3, 255);

    expect(encodeBase58(bytes)).toBe("112VfYr");
    expect(decodeBase58("112VfYr")).toStrictEqual(bytes);
    expect(encodeBase58(addressBytes(PAYER) ?? new Uint8Array())).toBe(PAYER);
  });

  it("writes nothing as nothing, and noughts as ones", () => {
    expect(encodeBase58(new Uint8Array())).toBe("");
    expect(encodeBase58(new Uint8Array(3))).toBe("111");
    expect(decodeBase58("111")).toStrictEqual(new Uint8Array(3));
    expect(decodeBase58("")).toStrictEqual(new Uint8Array());
  });

  it("reads nothing from what has a letter base 58 does without", () => {
    expect(decodeBase58("0OIl")).toBeNull();
    expect(decodeBase58("abc def")).toBeNull();
  });
});

describe("the curve", () => {
  it("has the points that are on it, and not those that are off it", () => {
    const on = ON_THE_CURVE.map((point) => addressBytes(point));
    const off = OFF_THE_CURVE.map((point) => addressBytes(point));

    expect(on.map((bytes) => bytes !== null && isOnCurve(bytes))).toStrictEqual(
      [true, true]
    );
    expect(
      off.map((bytes) => bytes !== null && isOnCurve(bytes))
    ).toStrictEqual([false, false]);
  });

  it("has the point whose height is one, where x is nought", () => {
    expect(isOnCurve(Uint8Array.of(1, ...new Uint8Array(31)))).toBeTruthy();
  });
});

describe("an address", () => {
  it("is 32 bytes in base 58, and nothing else", () => {
    expect(addressBytes(PAYER)).toHaveLength(32);
    expect(addressBytes("112VfYr")).toBeNull();
    expect(addressBytes("not an address")).toBeNull();
  });

  it("is a wallet's if it is on the curve, as a key's is", () => {
    expect(isWalletAddress(PAYER)).toBeTruthy();
    expect(isWalletAddress(VISITOR)).toBeTruthy();
    expect(isWalletAddress(OFF_THE_CURVE[0] ?? "")).toBeFalsy();
    expect(isWalletAddress("112VfYr")).toBeFalsy();
  });
});

describe("a wallet", () => {
  it("is had from its secret, and signs as its address", async () => {
    const found = await wallet();

    const lock = await crypto.subtle.importKey(
      "raw",
      new Uint8Array(addressBytes(found.address) ?? []),
      "Ed25519",
      false,
      ["verify"]
    );

    const message = new TextEncoder().encode("A shell for a kept gift.");
    const signature = await found.sign(message);

    expect(found.address).toBe(PAYER);
    expect(signature).toHaveLength(64);
    expect(
      await crypto.subtle.verify(
        "Ed25519",
        lock,
        new Uint8Array(signature),
        message
      )
    ).toBeTruthy();
  });

  it("is not had from what is not a secret", async () => {
    expect(await walletFrom("")).toBeNull();
    expect(await walletFrom("not a secret")).toBeNull();
    expect(await walletFrom(PAYER)).toBeNull();
  });

  it("is not had from a secret that carries another wallet's address", async () => {
    const bytes = decodeBase58(SECRET) ?? new Uint8Array();
    bytes.set(addressBytes(VISITOR) ?? new Uint8Array(), 32);

    expect(await walletFrom(encodeBase58(bytes))).toBeNull();
  });

  it("can be made new, with a secret that is good for it", async () => {
    const [one, other] = await Promise.all([newSecret(), newSecret()]);
    const made = await walletFrom(one);

    expect(made).not.toBeNull();
    expect(isWalletAddress(made?.address ?? "")).toBeTruthy();
    expect(one).not.toBe(other);
  });

  it("is made from a pair of keys, and not from one alone", async () => {
    const lone = await crypto.subtle.importKey(
      "raw",
      new Uint8Array(addressBytes(PAYER) ?? []),
      "Ed25519",
      false,
      ["verify"]
    );

    expect(() => pairOf(lone)).toThrow("A pair of keys could not be made.");
  });
});

describe("a length, as Solana writes one", () => {
  it("is one byte up to 127, and more after, seven bits to a byte", () => {
    expect(shortLength(0)).toStrictEqual([0]);
    expect(shortLength(127)).toStrictEqual([127]);
    expect(shortLength(128)).toStrictEqual([128, 1]);
    expect(shortLength(16_384)).toStrictEqual([128, 128, 1]);
  });
});

describe("a sending of SOL", () => {
  it("is signed byte for byte as Solana's own library signs it", async () => {
    const signed = await signFor(await wallet(), sending(), BLOCKHASH);

    expect(signed).toStrictEqual(SENT);
  });

  it("writes how much in eight bytes, smallest first, after the four that say to move it", () => {
    const [{ data }] = [
      moveSol({
        from: PAYER,
        lamports: 0x01_02_03_04_05_06_07_08n,
        to: VISITOR,
      }),
    ];

    expect([...data]).toStrictEqual([2, 0, 0, 0, 8, 7, 6, 5, 4, 3, 2, 1]);
  });

  it("lists whoever pays first, and says one signs and one cannot be changed", () => {
    const message = messageFor(PAYER, sending(), BLOCKHASH);

    expect([...message.subarray(0, 4)]).toStrictEqual([1, 0, 1, 3]);
    expect(encodeBase58(message.subarray(4, 36))).toBe(PAYER);
  });

  it("is not signed for if anyone else would have to sign too", () => {
    const taken = moveSol({ from: VISITOR, lamports: 1n, to: PAYER });

    expect(() => messageFor(PAYER, [...sending(), taken], BLOCKHASH)).toThrow(
      "Only whoever pays may sign for what is sent."
    );
  });

  it("is not made with a block's hash that is not one", () => {
    expect(() => messageFor(PAYER, sending(), "not a hash")).toThrow(
      "Not an address on Solana: not a hash"
    );
  });
});
