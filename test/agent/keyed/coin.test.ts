import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import type { CreatureAgent } from "../../../src/server/creature-agent.ts";
import { loadCoin } from "../../../src/server/db/store.ts";
import { COIN_EVERY_MS } from "../../../src/server/jobs/coin.ts";
import { createFakeSolana } from "../../fake-solana-rpc.ts";
import type { FakeAccount } from "../../fake-solana-rpc.ts";

/**
 * A world with a coin reads it from Solana now and then, and shows viewers
 * what it read. Every world here is given a pretend Solana to ask, but for
 * the last, which shows what becomes of one that is not.
 */

const holding = (wallet: string, millions: number): FakeAccount => ({
  address: `account-of-${wallet}`,
  coins: millions * 1_000_000,
  wallet,
});

/** Reads the coin, if it is time to, and waits for it to have been read. */
const count = async (agent: CreatureAgent, real: number): Promise<boolean> => {
  const asked = agent.checkCoin(real);
  await agent.whenCounted();

  return asked;
};

describe("Kotako's coin", () => {
  it("is read from Solana and shown to viewers, with nothing of it told to Kotako", async () => {
    const solana = createFakeSolana({
      accounts: [holding("BenBenBenBen", 50), holding("AnnaAnnaAnna", 30)],
      sol: 1.5,
      treasuryCoins: [2000],
    });

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-with-a-coin"),
      async (agent: CreatureAgent, state) => {
        await agent.onStart();
        agent.useSolana(solana.send);
        const real = Date.now();
        const asked = await count(agent, real);

        return {
          asked,
          kept: loadCoin(state.storage.sql),
          news: state.storage.sql
            .exec("SELECT COUNT(*) AS news FROM events")
            .one().news,
          real,
          shown: agent.state?.coin,
        };
      }
    );

    expect(result).toMatchObject({
      asked: true,
      kept: { askedAt: result.real },
      news: 0,
      shown: {
        holders: [
          { id: "BenBenBe", share: 0.05 },
          { id: "AnnaAnna", share: 0.03 },
        ],
        mint: "82sxdXNCc8dN7xeUNLxbbeNMnAg2NRi57oVxPEjspump",
        treasury: { coins: 2000, sol: 1.5 },
        treasuryAddress: "Amd35u2od7rTkDELabxAZY6uiXHV2BmffPG2WVyhtako",
        whaleAt: null,
      },
    });
    expect(result.kept.seen).toStrictEqual(result.shown);
  });

  it("is read only so often, and one reading at a time", async () => {
    const solana = createFakeSolana({
      accounts: [holding("BenBenBenBen", 50)],
    });

    const asked = await runInDurableObject(
      env.CreatureAgent.getByName("a-patient-reef"),
      async (agent: CreatureAgent) => {
        await agent.onStart();
        agent.useSolana(solana.send);
        const real = Date.now();
        const together = [agent.checkCoin(real), agent.checkCoin(real)];
        await agent.whenCounted();

        return [
          ...together,
          await count(agent, real + COIN_EVERY_MS - 1),
          await count(agent, real + COIN_EVERY_MS),
        ];
      }
    );

    expect(asked).toStrictEqual([true, false, false, true]);
  });

  it("notes when a whale has bought, by the reef's own clock", async () => {
    const solana = createFakeSolana({
      accounts: [holding("BenBenBenBen", 50)],
    });

    const seen = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-with-a-whale"),
      async (agent: CreatureAgent) => {
        await agent.onStart();
        agent.useSolana(solana.send);
        const real = Date.now();
        await count(agent, real);
        solana.chain.accounts = [holding("BenBenBenBen", 70)];
        await count(agent, real + COIN_EVERY_MS);

        return { real, whaleAt: agent.state?.coin?.whaleAt };
      }
    );

    expect(seen.whaleAt).toBeGreaterThanOrEqual(seen.real + COIN_EVERY_MS);
  });

  it("is shown as it last was, with nobody holding it, when Solana cannot be reached", async () => {
    const shown = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-out-of-touch"),
      async (agent: CreatureAgent) => {
        await agent.onStart();
        await count(agent, Date.now());

        return agent.state?.coin;
      }
    );

    expect(shown).toStrictEqual({
      holders: [],
      mint: "82sxdXNCc8dN7xeUNLxbbeNMnAg2NRi57oVxPEjspump",
      shell: null,
      treasury: null,
      treasuryAddress: "Amd35u2od7rTkDELabxAZY6uiXHV2BmffPG2WVyhtako",
      whaleAt: null,
    });
  });
});
