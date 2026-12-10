import { describe, expect, it } from "bun:test";

import { SECRET_NAME, keepWallet } from "../../scripts/wallet/keep.ts";
import { walletFrom } from "../../src/server/solana/keys.ts";

/** A wallet only the tests have, with nothing in it. */
const SECRET =
  "3bToozbJ3dM7nF8xF1SCh1doH2ieJSrvukFSSHLpTEfUb1xQxhnh3EV7sug1DxigJbBR3ZaMWef57RQkrSBbXQy6";

const ADDRESS = "CJRfAqJZP8FtT3DK9isusg5mVUXw1CMREc9ML1DrJXSg";

const made = () => Promise.resolve(SECRET);
const botched = () => Promise.resolve("not a secret");

describe("giving a reef a wallet to send shells from", () => {
  it("writes a new wallet's secret after what is in the file, and gives its address", async () => {
    const kept = await keepWallet("ADMIN_SECRET=something\n", made);

    expect(kept).toStrictEqual({
      address: ADDRESS,
      made: true,
      text: `ADMIN_SECRET=something\n${SECRET_NAME}=${SECRET}\n`,
    });
  });

  it("begins a file that has nothing in it, and a line where the last was not ended", async () => {
    const empty = await keepWallet("", made);
    const unended = await keepWallet("ADMIN_SECRET=something", made);

    expect(empty.text).toBe(`${SECRET_NAME}=${SECRET}\n`);
    expect(unended.text).toBe(
      `ADMIN_SECRET=something\n${SECRET_NAME}=${SECRET}\n`
    );
  });

  it("makes a wallet of its own when it is given none, good for its address", async () => {
    const kept = await keepWallet("");
    const secret = kept.text.slice(`${SECRET_NAME}=`.length).trim();

    const wallet = await walletFrom(secret);

    expect(kept.made).toBeTruthy();
    expect(wallet?.address).toBe(kept.address);
  });

  it("lets be a wallet that is there already, quoted or not, and says whose it is", async () => {
    const plain = `A=1\n${SECRET_NAME}=${SECRET}\nB=2\n`;
    const quoted = `${SECRET_NAME} = "${SECRET}"\n`;

    expect(await keepWallet(plain, botched)).toStrictEqual({
      address: ADDRESS,
      made: false,
      text: plain,
    });
    expect(await keepWallet(quoted, botched)).toMatchObject({
      made: false,
      text: quoted,
    });
  });

  it("will not write over a line that is there and is not a secret", async () => {
    await expect(
      keepWallet(`${SECRET_NAME}=a-slip-of-the-hand\n`, made)
    ).rejects.toThrow("is not a wallet's secret");
  });

  it("says so if the wallet it made cannot be read back", async () => {
    await expect(keepWallet("", botched)).rejects.toThrow(
      "The wallet that was made could not be read back."
    );
  });
});
