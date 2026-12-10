import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import { spendingDayStart } from "../../../src/server/budget.ts";
import type {
  CreatureAgent,
  Offer,
} from "../../../src/server/creature-agent.ts";
import {
  lapseShells,
  nextShell,
  oweShell,
} from "../../../src/server/db/shells.ts";
import { COIN_EVERY_MS } from "../../../src/server/jobs/coin.ts";
import {
  BLOCKS_OVER,
  SHELLS_EVERY_MS,
  SHELL_KEPT_MS,
} from "../../../src/server/jobs/shell.ts";
import type { Observation } from "../../../src/server/mind/observation.ts";
import { VISITOR_COOKIE } from "../../../src/server/visitors.ts";
import type { Action } from "../../../src/world/actions.ts";
import { MINUTE, nextDayAt } from "../../../src/world/clock.ts";
import { DOORSTEP_PLACE } from "../../../src/world/gifts.ts";
import type { Answer } from "../../fake-claude-api.ts";
import { BLOCKS_GOOD_FOR, createFakeSolana } from "../../fake-solana-rpc.ts";
import type { FakeSolana } from "../../fake-solana-rpc.ts";
import { pretendClaude, scripted } from "./pretend.ts";

/**
 * A reef that sends a shell back for a kept gift. Every world here is given
 * a pretend Solana to send by and a wallet only the tests have, with
 * nothing in it anywhere but on that pretend Solana.
 */

/** A shell as the tests' configuration has it: two hundredths of a SOL. */
const SHELL_SOL = 0.02;
const SHELL = 20_000_000;

/** An address that is no wallet's: no key can be had for it. */
const NOBODYS = "7rJiRsYiDTztzneT4tZKtXiCzLfBMSUSxDYyvCyNRJNu";

const SECRET =
  "3bToozbJ3dM7nF8xF1SCh1doH2ieJSrvukFSSHLpTEfUb1xQxhnh3EV7sug1DxigJbBR3ZaMWef57RQkrSBbXQy6";

const WALLET = "CJRfAqJZP8FtT3DK9isusg5mVUXw1CMREc9ML1DrJXSg";
const VISITOR = "ah2QheH5B2hWPmcdXiJABhkpzDdY8kHwtqnZXfUtYsy";
const ANOTHER = "BzBEK8eeTv4n9ZzyQjnt1b9xXEZHKzdUDxTShdr5bN1L";

/** A mind that stays at home, where the doorstep is. */
const homebody = (observation: Observation): Action =>
  observation.place === DOORSTEP_PLACE
    ? { minutes: 1, type: "wait" }
    : { place: DOORSTEP_PLACE, type: "go_to" };

const aNote = (wallet: string): Offer => ({
  cookie: null,
  from: null,
  kind: "note",
  name: "Sam",
  note: "A note from the tests.",
  picture: null,
  wallet,
});

/** A pretend judge that keeps whatever it is shown, or lets it go. */
const judging = (keep: boolean) => (): Answer => ({
  text: JSON.stringify({ caption: "", fit: true, food: false, keep }),
});

/** A pretend Solana on which the tests' wallet has plenty to send. */
const funded = (): FakeSolana => createFakeSolana({ sol: 1 });

/** Has Kotako wake at home and look at the first thing on the doorstep. */
const openPost = async (agent: CreatureAgent): Promise<void> => {
  const morning = nextDayAt(Date.now());
  await agent.beatAt(morning);
  agent.startJudging(morning + MINUTE);
  await agent.whenJudged();
};

/** A world that sends shells, with Kotako at home to look at what is left. */
const begin = async (
  agent: CreatureAgent,
  solana: FakeSolana,
  keep = true
): Promise<void> => {
  await agent.onStart();
  agent.useClient(pretendClaude(judging(keep)).client);
  agent.useMind(scripted(homebody));
  agent.useSolana(solana.send);
  agent.useShellWallet(SECRET);
};

/** Sees to the next shell, if it is time to, and waits for that to be over. */
const pay = async (agent: CreatureAgent, real: number): Promise<boolean> => {
  const started = agent.checkShells(real);
  await agent.whenPaid();

  return started;
};

const shellsIn = (sql: SqlStorage) =>
  sql
    .exec(
      "SELECT wallet, lamports, status, tries, signature IS NOT NULL AS named, error FROM shells ORDER BY real_at, rowid"
    )
    .toArray();

describe("a shell back for a kept gift", () => {
  it("is owed once Kotako keeps a gift that came with an address, which the gift then forgets", async () => {
    const solana = funded();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-that-owes-a-shell"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await begin(agent, solana);
        const left = await agent.leaveGift(aNote(` ${VISITOR} `));
        const before = sql.exec("SELECT wallet FROM gifts").one().wallet;
        await openPost(agent);

        return {
          after: sql.exec("SELECT wallet FROM gifts").one().wallet,
          before,
          left: left.answer.ok,
          offered: agent.readGifts()?.shell,
          shells: shellsIn(sql),
        };
      }
    );

    expect(result).toStrictEqual({
      after: null,
      before: VISITOR,
      left: true,
      offered: SHELL_SOL,
      shells: [
        {
          error: null,
          lamports: SHELL,
          named: 0,
          status: "owed",
          tries: 0,
          wallet: VISITOR,
        },
      ],
    });
    expect(solana.chain.sent).toStrictEqual([]);
  });

  it("is sent once, asked after until it lands, and shown to whoever left the gift", async () => {
    const solana = funded();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-that-sends-a-shell"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await begin(agent, solana);
        const left = await agent.leaveGift(aNote(VISITOR));
        await openPost(agent);
        const real = Date.now();
        const both = [agent.checkShells(real), agent.checkShells(real)];
        await agent.whenPaid();
        const sent = shellsIn(sql);
        const soon = await pay(agent, real + SHELLS_EVERY_MS - 1);
        // Nothing is known of it yet, and its last block has not gone by.
        const asked = await pay(agent, real + SHELLS_EVERY_MS);
        const waiting = shellsIn(sql);
        const { signature } = nextShell(sql) ?? { signature: null };

        solana.chain.statuses[signature ?? ""] = {
          confirmationStatus: "confirmed",
          err: null,
        };

        // The ledger is of what landed, and this one has only been sent.
        const before = agent.readShells();
        await pay(agent, real + 2 * SHELLS_EVERY_MS);
        const landed = shellsIn(sql);
        const idle = await pay(agent, real + 3 * SHELLS_EVERY_MS);
        sql.exec("UPDATE gifts SET told_at = 1");

        const mine = await agent.readOwnGifts(
          `${VISITOR_COOKIE}=${left.sealed ?? ""}`,
          null
        );

        return {
          asked,
          before,
          both,
          day: spendingDayStart(real),
          idle,
          landed: landed.map(({ status }) => status),
          ledger: agent.readShells(),
          sent: sent.map(({ named, status, tries }) => [status, tries, named]),
          shell: mine.gifts[0]?.shell,
          signature,
          soon,
          waiting: waiting.map(({ status }) => status),
        };
      }
    );

    expect(result).toMatchObject({
      asked: true,
      both: [true, false],
      idle: false,
      landed: ["landed"],
      sent: [["sent", 1, 1]],
      shell: { signature: result.signature, sol: SHELL_SOL, state: "landed" },
      soon: false,
      waiting: ["sent"],
    });
    // However often it was asked after, it was sent the once.
    expect(solana.chain.sent).toHaveLength(1);
    // And once it has landed anyone may read of it, by its name and its
    // day, with nothing of the gift or of the address it went to.
    expect(result.before).toStrictEqual({ shells: [], sol: 0, total: 0 });
    expect(result.ledger).toStrictEqual({
      shells: [
        { day: result.day, signature: result.signature, sol: SHELL_SOL },
      ],
      sol: SHELL_SOL,
      total: 1,
    });
  });

  it("is not owed for a gift Kotako lets go, and the address is forgotten all the same", async () => {
    const solana = funded();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-that-lets-go"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await begin(agent, solana, false);
        await agent.leaveGift(aNote(VISITOR));
        await openPost(agent);

        return {
          gift: sql.exec("SELECT outcome, wallet FROM gifts").one(),
          paid: await pay(agent, Date.now()),
          shells: shellsIn(sql),
        };
      }
    );

    expect(result).toStrictEqual({
      gift: { outcome: "gone", wallet: null },
      paid: false,
      shells: [],
    });
  });

  it("turns away an address that is not a wallet's, and takes a gift with none", async () => {
    const solana = funded();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-that-reads-addresses"),
      async (agent: CreatureAgent, state) => {
        await begin(agent, solana);
        const wrong = await agent.leaveGift(aNote("not an address"));
        const made = await agent.leaveGift(aNote(NOBODYS));
        const none = await agent.leaveGift(aNote("  "));

        return {
          kept: state.storage.sql.exec("SELECT wallet FROM gifts").toArray(),
          whys: [wrong, made, none].map(({ answer }) =>
            answer.ok ? "ok" : answer.why
          ),
        };
      }
    );

    expect(result).toStrictEqual({
      kept: [{ wallet: null }],
      whys: ["wallet", "wallet", "ok"],
    });
  });

  it("is neither offered nor owed on a reef with no wallet to send from", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-with-no-purse"),
      async (agent: CreatureAgent, state) => {
        await agent.onStart();
        agent.useClient(pretendClaude(judging(true)).client);
        agent.useMind(scripted(homebody));
        // Whatever is written for an address is let be, and not kept.
        const left = await agent.leaveGift(aNote("not an address"));
        await openPost(agent);

        return {
          kept: state.storage.sql.exec("SELECT wallet FROM gifts").toArray(),
          left: left.answer.ok,
          offered: agent.readGifts()?.shell,
          paid: await pay(agent, Date.now()),
          shells: shellsIn(state.storage.sql),
        };
      }
    );

    expect(result).toStrictEqual({
      kept: [{ wallet: null }],
      left: true,
      offered: null,
      paid: false,
      shells: [],
    });
  });

  it("waits, with nothing sent and no try spent, while the wallet has too little in it", async () => {
    const solana = createFakeSolana({ sol: 0.005 });

    const shells = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-with-an-empty-purse"),
      async (agent: CreatureAgent, state) => {
        await begin(agent, solana);
        await agent.leaveGift(aNote(VISITOR));
        await openPost(agent);
        await pay(agent, Date.now());

        return shellsIn(state.storage.sql);
      }
    );

    expect(shells).toMatchObject([
      {
        error: "The wallet shells are sent from has not enough in it.",
        status: "owed",
        tries: 0,
      },
    ]);
    expect(solana.chain.sent).toStrictEqual([]);
  });

  it("is sent afresh when a sending never lands, and given up on after three", async () => {
    const solana = funded();
    solana.chain.refusing = "Blockhash not found";

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-out-of-luck"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await begin(agent, solana);
        await agent.leaveGift(aNote(VISITOR));
        await openPost(agent);
        const real = Date.now();
        const seen: string[] = [];

        // Each sending is refused, and its last block then goes by.
        for (let round = 0; round < 6; round += 1) {
          // oxlint-disable-next-line no-await-in-loop -- one shell is seen to at a time.
          await pay(agent, real + round * SHELLS_EVERY_MS);
          const [shell] = shellsIn(sql);
          seen.push(`${String(shell?.status)} ${String(shell?.tries)}`);
          solana.chain.height += BLOCKS_GOOD_FOR + BLOCKS_OVER + 1;
        }

        return { error: shellsIn(sql)[0]?.error, seen };
      }
    );

    expect(result).toStrictEqual({
      error: "sendTransaction: Blockhash not found",
      seen: ["sent 1", "owed 1", "sent 2", "owed 2", "sent 3", "failed 3"],
    });
  });

  it("has failed if Solana took it and it came to grief there", async () => {
    const solana = funded();

    const shells = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-with-a-bad-block"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await begin(agent, solana);
        await agent.leaveGift(aNote(VISITOR));
        await openPost(agent);
        const real = Date.now();
        await pay(agent, real);

        solana.chain.statuses[nextShell(sql)?.signature ?? ""] = {
          confirmationStatus: "finalized",
          err: "InsufficientFunds",
        };

        await pay(agent, real + SHELLS_EVERY_MS);

        return shellsIn(sql).map(({ status }) => status);
      }
    );

    expect(shells).toStrictEqual(["failed"]);
  });

  it("sends nothing from a wallet whose secret is not one", async () => {
    const solana = funded();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-with-a-wrong-secret"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await begin(agent, solana);
        await agent.leaveGift(aNote(VISITOR));
        await openPost(agent);
        agent.useShellWallet("not a secret");
        const real = Date.now();
        const started = await pay(agent, real);
        agent.checkCoin(real);
        await agent.whenCounted();

        return {
          offered: agent.state?.coin?.shell,
          shells: shellsIn(sql).map(({ status }) => status),
          started,
        };
      }
    );

    expect(result).toStrictEqual({
      offered: null,
      shells: ["owed"],
      started: true,
    });
    expect(solana.chain.sent).toStrictEqual([]);
  });

  it("is told to viewers with the rest of the coin: how many, and from which wallet", async () => {
    const solana = funded();

    const shell = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-that-says-so"),
      async (agent: CreatureAgent) => {
        await begin(agent, solana);
        agent.checkCoin(Date.now() + COIN_EVERY_MS);
        await agent.whenCounted();

        return agent.state?.coin?.shell;
      }
    );

    expect(shell).toStrictEqual({ from: WALLET, sol: SHELL_SOL });
  });
});

describe("how many shells are owed", () => {
  const DAY = 1_000_000;

  const owed = (gift: string, wallet: string, realAt: number, aDay = 2) => ({
    aDay,
    dayStart: DAY,
    gift,
    lamports: SHELL,
    realAt,
    wallet,
  });

  it("is so many in a day and no more, and one to an address", async () => {
    const taken = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-that-counts"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await agent.onStart();

        return [
          // One from the day before is not counted in this day.
          oweShell(sql, { ...owed("gift-0", VISITOR, DAY - 1), dayStart: 0 }),
          oweShell(sql, owed("gift-1", VISITOR, DAY + 1)),
          // The same address again, and then the same gift.
          oweShell(sql, owed("gift-2", VISITOR, DAY + 2)),
          oweShell(sql, owed("gift-1", ANOTHER, DAY + 3)),
          oweShell(sql, owed("gift-3", ANOTHER, DAY + 4)),
          // The day's two are owed, so a third wallet has none.
          oweShell(sql, owed("gift-4", WALLET, DAY + 5)),
        ];
      }
    );

    expect(taken).toStrictEqual([true, true, false, false, true, false]);
  });

  it("lapses for one that could not be sent within a day", async () => {
    const solana = createFakeSolana({ sol: 0 });

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("a-reef-that-lets-lapse"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await begin(agent, solana);
        const real = Date.now();
        oweShell(sql, { ...owed("gift-1", VISITOR, real), dayStart: 0 });
        lapseShells(sql, real);
        const kept = shellsIn(sql).map(({ status }) => status);
        const paid = await pay(agent, real + SHELL_KEPT_MS + 1);

        return {
          kept,
          lapsed: shellsIn(sql).map(({ status }) => status),
          paid,
        };
      }
    );

    expect(result).toStrictEqual({
      kept: ["owed"],
      lapsed: ["lapsed"],
      paid: false,
    });
  });
});
