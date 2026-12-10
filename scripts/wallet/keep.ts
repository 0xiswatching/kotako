import { newSecret, walletFrom } from "../../src/server/solana/keys.ts";

/**
 * Gives a reef a wallet to send shells from, in the file its settings for
 * one machine are kept in. The secret goes into the file and nowhere else:
 * it is never printed, and only the wallet's address is given back.
 */

/** The name the secret is kept under. */
export const SECRET_NAME = "SHELL_WALLET_SECRET_KEY";

const LINE = new RegExp(
  `^\\s*${SECRET_NAME}\\s*=\\s*"?([^"\\n]*)"?\\s*$`,
  "mu"
);

export interface Kept {
  /** The file as it should now be. */
  text: string;
  /** The address of the wallet whose secret is in it. */
  address: string;
  /** Whether the wallet was made just now, and was not there already. */
  made: boolean;
}

/**
 * The file with a wallet's secret in it. One that is there already is let
 * be, so that a wallet with something in it is never lost by running this
 * twice. A line that is there and is not a secret is not written over
 * either: it may be a secret with a slip in it.
 */
export const keepWallet = async (
  text: string,
  make: () => Promise<string> = newSecret
): Promise<Kept> => {
  const written = LINE.exec(text)?.[1];

  if (written !== undefined) {
    const wallet = await walletFrom(written);

    if (wallet === null) {
      throw new Error(
        `${SECRET_NAME} is set to something that is not a wallet's secret. Put it right, or take the line out to have a new wallet made.`
      );
    }

    return { address: wallet.address, made: false, text };
  }

  const secret = await make();
  const wallet = await walletFrom(secret);

  if (wallet === null) {
    throw new Error("The wallet that was made could not be read back.");
  }

  const gap = text === "" || text.endsWith("\n") ? "" : "\n";

  return {
    address: wallet.address,
    made: true,
    text: `${text}${gap}${SECRET_NAME}=${secret}\n`,
  };
};
