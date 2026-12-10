import { SYSTEM_PROGRAM, addressBytes } from "./address.ts";
import { encodeBase58 } from "./base58.ts";
import type { Wallet } from "./keys.ts";

/**
 * A transaction on Solana, in the older of its two forms, which is all a
 * plain sending needs: a list of every account it touches, and a list of
 * things to do, each by one program to some of those accounts.
 */

/** One account a thing to be done touches, and how. */
export interface Touched {
  address: string;
  /** Whether it has to sign for it. */
  signs: boolean;
  /** Whether it may be changed by it. */
  changed: boolean;
}

/** One thing to be done: by which program, to what, and told what. */
export interface Instruction {
  program: string;
  accounts: readonly Touched[];
  data: Uint8Array;
}

const SEVEN_BITS = 0x7f;
const EIGHTH_BIT = 0x80;
const SEVEN = 7;

/** A length as Solana writes one: seven bits to a byte, smallest first. */
export const shortLength = (length: number): number[] => {
  const bytes: number[] = [];
  let left = length;

  while (left > SEVEN_BITS) {
    bytes.push((left % EIGHTH_BIT) + EIGHTH_BIT);
    left = Math.floor(left / 2 ** SEVEN);
  }

  return [...bytes, left];
};

/** The bytes of an address or a hash that has to be one. */
const bytesOf = (address: string): Uint8Array => {
  const bytes = addressBytes(address);

  if (bytes === null) {
    throw new Error(`Not an address on Solana: ${address}`);
  }

  return bytes;
};

/**
 * Where an account comes in the list. Those that sign come first and those
 * that may be changed before those that may not, as Solana requires: it is
 * told only how many there are of each, and reads the rest from the order.
 */
const rankOf = ({ signs, changed }: Touched): number =>
  (signs ? 0 : 2) + (changed ? 0 : 1);

/** Every account touched, once each, in the order Solana requires. */
const accountsOf = (
  payer: string,
  instructions: readonly Instruction[]
): Touched[] => {
  // Whoever pays is first, signs, and is changed by the paying.
  const touched = new Map<string, Touched>([
    [payer, { address: payer, changed: true, signs: true }],
  ]);

  const all = instructions.flatMap(({ accounts, program }) => [
    ...accounts,
    { address: program, changed: false, signs: false },
  ]);

  for (const account of all) {
    const before = touched.get(account.address);

    // An account touched twice has to do whatever either touch asks of it.
    touched.set(account.address, {
      address: account.address,
      changed: account.changed || before?.changed === true,
      signs: account.signs || before?.signs === true,
    });
  }

  // A sort keeps things of one rank in the order they came, so whoever
  // pays stays first.
  return [...touched.values()].toSorted(
    (one, other) => rankOf(one) - rankOf(other)
  );
};

const count = (accounts: readonly Touched[], rank: number): number =>
  accounts.filter((account) => rankOf(account) === rank).length;

const SIGNS_UNCHANGED = 1;
const UNSIGNED_UNCHANGED = 3;

/**
 * What is signed: the accounts, a recent block's hash, which says how long
 * the transaction is good for, and the things to be done. Only whoever pays
 * may have to sign, as nothing here is sent on anyone else's say.
 */
export const messageFor = (
  payer: string,
  instructions: readonly Instruction[],
  blockhash: string
): Uint8Array => {
  const accounts = accountsOf(payer, instructions);

  const places = new Map(
    accounts.map(({ address }, index) => [address, index])
  );

  const signers = accounts.filter(({ signs }) => signs);

  if (signers.length !== 1) {
    throw new Error("Only whoever pays may sign for what is sent.");
  }

  const placeOf = (address: string): number => places.get(address) ?? 0;

  return Uint8Array.from([
    signers.length,
    count(accounts, SIGNS_UNCHANGED),
    count(accounts, UNSIGNED_UNCHANGED),
    ...shortLength(accounts.length),
    ...accounts.flatMap(({ address }) => [...bytesOf(address)]),
    ...bytesOf(blockhash),
    ...shortLength(instructions.length),
    ...instructions.flatMap((instruction) => [
      placeOf(instruction.program),
      ...shortLength(instruction.accounts.length),
      ...instruction.accounts.map(({ address }) => placeOf(address)),
      ...shortLength(instruction.data.length),
      ...instruction.data,
    ]),
  ]);
};

/** A transaction signed and ready to send, and the name it goes by. */
export interface Signed {
  /** Its signature in base 58, which is what it is looked up by. */
  signature: string;
  /** The whole of it in base 64, as it is sent. */
  wire: string;
}

/** Signs what is to be done, with the wallet that pays for it. */
export const signFor = async (
  wallet: Wallet,
  instructions: readonly Instruction[],
  blockhash: string
): Promise<Signed> => {
  const message = messageFor(wallet.address, instructions, blockhash);
  const signature = await wallet.sign(message);
  const whole = Uint8Array.of(...shortLength(1), ...signature, ...message);

  return {
    signature: encodeBase58(signature),
    wire: btoa(String.fromCodePoint(...whole)),
  };
};

/** What the system's own program is told, to move SOL from one wallet to another. */
const MOVE = 2;

const U32_BYTES = 4;
const U64_BYTES = 8;
const BYTE = 256n;

/** A whole number in so many bytes, smallest first. */
const littleEndian = (value: bigint, bytes: number): number[] => {
  const written: number[] = [];
  let left = value;

  for (let index = 0; index < bytes; index += 1) {
    written.push(Number(left % BYTE));
    left /= BYTE;
  }

  return written;
};

/**
 * Moves some SOL from one wallet to another. The amount is in lamports, of
 * which there are a thousand million to one SOL. The wallet it comes from
 * signs for it.
 */
export const moveSol = (moved: {
  from: string;
  to: string;
  lamports: bigint;
}): Instruction => ({
  accounts: [
    { address: moved.from, changed: true, signs: true },
    { address: moved.to, changed: true, signs: false },
  ],
  data: Uint8Array.of(
    ...littleEndian(BigInt(MOVE), U32_BYTES),
    ...littleEndian(moved.lamports, U64_BYTES)
  ),
  program: SYSTEM_PROGRAM,
});
