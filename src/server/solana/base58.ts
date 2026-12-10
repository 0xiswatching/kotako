/**
 * Base 58, as Solana writes addresses, keys and signatures: the digits and
 * letters, less the four that are easily taken for one another.
 */

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BASE = 58n;
const BYTE = 256n;

const DIGITS = new Map([...ALPHABET].map((digit, index) => [digit, index]));

/** Bytes as base 58. Each zero byte at the front is written as a `1`. */
export const encodeBase58 = (bytes: Uint8Array): string => {
  let value = 0n;

  for (const byte of bytes) {
    value = value * BYTE + BigInt(byte);
  }

  let text = "";

  while (value > 0n) {
    text = ALPHABET.charAt(Number(value % BASE)) + text;
    value /= BASE;
  }

  const zeros = bytes.findIndex((byte) => byte !== 0);

  return "1".repeat(zeros === -1 ? bytes.length : zeros) + text;
};

/** The bytes base 58 stands for, or null for what is not base 58. */
export const decodeBase58 = (text: string): Uint8Array | null => {
  let value = 0n;

  for (const digit of text) {
    const worth = DIGITS.get(digit);

    if (worth === undefined) {
      return null;
    }

    value = value * BASE + BigInt(worth);
  }

  const bytes: number[] = [];

  while (value > 0n) {
    bytes.unshift(Number(value % BYTE));
    value /= BYTE;
  }

  const ones = [...text].findIndex((digit) => digit !== "1");

  return Uint8Array.from([
    ...Array.from({ length: ones === -1 ? text.length : ones }, () => 0),
    ...bytes,
  ]);
};
