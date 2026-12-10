import { ADDRESS_BYTES } from "./address.ts";
import { decodeBase58, encodeBase58 } from "./base58.ts";

/**
 * A wallet the reef can sign with. Its secret is 64 bytes in base 58, as
 * wallets on Solana write one out: the 32 bytes the key is grown from, then
 * the 32 bytes of its address.
 */

const ED25519 = "Ed25519";
const SECRET_BYTES = 64;

/** What goes before the 32 bytes of a key for it to be read as PKCS #8. */
const PKCS8_HEAD = Uint8Array.of(
  0x30,
  0x2e,
  0x02,
  0x01,
  0x00,
  0x30,
  0x05,
  0x06,
  0x03,
  0x2b,
  0x65,
  0x70,
  0x04,
  0x22,
  0x04,
  0x20
);

/** A wallet that can sign. Its secret cannot be had back out of it. */
export interface Wallet {
  address: string;
  /** The signature of some bytes: 64 of them. */
  sign: (message: Uint8Array) => Promise<Uint8Array>;
}

/** Bytes in a buffer of their own, as the browser's cryptography takes them. */
const owned = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new ArrayBuffer(bytes.length);
  new Uint8Array(copy).set(bytes);

  return copy;
};

const CHECK = new TextEncoder().encode("Is this key the key of this address?");

/**
 * The wallet a secret is for, or null if it is not a secret: not 64 bytes
 * in base 58, or with an address that is not its key's. The second is found
 * by signing something with the key and checking it against the address.
 */
export const walletFrom = async (secret: string): Promise<Wallet | null> => {
  const bytes = decodeBase58(secret.trim());

  if (bytes === null || bytes.length !== SECRET_BYTES) {
    return null;
  }

  const seed = bytes.subarray(0, ADDRESS_BYTES);
  const address = bytes.subarray(ADDRESS_BYTES);

  const key = await crypto.subtle.importKey(
    "pkcs8",
    owned(Uint8Array.of(...PKCS8_HEAD, ...seed)),
    ED25519,
    false,
    ["sign"]
  );

  const lock = await crypto.subtle.importKey(
    "raw",
    owned(address),
    ED25519,
    false,
    ["verify"]
  );

  const sign = async (message: Uint8Array): Promise<Uint8Array> =>
    new Uint8Array(await crypto.subtle.sign(ED25519, key, owned(message)));

  const fits = await crypto.subtle.verify(
    ED25519,
    lock,
    owned(await sign(CHECK)),
    owned(CHECK)
  );

  return fits ? { address: encodeBase58(address), sign } : null;
};

/** A key to sign with and the key that checks what it signed. */
interface KeyPair {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
}

/**
 * The pair of keys that was made. Asked for a key of this kind, the
 * browser's cryptography always makes a pair, and its types cannot say so.
 */
export const pairOf = (made: CryptoKey | KeyPair): KeyPair => {
  if (!("privateKey" in made)) {
    throw new Error("A pair of keys could not be made.");
  }

  return made;
};

/** A new wallet's secret, made here and known to nobody. */
export const newSecret = async (): Promise<string> => {
  const made = pairOf(
    await crypto.subtle.generateKey(ED25519, true, ["sign", "verify"])
  );

  const [sealed, address] = await Promise.all([
    crypto.subtle.exportKey("pkcs8", made.privateKey),
    crypto.subtle.exportKey("raw", made.publicKey),
  ]);

  // SAFETY: a key asked for as "pkcs8" or "raw" is given as bytes, which is
  // all those two forms are. The other form, JSON, is not asked for here.
  const seed = new Uint8Array(sealed as ArrayBuffer).subarray(
    PKCS8_HEAD.length
  );

  // SAFETY: as above.
  return encodeBase58(
    Uint8Array.of(...seed, ...new Uint8Array(address as ArrayBuffer))
  );
};
