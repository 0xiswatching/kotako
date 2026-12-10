import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import type {
  CreatureAgent,
  Offer,
} from "../../../src/server/creature-agent.ts";
import {
  loadFixtures,
  loadMemory,
  loadWorld,
  saveFixtures,
  saveMemory,
  saveQuestions,
  spentSince,
} from "../../../src/server/db/store.ts";
import { PICTURE_NAME } from "../../../src/server/jobs/maker.ts";
import { emptyMemory } from "../../../src/server/memory/memory.ts";
import { emptyQuestions } from "../../../src/server/memory/questions.ts";
import {
  PRICES,
  WEB_SEARCH_DOLLARS,
  costOf,
  runningCost,
} from "../../../src/server/mind/cost.ts";
import type { Observation } from "../../../src/server/mind/observation.ts";
import type { Action } from "../../../src/world/actions.ts";
import {
  DAY_MS,
  MINUTE,
  SLEEP_MS,
  nextDayAt,
} from "../../../src/world/clock.ts";
import { DOORSTEP_PLACE } from "../../../src/world/gifts.ts";
import type { Answer, Asked } from "../../fake-claude-api.ts";
import { tinyJpeg } from "../../server/fixtures/tiny-jpeg.ts";
import { tinyPng } from "../../server/fixtures/tiny-png.ts";
import { pretendClaude, scripted } from "./pretend.ts";

/**
 * A world that takes itself to have a key builds what talks to Claude: a
 * client, the mind's session, the checks on what is shown, and each job
 * beside the mind. These tests are of that building. Every world here is
 * given a pretend API to talk to, but for the last, which shows what
 * becomes of one that is not.
 */

/** The key the tests' configuration sets, which is not one. */
const KEY = "not-a-key-the-tests-made-it-up";

/** The models the tests' configuration puts the mind and each job on. */
const MODELS = {
  judge: "claude-fable-5-2",
  maker: "claude-sonnet-5-5",
  mind: "claude-haiku-5-5",
  reader: "claude-opus-5-5",
  sleep: "claude-sonnet-5-5",
};

/** What one check costs: 3,000 tokens in and forty out, at the checker's price. */
const A_CHECK = 0.00032;

/** How long the pretend API has a session at work on each turn. */
const AT_WORK_MS = 2000;

/** Longer than the walk from anywhere to anywhere. */
const WALK_MS = 5 * MINUTE;

/** From a morning to the last of its day's sleeps, when the day is gone over. */
const LAST_SLEEP_MS = DAY_MS - SLEEP_MS;

/**
 * What something is on record as having cost. It is a type and not an
 * interface so that it can be what a row of the database is read as.
 */
// oxlint-disable-next-line typescript/consistent-type-definitions -- a row read from SQL has to be a type.
type Cost = {
  model: string | null;
  input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  dollars: number;
};

type Costed = "gifts" | "makes" | "reads" | "sleeps" | "turns";

/** What an hour's checks on what is shown are on record as having cost. */
// oxlint-disable-next-line typescript/consistent-type-definitions -- a row read from SQL has to be a type.
type Checked = { calls: number; input_tokens: number; dollars: number };

/** What each row of a table says it cost, oldest first. */
const costsIn = (sql: SqlStorage, table: Costed): Cost[] =>
  sql
    .exec<Cost>(
      `SELECT model, input_tokens, cached_tokens, output_tokens, dollars
       FROM ${table} ORDER BY rowid`
    )
    .toArray();

/**
 * What the tokens on record come to at a model's price, with anything that
 * is charged for besides tokens. How many of them were written to the cache
 * is not on record, so a test that knows says. It is worked out from the price list, so a
 * job that was priced as another model's would not match it.
 */
const priced = (
  cost: Cost | undefined,
  model: string,
  besides = 0,
  written = 0
): number => {
  const price = PRICES.get(model);

  if (cost === undefined || price === undefined) {
    throw new Error(`Nothing on record can be priced as ${model}.`);
  }

  return (
    costOf(
      {
        cached: cost.cached_tokens,
        input: cost.input_tokens,
        output: cost.output_tokens,
        reasoning: 0,
        written,
      },
      price
    ) + besides
  );
};

/** A pretend Kotako who walks to the patch and says which turn it is. */
const toThePatch = (asked: Asked): Answer => ({
  text: JSON.stringify({
    do: { action: "go_to", place: "clams" },
    thought: `Thought ${asked.turn + 1}.`,
  }),
});

describe("the mind of a world with a key", () => {
  it("takes its turns in a session of this world's, on the mind's model", async () => {
    const pretend = pretendClaude(toThePatch);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("minded"),
      async (agent: CreatureAgent, state) => {
        await agent.onStart();
        agent.useClient(pretend.client);
        await agent.beatAt(nextDayAt(Date.now()));

        return {
          admin: agent.readAdmin(),
          fixtures: loadFixtures(state.storage.sql),
          seed: loadWorld(state.storage.sql)?.seed,
          shown: agent.state,
        };
      }
    );

    const [id] = pretend.api.created.keys();
    const [request] = pretend.api.created.values();

    expect(request).toMatchObject({
      agent: { model: { id: MODELS.mind }, type: "agent_with_overrides" },
      metadata: { purpose: "kotako-mind", world: String(result.seed) },
    });
    // The session is opened with the world's own agent and environment,
    // which were made for it and are named for it.
    expect({
      agents: [...pretend.api.agents.values()],
      environments: pretend.api.environments.size,
      fixtures: result.fixtures,
    }).toMatchObject({
      agents: [{ name: `kotako-${result.seed}` }],
      environments: 1,
      fixtures: { agentId: "agent_1", environmentId: "env_1" },
    });
    // What the mind keeps of its session is kept in the world's own store.
    expect(result.admin).toMatchObject({
      loop: { standIn: false, turns: 1 },
      models: MODELS,
      sessions: { mind: { day: 2, id, stale: false } },
    });
    // What it thought was checked before anyone was shown it.
    expect(pretend.checks.words).toStrictEqual(["Thought 1."]);
    expect(result.shown).toMatchObject({
      creature: { activity: { kind: "walking" } },
      thought: "Thought 1.",
    });
  });

  it("is told who Kotako has become in the instructions its session begins with", async () => {
    const pretend = pretendClaude(toThePatch);

    await runInDurableObject(
      env.CreatureAgent.getByName("grown"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await agent.onStart();
        agent.useClient(pretend.client);
        saveMemory(sql, {
          ...emptyMemory(),
          made: 2,
          skills: [{ id: "s1", madeOn: 1, text: "Push the Mooring door low." }],
          traits: [
            {
              id: "t1",
              madeOn: 1,
              text: "You have grown fond of early starts.",
            },
          ],
        });
        saveQuestions(sql, {
          ...emptyQuestions(),
          made: 1,
          questions: [
            {
              against: 0,
              askedOn: 1,
              borne: 2,
              days: 6,
              deeds: 1,
              id: "q1",
              lastOn: 1,
              stage: "settled",
              text: "Why does the tide go out?",
              view: "The moon pulls it.",
              viewOn: 1,
            },
          ],
        });
        await agent.beatAt(nextDayAt(Date.now()));
      }
    );

    const [id = ""] = pretend.api.created.keys();
    const instructions = pretend.api.session(id).system;

    expect(instructions).toContain("You are Kotako, a small octopus.");
    expect(instructions).toContain("You have grown fond of early starts.");
    expect(instructions).toContain("Push the Mooring door low.");
    // A settled view is told with the question it is a view on.
    expect(instructions).toContain(
      "Why does the tide go out? The moon pulls it."
    );
  });

  it("puts on record what each turn cost as it ends, at the price of its own model", async () => {
    const pretend = pretendClaude(toThePatch);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("paying"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await agent.onStart();
        agent.useClient(pretend.client);
        const morning = nextDayAt(Date.now());
        await agent.beatAt(morning);
        await agent.beatAt(morning + WALK_MS);

        return {
          checks: sql
            .exec<Checked>("SELECT calls, input_tokens, dollars FROM checks")
            .toArray(),
          costs: costsIn(sql, "turns"),
          spent: spentSince(sql, 0),
        };
      }
    );

    const [first, second] = result.costs;

    expect(result.costs).toMatchObject([
      { input_tokens: 3000, model: MODELS.mind, output_tokens: 40 },
      { cached_tokens: 3060, input_tokens: 3400 },
    ]);
    // A session's first turn writes what it read to the cache, and the time
    // the session was at work is charged for on top of the tokens.
    expect(first?.dollars).toBeCloseTo(
      priced(first, MODELS.mind, runningCost(AT_WORK_MS), 2900),
      9
    );
    expect(second?.dollars).toBeCloseTo(
      priced(second, MODELS.mind, runningCost(AT_WORK_MS)),
      9
    );
    // Each thought was checked before it was shown, and a check is a
    // question to a model, so what the two cost is on record as well, in
    // the one line for the hour, and counted in what has been spent.
    expect(result.checks).toMatchObject([{ calls: 2, input_tokens: 6000 }]);
    expect(result.spent).toBeCloseTo(
      (first?.dollars ?? 0) + (second?.dollars ?? 0) + 2 * A_CHECK,
      9
    );
  });

  it("makes its agent and environment again when the ones it remembered have gone", async () => {
    const pretend = pretendClaude(toThePatch);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("forgetful"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await agent.onStart();
        agent.useClient(pretend.client);
        // As after someone has done away with them at Anthropic's end.
        saveFixtures(sql, { agentId: "agent_gone", environmentId: "env_gone" });
        const morning = nextDayAt(Date.now());
        await agent.beatAt(morning);
        const forgotten = loadFixtures(sql);
        await agent.beatAt(morning + WALK_MS);

        return {
          fixtures: loadFixtures(sql),
          forgotten,
          turns: sql
            .exec("SELECT ok, error FROM turns ORDER BY rowid")
            .toArray(),
        };
      }
    );

    // The turn that found them gone failed, and the next made new ones.
    expect(result).toMatchObject({
      fixtures: { agentId: "agent_1", environmentId: "env_1" },
      forgotten: null,
      turns: [
        { error: expect.stringContaining("No agent."), ok: 0 },
        { ok: 1 },
      ],
    });
    expect(pretend.api.created.size).toBe(1);
  });
});

/** A mind that stays at home, where the doorstep is. */
const homebody = (observation: Observation): Action =>
  observation.place === DOORSTEP_PLACE
    ? { minutes: 1, type: "wait" }
    : { place: DOORSTEP_PLACE, type: "go_to" };

const A_PICTURE: Offer = {
  cookie: null,
  from: null,
  kind: "picture",
  name: "Sam",
  note: null,
  picture: tinyJpeg(),
};

const aNote = (note: string): Offer => ({
  cookie: null,
  from: null,
  kind: "note",
  name: "Sam",
  note,
  picture: null,
});

/** A pretend judge that keeps whatever it is shown. */
const keeping = (): Answer => ({
  text: JSON.stringify({
    caption: "A heron on a post.",
    fit: true,
    food: false,
    keep: true,
  }),
});

const JPEG_URL = /^data:image\/jpeg;base64,/u;

/** Has Kotako wake at home and look at the first thing on the doorstep. */
const openPost = async (agent: CreatureAgent): Promise<boolean> => {
  const morning = nextDayAt(Date.now());
  await agent.beatAt(morning);
  const started = agent.startJudging(morning + MINUTE);
  await agent.whenJudged();

  return started;
};

describe("a gift left in a world with a key", () => {
  it("is checked, then looked at by the judge's model", async () => {
    const pretend = pretendClaude(keeping);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("doorstep"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await agent.onStart();
        agent.useClient(pretend.client);
        agent.useMind(scripted(homebody));
        const left = await agent.leaveGift(A_PICTURE);
        const started = await openPost(agent);

        return {
          costs: costsIn(sql, "gifts"),
          gifts: sql
            .exec("SELECT status, outcome, caption FROM gifts")
            .toArray(),
          left: left.answer.ok,
          seed: loadWorld(sql)?.seed,
          started,
        };
      }
    );

    const [cost] = result.costs;

    // The name and the picture were both checked before anything was kept.
    expect(pretend.checks).toMatchObject({
      pictures: [expect.stringMatching(JPEG_URL)],
      words: ["Sam"],
    });
    expect(pretend.asked).toMatchObject([
      { hasImage: true, model: MODELS.judge, session: null },
    ]);
    expect(result.gifts).toStrictEqual([
      { caption: "A heron on a post.", outcome: "kept", status: "judged" },
    ]);
    expect(cost?.dollars).toBeCloseTo(priced(cost, MODELS.judge), 9);
    // It is one question on its own, so no session is opened for it.
    expect({ ...result, opened: pretend.api.created.size }).toMatchObject({
      left: true,
      opened: 0,
      started: true,
    });
  });

  it("is turned away if the check flags it, before any model is asked", async () => {
    const pretend = pretendClaude(keeping);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("guarded"),
      async (agent: CreatureAgent) => {
        await agent.onStart();
        agent.useClient(pretend.client);
        agent.useMind(scripted(homebody));
        const left = await agent.leaveGift(aNote("Something foul."));
        // What an admin makes happen is shown too, so it has the same check.
        const happened = await agent.placeEvent("A foul smell came in.");

        return { answer: left.answer, happened, waiting: agent.readGifts() };
      }
    );

    expect(result).toMatchObject({
      answer: { ok: false, why: "unfit" },
      happened: { ok: false, why: "unfit" },
      waiting: { waiting: 0 },
    });
    expect(pretend.checks.words).toStrictEqual([
      "Sam\nSomething foul.",
      "A foul smell came in.",
    ]);
    expect(pretend.asked).toStrictEqual([]);
  });
});

/** A pretend night's work, which keeps the one memory. */
const dreaming = (): Answer => ({
  text: JSON.stringify({
    memories: [{ revises: null, text: "I stayed in all day." }],
    skills: [],
    trait: null,
  }),
});

describe("a day in a world with a key", () => {
  it("is gone over by the model for sleep", async () => {
    const pretend = pretendClaude(dreaming);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("dreamer"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await agent.onStart();
        agent.useClient(pretend.client);
        agent.useMind(scripted(homebody, "I shall stay in today."));
        const bedtime = nextDayAt(Date.now()) + LAST_SLEEP_MS;
        await agent.beatAt(bedtime - LAST_SLEEP_MS);
        await agent.beatAt(bedtime);
        await agent.beatAt(bedtime + WALK_MS);
        const started = agent.startSleep(bedtime + WALK_MS + 1000);
        await agent.whenRested();

        return {
          costs: costsIn(sql, "sleeps"),
          kept: loadMemory(sql).memories.map((memory) => memory.text),
          seed: loadWorld(sql)?.seed,
          sleeps: sql.exec("SELECT day, status, error FROM sleeps").toArray(),
          started,
        };
      }
    );

    const [cost] = result.costs;

    expect(pretend.asked).toMatchObject([
      { model: MODELS.sleep, session: null },
    ]);
    // The day's diary is what the model is given to go over.
    expect(pretend.asked[0]?.text).toContain("I shall stay in today.");
    expect(result).toMatchObject({
      kept: ["I stayed in all day."],
      sleeps: [{ day: 2, error: null, status: "done" }],
      started: true,
    });
    expect(cost?.dollars).toBeCloseTo(priced(cost, MODELS.sleep), 9);
    expect(pretend.api.created.size).toBe(0);
  });
});

/** A mind that walks to the Mooring and looks something up there. */
const bookish = (observation: Observation): Action =>
  observation.place === "mooring"
    ? { topic: "why the tide goes out", type: "browse" }
    : { place: "mooring", type: "go_to" };

/** A pretend look on the web, which finds a page. */
const searching = (): Answer => ({
  searches: 1,
  text: JSON.stringify({
    subjects: ["tide pools", "crabs"],
    summary: "Tide pools fill when the sea goes out.",
    title: "What lives in a tide pool",
    url: "https://www.example.org/tide-pools",
  }),
});

describe("something looked up in a world with a key", () => {
  it("is looked up by the reader's model, which may search the web", async () => {
    const pretend = pretendClaude(searching);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("reader"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await agent.onStart();
        agent.useClient(pretend.client);
        agent.useMind(scripted(bookish));
        const there = nextDayAt(Date.now()) + WALK_MS;
        await agent.beatAt(there - WALK_MS);
        await agent.beatAt(there);
        const started = agent.startRead();
        await agent.whenRead();

        return {
          costs: costsIn(sql, "reads"),
          reads: sql.exec("SELECT status, site, title FROM reads").toArray(),
          seed: loadWorld(sql)?.seed,
          started,
        };
      }
    );

    const [cost] = result.costs;

    expect(pretend.asked).toMatchObject([
      {
        model: MODELS.reader,
        session: null,
        text: "Kotako wants to know about: why the tide goes out",
        tools: ["web_search"],
      },
    ]);
    expect(result).toMatchObject({
      reads: [
        {
          site: "example.org",
          status: "done",
          title: "What lives in a tide pool",
        },
      ],
      started: true,
    });
    // The search is charged for on top of the tokens.
    expect(cost?.dollars).toBeCloseTo(
      priced(cost, MODELS.reader, WEB_SEARCH_DOLLARS),
      9
    );
  });
});

/** What a mind that wants to make a kite does next. */
const towardsKite = (observation: Observation): Action => {
  if (observation.place !== "wreck") {
    return { place: "wreck", type: "go_to" };
  }

  return observation.workbench?.readyInSeconds === 0
    ? { type: "make", what: "a kite out of leaves" }
    : { minutes: 1, type: "wait" };
};

const KITE = JSON.stringify({
  made: true,
  shows: "A kite of green leaves on a string.",
  title: "Leaf Kite",
});

/** A pretend session that makes a kite and saves a picture of it. */
const kiteMaking = (): Answer => ({
  saves: [{ bytes: tinyPng(), name: PICTURE_NAME }],
  text: KITE,
});

const PNG_URL = /^data:image\/png;base64,/u;

/** A real moment, and how long after one look at a make the next may be. */
const REAL = 1_800_000_000_000;
const LATER = 6000;

describe("something made in a world with a key", () => {
  it("is made by a session on the maker's model, with a small computer of its own", async () => {
    const workshop = pretendClaude(kiteMaking);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("workshop"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await agent.onStart();
        agent.useClient(workshop.client);
        agent.useMind(scripted(towardsKite));
        const morning = nextDayAt(Date.now());
        await agent.beatAt(morning);
        await agent.beatAt(morning + WALK_MS);
        agent.tendMake(REAL);
        await agent.whenMade();
        const making = agent.readAdmin()?.sessions.making;
        agent.tendMake(REAL + LATER);
        await agent.whenMade();
        const stored = await env.PICTURES.head("made/1.png");

        return {
          costs: costsIn(sql, "makes"),
          makes: sql.exec("SELECT status, title, picture FROM makes").toArray(),
          making,
          seed: loadWorld(sql)?.seed,
          stored: stored?.httpMetadata?.contentType,
        };
      }
    );

    const [cost] = result.costs;

    expect([...workshop.api.created.values()]).toMatchObject([
      {
        agent: {
          model: { id: MODELS.maker },
          tools: [{ type: "agent_toolset_20260401" }],
        },
        environment_id: "env_1",
        metadata: { purpose: "kotako-maker", world: String(result.seed) },
      },
    ]);
    // Its small computer can reach where packages are kept and nowhere else.
    expect({
      environments: [...workshop.api.environments.values()],
      messages: workshop.api.messages,
    }).toMatchObject({
      environments: [
        { config: { networking: { type: "limited" }, type: "cloud" } },
      ],
      messages: ["Kotako wants to make: a kite out of leaves"],
    });
    // While it is being made, the admin page says which session is at it.
    expect({ makes: result.makes, making: result.making }).toStrictEqual({
      makes: [{ picture: "made/1.png", status: "done", title: "Leaf Kite" }],
      making: { id: "session_1", what: "a kite out of leaves" },
    });
    // The time the session was at work is charged for on top of the tokens.
    expect(cost?.dollars).toBeCloseTo(
      priced(cost, MODELS.maker, runningCost(AT_WORK_MS), 2900),
      9
    );
    // The picture was checked as a visitor's is before it was kept, and the
    // session was cleared away once what it made had been read.
    expect({
      checked: workshop.checks.pictures,
      deleted: workshop.api.deleted,
      stored: result.stored,
    }).toStrictEqual({
      checked: [expect.stringMatching(PNG_URL)],
      deleted: ["session_1"],
      stored: "image/png",
    });
  });
});

/** An address that is nowhere, whether or not the network can be reached. */
const NOWHERE = "https://api.anthropic.invalid/v1/models";

describe("a world with a key and no pretend API", () => {
  it("is refused the network, so it takes nothing in and spends nothing", async () => {
    const refused = await fetch(NOWHERE);
    const said = await refused.text();

    // What follows asks Anthropic's own address, so it is not gone on with
    // unless asking is sure to be refused.
    if (refused.status !== 403) {
      throw new Error("The tests' Worker is not refused the network.");
    }

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("unswapped"),
      async (agent: CreatureAgent, state) => {
        await agent.onStart();
        // The check on words is asked for with the client the world built
        // for itself, and a check that cannot be made is a fail.
        const left = await agent.leaveGift(aNote("Hello from the mainland!"));

        return {
          answer: left.answer,
          gifts: state.storage.sql
            .exec("SELECT status, outcome FROM gifts")
            .toArray(),
          open: agent.readGifts()?.open,
        };
      }
    );

    expect(env.ANTHROPIC_API_KEY).toBe(KEY);
    expect(said).toBe(`The tests may not reach the network: ${NOWHERE}`);
    expect(result).toStrictEqual({
      answer: { ok: false, why: "unfit" },
      gifts: [{ outcome: "unfit", status: "judged" }],
      open: true,
    });
  });
});
