import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";

import { SECRET_NAME, keepWallet } from "./wallet/keep.ts";

/**
 * Makes the wallet a reef sends shells from, and keeps its secret in
 * `.dev.vars`, which git ignores. The secret is never printed: only the
 * wallet's address is, which is what SOL is sent to it at.
 *
 *   bun run shell-wallet
 *
 * Run again, it makes nothing new and says the address again. See
 * docs/running/coin.mdx.
 */

const FILE = ".dev.vars";

/** Only whoever runs the reef may read the file. */
const OWNER_ONLY = 0o600;

/** The file as it is, or nothing if there is none yet. */
const read = async (): Promise<string> => {
  try {
    return await readFile(FILE, "utf-8");
  } catch {
    return "";
  }
};

const kept = await keepWallet(await read());

if (kept.made) {
  await writeFile(FILE, kept.text, { mode: OWNER_ONLY });
}

process.stdout.write(
  `${
    kept.made
      ? `A new wallet was made, and its secret kept in ${FILE} as ${SECRET_NAME}.`
      : `${FILE} has a wallet's secret in it already, which was let be.`
  }\n\nIts address: ${kept.address}\n\nSend it only what may be given away: a little SOL.\n`
);
