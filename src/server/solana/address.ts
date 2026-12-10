import { decodeBase58 } from "./base58.ts";
import { isOnCurve } from "./curve.ts";

/**
 * Addresses on Solana: what is one, and what is a wallet's.
 */

/** How long an address is, in bytes. */
export const ADDRESS_BYTES = 32;

/** The system's own program, which moves SOL and owns every plain wallet. */
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";

/** An address as its 32 bytes, or null for what is not one. */
export const addressBytes = (address: string): Uint8Array | null => {
  const bytes = decodeBase58(address);

  return bytes !== null && bytes.length === ADDRESS_BYTES ? bytes : null;
};

/**
 * Whether this is the address of a wallet: 32 bytes that are a point on the
 * curve, which a key can be had for. An address a program made for itself
 * is not one, and nothing is sent to those.
 */
export const isWalletAddress = (address: string): boolean => {
  const bytes = addressBytes(address);

  return bytes !== null && isOnCurve(bytes);
};
