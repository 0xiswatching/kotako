/**
 * Whether 32 bytes are a point on the curve Solana's keys are on, Ed25519.
 * A wallet's address is such a point. An address a program makes for itself
 * is chosen so as not to be one, so that it can have no key.
 */

/** The field the curve is over: the whole numbers below 2^255 - 19. */
const P = 2n ** 255n - 19n;

/** The curve's own constant: -121665/121666, in that field. */
const D =
  37_095_705_934_669_439_343_138_083_508_754_565_189_542_113_879_843_219_016_388_785_533_085_940_283_555n;

const BYTE = 8n;
const SIGN_BIT = 2n ** 255n;

const mod = (value: bigint): bigint => ((value % P) + P) % P;

/** A number raised to a power, in the field. */
const power = (base: bigint, exponent: bigint): bigint => {
  let result = 1n;
  let square = mod(base);
  let left = exponent;

  while (left > 0n) {
    if (left % 2n === 1n) {
      result = mod(result * square);
    }

    square = mod(square * square);
    left /= 2n;
  }

  return result;
};

/**
 * The bytes give a point's height, y. It is on the curve if there is an x
 * for it: if (y² - 1) / (d·y² + 1) is some number squared.
 */
export const isOnCurve = (bytes: Uint8Array): boolean => {
  let y = 0n;

  // The number is written with its smallest byte first.
  for (const byte of bytes.toReversed()) {
    y = y * 2n ** BYTE + BigInt(byte);
  }

  const squared = mod((y % SIGN_BIT) ** 2n);
  const over = mod(squared - 1n);
  const under = mod(D * squared + 1n);
  // One over a number is that number to the power of p - 2.
  const x2 = mod(over * power(under, P - 2n));

  // A number other than nought is a square if it comes to 1 when raised to
  // half of p - 1.
  return x2 === 0n || power(x2, (P - 1n) / 2n) === 1n;
};
