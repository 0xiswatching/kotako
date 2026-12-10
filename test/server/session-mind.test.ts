import { describe, expect, it, spyOn } from "bun:test";

import type { ActionCall, Turn } from "../../src/server/mind/mind.ts";
import { observe } from "../../src/server/mind/observation.ts";
import type { Observation } from "../../src/server/mind/observation.ts";
import type { SessionState } from "../../src/server/mind/session-mind.ts";
import {
  callIdFor,
  createSessionMind,
  earlierWith,
  unreadable,
} from "../../src/server/mind/session-mind.ts";
import type { Fixed, Fixtures } from "../../src/server/mind/sessions.ts";
import { createFixtures } from "../../src/server/mind/sessions.ts";
import type { ActionResult } from "../../src/world/actions.ts";
import { DAY_MS, HOUR, SECOND } from "../../src/world/clock.ts";
import type { LandmarkId } from "../../src/world/landmarks.ts";
import type { WorldEvent } from "../../src/world/world.ts";
import { createWorld } from "../../src/world/world.ts";
import type {
  Answer,
  Asked,
  FakeApi,
  FakeOptions,
} from "../fake-claude-api.ts";
import { createFakeApi } from "../fake-claude-api.ts";
import { failureOf } from "./failure.ts";

const START = 200 * DAY_MS;
const PRICE = { cached: 0.01, input: 0.1, output: 0.5, written: 0.125 };
const MODEL = "claude-haiku-5-5";

const WORKED: ActionResult = {
  ok: true,
  summary: "Swimming to the Clam Garden.",
};

const WORLD = "world-1";

/** A pretend Kotako who walks to the patch and says which turn it is. */
const toThePatch = (asked: Asked): Answer => ({
  text: JSON.stringify({
    do: { action: "go_to", place: "clams" },
    thought: `Thought ${asked.turn + 1}.`,
  }),
});

interface TurnOptions {
  /** How many of Kotako's days after the start this turn is. */
  day?: number;
  /** What Kotako remembers best, as memory would have it. */
  known?: string[];
  /** The landmarks Kotako has come across by this turn. */
  found?: LandmarkId[];
  /** The questions Kotako carries, as they would be told to a new session. */
  wonders?: string[];
  /** What Kotako keeps coming back to. */
  lasting?: string[];
  /** What has happened since the mind last looked. */
  news?: WorldEvent[];
  /** What there is to do on X, for a Kotako with a name there. */
  x?: Observation["x"];
  heartbeat?: number;
  signal?: AbortSignal;
  result?: ActionResult;
  /** Something that happens just as Kotako's move is made. */
  onAct?: () => void;
}

/** A world's agent and environment on a pretend API, kept only for the test. */
const fixedOn = (api: FakeApi): Fixed => {
  let fixtures: Fixtures | null = null;

  return createFixtures({
    client: api.client,
    memory: {
      load: () => fixtures,
      save: (next) => {
        fixtures = next;
      },
    },
    model: MODEL,
    world: WORLD,
  });
};

/** A mind on a pretend API, with what it remembers kept where it can be seen. */
const setUp = (
  fake: Partial<FakeOptions> = {},
  stored: Partial<SessionState> | null = null
) => {
  const api = createFakeApi({ respond: toThePatch, ...fake });
  const fixed = fixedOn(api);
  let state = stored;
  let traits: string[] = [];
  let name: string | null = null;
  const lines: string[] = [];

  const mind = createSessionMind({
    abilities: () => ({ x: name }),
    client: api.client,
    effort: "low",
    fixed,
    growth: () => ({ skills: [], traits }),
    log: (line) => {
      lines.push(line);
    },
    memory: {
      load: () => state,
      save: (next) => {
        state = next;
      },
    },
    model: MODEL,
    moderate: () => Promise.resolve(true),
    price: PRICE,
    world: WORLD,
  });

  const world = createWorld(1, START);
  const calls: ActionCall[] = [];
  let beats = 0;

  const turn = async (options: TurnOptions = {}): Promise<Turn> => {
    beats = options.heartbeat ?? beats + 1;
    const at = START + (options.day ?? 0) * DAY_MS + beats * SECOND;

    return await mind.takeTurn(
      {
        ...observe(world, at, beats, options.news ?? []),
        found: options.found ?? [],
        known: options.known ?? [],
        lasting: options.lasting ?? [],
        wonders: options.wonders ?? [],
        x: options.x ?? null,
      },
      (call) => {
        calls.push(call);
        options.onAct?.();

        return options.result ?? WORKED;
      },
      options.signal
    );
  };

  /** Changes what the mind remembers, as if it had come to remember it. */
  const alter = (changes: Partial<SessionState>): void => {
    state = { ...state, ...changes };
  };

  /** Changes Kotako, as a night's sleep might. */
  const become = (trait: string): void => {
    traits = [trait];
  };

  /** Gives Kotako a name on X, as an admin signing it in does. */
  const signIn = (handle: string): void => {
    name = handle;
  };

  return {
    alter,
    api,
    become,
    calls,
    fixed,
    lines,
    remembered: () => state,
    signIn,
    turn,
  };
};

/** Opens a session on the pretend API as some other program might have. */
const openStray = async (
  api: FakeApi,
  fixed: Fixed,
  world: string
): Promise<void> => {
  const { agentId, environmentId } = await fixed.get();

  await api.client.beta.sessions.create({
    agent: { id: agentId, type: "agent_with_overrides" },
    environment_id: environmentId,
    metadata: { purpose: "kotako-mind", world },
  });
};

/** A pretend Kotako who says something to itself before saying where to go. */
const musing = (asked: Asked): Answer => ({
  ...toThePatch(asked),
  aside: "Now, where shall I go?",
});

/** A pretend Kotako whose second turn goes wrong at the model's end. */
const failsSecond = (asked: Asked): Answer =>
  asked.turn === 1
    ? { error: "It went wrong.", stop: "retries_exhausted", text: "" }
    : toThePatch(asked);

/** A pretend Kotako whose second turn is never finished. */
const hangsSecond = (asked: Asked): Answer =>
  asked.turn === 1 ? { hangs: true, text: "" } : toThePatch(asked);

/** A pretend Kotako whose second turn runs out of time just as it starts. */
const cutShort =
  (stop: AbortController) =>
  (asked: Asked): Answer => {
    if (asked.turn === 1) {
      stop.abort();
    }

    return toThePatch(asked);
  };

/** A pretend Kotako who thinks the same thing every turn. */
const ofOneMind = (): Answer => ({
  text: JSON.stringify({
    do: { action: "go_to", place: "clams" },
    thought: "Grass again.",
  }),
});

/** How a request to the pretend API fails with no network. */
const noRoute = (): Error => new Error("No route.");

/**
 * Does some work with the console's warnings kept, not printed. The console
 * is put back as it was whether or not the work ends well.
 */
const overhearing = async <Done>(
  work: () => Promise<Done>
): Promise<{ done: Done; warned: string[] }> => {
  const warned: string[] = [];

  const warn = spyOn(console, "warn").mockImplementation((line: string) => {
    warned.push(line);
  });

  try {
    return { done: await work(), warned };
  } finally {
    warn.mockRestore();
  }
};

describe("a mind that is a session", () => {
  it("opens one session and gives it every turn", async () => {
    const { api, calls, turn } = setUp();
    const first = await turn();
    await turn();
    await turn();

    expect(api.created.size).toBe(1);
    expect(api.messages).toHaveLength(3);
    expect(first.thought).toBe("Thought 1.");
    expect(calls.map((call) => call.id)).toStrictEqual([
      "beat-1",
      "beat-2",
      "beat-3",
    ]);
    expect(calls[0]?.action).toStrictEqual({ place: "clams", type: "go_to" });
  });

  it("gives the session the mind's settings and a spending limit", async () => {
    const { api, turn } = setUp();
    await turn();
    const [params] = api.created.values();

    expect(params).toMatchObject({
      agent: {
        id: "agent_1",
        mcp_servers: [],
        model: { effort: "low", id: MODEL },
        skills: [],
        tools: [],
        type: "agent_with_overrides",
      },
      budget: {
        max_list_cost: { amount: "500", currency: "USD" },
        type: "limit",
      },
      environment_id: "env_1",
      metadata: { purpose: "kotako-mind", world: WORLD },
    });
    expect(params?.initial_events).toBeUndefined();
    expect(api.session("session_1").system).toContain(
      "Give your answer as one JSON object and nothing else"
    );
  });

  it("makes the world's agent and environment once, for every session", async () => {
    const { api, turn } = setUp();
    await turn();
    await turn({ day: 1 });

    expect(api.created.size).toBe(2);
    expect(api.agents.size).toBe(1);
    expect(api.environments.size).toBe(1);
  });

  it("tells the model how its last move went", async () => {
    const { api, turn } = setUp();
    await turn();
    await turn({ result: { ok: false, reason: "You are already there." } });
    await turn();

    expect(api.messages[0]).not.toContain("Your last move");
    expect(api.messages[1]).toContain(
      "Your last move worked: Swimming to the Clam Garden."
    );
    expect(api.messages[2]).toContain(
      "Your last move did not work: You are already there."
    );
  });

  it("says what each turn cost as it ends: its tokens and the time at work", async () => {
    const { turn } = setUp({ baseTokens: 8000, tokensPerTurn: 200 });
    const first = await turn();
    const second = await turn();

    expect(first.spend).toMatchObject({
      model: MODEL,
      usage: {
        cached: 0,
        input: 8000,
        output: 40,
        reasoning: 0,
        written: 7900,
      },
    });
    // A hundred tokens read, 7,900 written to the cache and forty written
    // out, and two seconds of a session at eight cents an hour.
    expect(first.spend?.dollars).toBeCloseTo(0.0010175 + 0.08 / 1800, 10);
    expect(second.spend).toMatchObject({
      usage: { cached: 7380, input: 8200, written: 0 },
    });
  });

  it("takes the last thing the model says as its answer", async () => {
    const { calls, turn } = setUp({ respond: musing });
    const first = await turn();

    expect(first.thought).toBe("Thought 1.");
    expect(calls.map((call) => call.id)).toStrictEqual(["beat-1"]);
  });
});

/** Six in the morning on the reef, on the day the tests begin. */
const SIX = START + 6 * HOUR;

const FOUND: WorldEvent = {
  aside: "An old orchard: orange trees in rows.",
  at: SIX,
  kind: "finished",
  text: "Kotako wandered off the track from the Clam Garden and came across the anemone field.",
};

const MADE: WorldEvent = {
  at: SIX + HOUR,
  kind: "made",
  text: "Kotako made \u201Ca wooden wheel\u201D at the workbench in the Wreck.",
};

/** A look round the Clam Garden, and what it showed. */
const looked = (at: number, aside: string): WorldEvent => ({
  aside,
  at,
  kind: "finished",
  text: "Kotako had a good look around the Clam Garden.",
});

describe("what the day has held so far", () => {
  it("keeps what Kotako made, read and came across, as Kotako was told it", () => {
    const read: WorldEvent = {
      at: SIX + 2 * HOUR,
      kind: "read",
      text: "Kotako read \u201COranges\u201D on a site: They ripen in winter.",
    };

    expect(earlierWith([], [FOUND, MADE, read])).toStrictEqual([
      {
        at: SIX,
        latestOf: FOUND.text,
        text: `${FOUND.text} An old orchard: orange trees in rows.`,
      },
      { at: MADE.at, latestOf: null, text: MADE.text },
      { at: read.at, latestOf: null, text: read.text },
    ]);
  });

  it("leaves out the comings and goings of an ordinary day", () => {
    const reached: WorldEvent = {
      at: SIX,
      kind: "arrived",
      text: "Kotako reached the Clam Garden.",
    };

    const fed: WorldEvent = {
      at: SIX + HOUR,
      kind: "finished",
      text: "Kotako cracked one open and ate at the Clam Garden.",
    };

    expect(earlierWith([], [reached, fed])).toStrictEqual([]);
  });

  it("keeps only the last look round a place", () => {
    const first = looked(SIX, "There are no berries on the bushes.");
    const second = looked(SIX + HOUR, "The rabbits have gone to ground.");
    const kept = earlierWith(earlierWith([], [first, MADE]), [second]);

    expect(kept.map((one) => one.at)).toStrictEqual([MADE.at, second.at]);
    expect(kept.at(-1)?.text).toBe(
      "Kotako had a good look around the Clam Garden. The rabbits have gone to ground."
    );
  });

  it("keeps a thing once, however often it is told", () => {
    expect(earlierWith(earlierWith([], [MADE]), [MADE])).toHaveLength(1);
  });

  it("does not grow without end", () => {
    const many = Array.from({ length: 80 }, (_, index) => ({
      ...MADE,
      at: SIX + index * SECOND,
    }));

    const kept = earlierWith([], many);

    expect(kept).toHaveLength(30);
    expect(kept.at(-1)?.at).toBe(many.at(-1)?.at);
  });
});

describe("starting a new session", () => {
  it("tells one started in the middle of a day what the day has held", async () => {
    const { alter, api, turn } = setUp();
    await turn({ news: [FOUND] });
    await turn({ news: [MADE] });
    alter({ inputs: [21_000, 24_000, 22_000] });
    await turn();

    expect(api.created.size).toBe(2);
    expect(api.messages[1]).not.toContain("Earlier today");
    expect(api.messages[2]).toContain(
      [
        "Earlier today:",
        `- 6:00 am: ${FOUND.text} An old orchard: orange trees in rows.`,
        `- 7:00 am: ${MADE.text}`,
      ].join("\n")
    );
  });

  it("does not tell it what it is being told as news this turn", async () => {
    const { alter, api, turn } = setUp();
    await turn({ news: [FOUND] });
    alter({ inputs: [21_000, 24_000, 22_000] });
    await turn({ news: [MADE] });
    const [, second] = api.messages;

    expect(second).toContain("Earlier today:\n- 6:00 am: Kotako wandered off");
    expect(second?.split("a wooden wheel")).toHaveLength(2);
  });

  it("tells news that a failed turn did not take in once, and as news", async () => {
    const { api, remembered, turn } = setUp({
      respond: failsSecond,
    });

    await turn();
    await expect(turn({ news: [MADE] })).rejects.toThrow("It went wrong.");
    await turn({ news: [MADE] });
    const third = api.messages.at(2);

    expect(api.created.size).toBe(2);
    expect(third).toContain("Since you last looked:");
    expect(third).not.toContain("Earlier today");
    expect(third?.split("a wooden wheel")).toHaveLength(2);
    expect(remembered()?.today).toHaveLength(1);
  });

  it("begins each morning with nothing earlier in the day", async () => {
    const { api, remembered, turn } = setUp();
    await turn({ news: [FOUND, MADE] });
    await turn({ day: 1 });

    expect(api.created.size).toBe(2);
    expect(api.messages[1]).not.toContain("Earlier today");
    expect(remembered()?.today).toStrictEqual([]);
  });

  it("does so each morning, and passes on what Kotako was thinking", async () => {
    const { api, turn } = setUp();
    await turn();
    await turn();
    await turn({ day: 1 });

    expect(api.created.size).toBe(2);
    expect(api.deleted).toStrictEqual(["session_1"]);
    expect(api.messages[2]).toContain(
      "Earlier, you were thinking: Thought 1. Thought 2."
    );
  });

  it("passes a thought on once, however often Kotako has had it", async () => {
    const { api, remembered, turn } = setUp({ respond: ofOneMind });
    await turn();
    await turn();
    await turn({ day: 1 });

    expect(remembered()?.thoughts).toStrictEqual(["Grass again."]);
    expect(api.messages[2]?.split("Grass again.")).toHaveLength(2);
  });

  it("does so when the session has grown big", async () => {
    const { alter, api, remembered, turn } = setUp();
    await turn();
    alter({ inputs: [21_000, 24_000, 22_000] });
    await turn();

    expect(api.created.size).toBe(2);
    expect(api.deleted).toStrictEqual(["session_1"]);
    // The new session's size is judged from its own turns alone.
    expect(remembered()?.inputs).toStrictEqual([3000]);
  });

  it("is not taken in by one turn the API counted twice", async () => {
    const { alter, api, turn } = setUp();
    await turn();
    alter({ inputs: [9000, 24_000, 9400] });
    await turn();

    expect(api.created.size).toBe(1);
  });

  it("does so when its settings are not the ones the session was given", async () => {
    const { alter, api, turn } = setUp();
    await turn();
    await turn();
    // As after a change to the persona, or to the model.
    alter({ settings: "earlier" });
    await turn();

    expect(api.created.size).toBe(2);
    expect(api.deleted).toStrictEqual(["session_1"]);
  });

  it("does so when Kotako has changed, with the change in its instructions", async () => {
    const { api, become, turn } = setUp();
    await turn();
    become("You have grown fond of rainy mornings.");
    await turn();

    expect(api.created.size).toBe(2);
    expect(api.deleted).toStrictEqual(["session_1"]);
    expect(api.session("session_2").system).toContain(
      "- You have grown fond of rainy mornings."
    );
  });

  it("does so when Kotako is given a name on X, with what is done there in its instructions and its answers", async () => {
    const { api, signIn, turn } = setUp();
    await turn();
    signIn("kotako_world");
    await turn();
    const first = api.created.get("session_1");
    const second = api.session("session_2").system;

    expect(api.created.size).toBe(2);
    expect(api.deleted).toStrictEqual(["session_1"]);
    expect(JSON.stringify(first)).not.toContain("post");
    expect(second).toContain("goes out under the name @kotako_world");
    expect(second).toContain('- {"action": "post", "text": "…"}');
  });

  it("reminds a new session of what has been written to Kotako on X and not answered", async () => {
    const x = {
      postReadyInSeconds: 0,
      postsLeft: 3,
      repliesLeft: 5,
      waiting: [{ from: "sam", text: "hello from the mainland!" }],
    };

    const { api, turn } = setUp();
    await turn({ x });
    await turn({ x });

    expect(api.messages[0]).toContain(
      "Written to you on X, and not answered:\n- @sam wrote: “hello from the mainland!”"
    );
    expect(api.messages[1]).not.toContain("mainland");
    expect(api.messages[1]).toContain("Not yet answered there (reply): @sam");
  });

  it("reminds a new session of what Kotako remembers best", async () => {
    const { api, turn } = setUp();
    await turn({ known: ["The ferry is often late."] });
    await turn({ known: ["The ferry is often late."] });

    expect(api.messages[0]).toContain(
      "What you remember best: The ferry is often late."
    );
    expect(api.messages[1]).not.toContain("What you remember best");
  });

  it("reminds a new session of what Kotako has found off the tracks", async () => {
    const { api, turn } = setUp();
    await turn({ found: ["fan"] });
    await turn({ found: ["fan"] });

    expect(api.messages[0]).toContain(
      "Off the tracks, you have come across: the great sea fan (a wander from dropoff)."
    );
    expect(api.messages[1]).not.toContain("you have come across");
  });

  it("reminds a new session of what Kotako keeps coming back to", async () => {
    const { api, turn } = setUp();
    await turn({ lasting: ["tides", "kites"] });
    await turn({ lasting: ["tides", "kites"] });

    expect(api.messages[0]).toContain("You keep coming back to: tides, kites.");
    expect(api.messages[1]).not.toContain("You keep coming back to");
  });

  it("reminds a new session of what Kotako has been wondering about", async () => {
    const { api, turn } = setUp();
    await turn({ wonders: ["Where does the ferry go at night?"] });
    await turn({ wonders: ["Where does the ferry go at night?"] });

    expect(api.messages[0]).toContain(
      "Lately you have been wondering: Where does the ferry go at night?"
    );
    expect(api.messages[1]).not.toContain("Lately you have been wondering");
  });

  it("does so after a turn that went wrong", async () => {
    const { api, turn } = setUp({
      respond: failsSecond,
    });

    await turn();
    await expect(turn()).rejects.toThrow(
      "model_overloaded_error: It went wrong."
    );
    await turn();

    expect(api.created.size).toBe(2);
    expect(api.deleted).toStrictEqual(["session_1"]);
  });

  it("does so after an answer it cannot read", async () => {
    const { api, calls, turn } = setUp({
      respond: (asked) =>
        asked.turn === 0 ? { text: "Off to the patch!" } : toThePatch(asked),
    });

    await expect(turn()).rejects.toThrow(
      "The answer was not a JSON object. It was: Off to the patch!"
    );
    await turn();

    expect(calls).toHaveLength(1);
    expect(api.deleted).toStrictEqual(["session_1"]);
  });

  it("says what a turn produced when it ends with no answer", async () => {
    const empty = setUp({ respond: () => ({ text: " " }) });

    const aside = setUp({
      respond: () => ({ aside: "Off to the patch!", text: " " }),
    });

    await expect(empty.turn()).rejects.toThrow(
      "The turn ended with no answer. It produced: 1 span.model_request_start, 1 agent.message, 1 span.model_request_end."
    );
    await expect(aside.turn()).rejects.toThrow(
      "The turn ended with no answer. It produced: 1 span.model_request_start, 2 agent.message, 1 span.model_request_end. The last thing said while working was: Off to the patch!"
    );
    expect(
      unreadable("Unread.", { commentary: null, items: {}, text: "" })
    ).toBe("The turn ended with no answer. It produced: nothing.");
  });
});

describe("a turn that fails", () => {
  it("still says what it cost", async () => {
    const { turn } = setUp({ respond: failsSecond });
    await turn();
    const failure = await failureOf(turn());

    expect(failure.spend).toMatchObject({
      model: MODEL,
      usage: { input: 3400, output: 40 },
    });
  });

  it("leaves the news of the last move for the turn after", async () => {
    const { api, turn } = setUp({
      respond: failsSecond,
    });

    await turn();
    await expect(turn()).rejects.toThrow("It went wrong.");
    await turn();

    expect(api.messages[2]).toContain(
      "Your last move worked: Swimming to the Clam Garden."
    );
  });

  it("gives up when it runs out of time, and leaves that session", async () => {
    const { api, turn } = setUp();
    await turn();
    const failure = await failureOf(turn({ signal: AbortSignal.abort() }));
    await turn();

    expect(failure.message).toBe("Timed out.");
    expect(failure.spend).toBeNull();
    expect(api.created.size).toBe(2);
    expect(api.deleted).toStrictEqual(["session_1"]);
  });

  it("costs nothing when it is cut short before anything came of it", async () => {
    const stop = new AbortController();
    const { turn } = setUp({ respond: cutShort(stop) });
    await turn();
    const failure = await failureOf(turn({ signal: stop.signal }));

    expect(failure.message).toBe("Timed out.");
    expect(failure.spend).toBeNull();
  });

  it("still costs what it had used when it is cut short part-way", async () => {
    const { api, turn } = setUp({ respond: hangsSecond });
    await turn();
    const failure = await failureOf(turn({ signal: AbortSignal.timeout(20) }));
    await turn();

    expect(failure.message).toBe("Timed out.");
    expect(failure.spend).toMatchObject({ usage: { input: 3400 } });
    // The session was still at work, so it is stopped before it is removed.
    expect(api.interrupted).toStrictEqual(["session_1"]);
    expect(api.deleted).toStrictEqual(["session_1"]);
  });
});

describe("after a restart", () => {
  it("carries out a choice already made, without asking again", async () => {
    const { api, calls, remembered, turn } = setUp(
      {},
      {
        decided: {
          action: { place: "shallows", type: "go_to" },
          heartbeat: 7,
          thought: "A paddle, I think.",
        },
        sessionId: "sess_before",
      }
    );

    const again = await turn({ heartbeat: 7 });

    expect(again.thought).toBe("A paddle, I think.");
    expect(calls).toStrictEqual([
      { action: { place: "shallows", type: "go_to" }, id: callIdFor(7) },
    ]);
    expect(api.messages).toStrictEqual([]);
    expect(remembered()?.lastMove).toBe(
      "Your last move worked: Swimming to the Clam Garden."
    );
  });

  it("leaves a session that was part-way through a turn", async () => {
    const { alter, api, remembered, turn } = setUp();
    await turn();
    // The server stopped after the next message went and before any answer.
    alter({ stale: true });
    await turn();

    expect(api.created.size).toBe(2);
    expect(api.deleted).toStrictEqual(["session_1"]);
    expect(remembered()?.stale).toBeFalsy();
  });
});

describe("sessions nobody is using", () => {
  it("are removed each morning, if they are this world's", async () => {
    let longAgo = true;

    const { api, fixed, turn } = setUp({
      createdAt: () => (longAgo ? 0 : Date.now()),
    });

    await openStray(api, fixed, WORLD);
    await openStray(api, fixed, "another-world");
    longAgo = false;
    await turn();

    expect(api.deleted).toStrictEqual(["session_1"]);
    expect(api.open()).toStrictEqual(["session_2", "session_3"]);
  });

  it("are no trouble if they have already gone", async () => {
    const { api, lines, turn } = setUp({}, { sessionId: "sess_gone" });
    await turn();

    expect(api.created.size).toBe(1);
    expect(lines).toStrictEqual([]);
  });

  it("are left alone if they have only just been opened", async () => {
    const { api, fixed, turn } = setUp();
    await openStray(api, fixed, WORLD);
    await turn();

    expect(api.deleted).toStrictEqual([]);
  });

  it("do not hold a turn up when one cannot be removed, which is noted", async () => {
    const { api, lines, turn } = setUp();
    api.fail("sessions.delete", noRoute());
    await turn();
    const next = await turn({ day: 1 });

    expect(next.thought).toBe("Thought 2.");
    expect(api.created.size).toBe(2);
    expect(lines).toStrictEqual([
      "Could not remove session session_1: Error: No route.",
    ]);
  });

  it("do not hold a turn up when they cannot be looked for, which is noted", async () => {
    const { api, lines, turn } = setUp();
    api.fail("sessions.list", noRoute());
    const first = await turn();

    expect(first.thought).toBe("Thought 1.");
    expect(lines).toStrictEqual([
      "Could not look for stray sessions: Error: No route.",
    ]);
  });

  it("are noted on the console by a mind given nowhere else to note them", async () => {
    const api = createFakeApi({ respond: toThePatch });
    api.fail("sessions.list", noRoute());

    const mind = createSessionMind({
      client: api.client,
      effort: "low",
      fixed: fixedOn(api),
      memory: {
        load: () => null,
        save: () => {
          // One turn has nothing to remember for the next.
        },
      },
      model: MODEL,
      moderate: () => Promise.resolve(true),
      price: PRICE,
      world: WORLD,
    });

    const { done, warned } = await overhearing(() =>
      mind.takeTurn(
        observe(createWorld(1, START), START + SECOND, 1, []),
        () => WORKED
      )
    );

    expect(done.thought).toBe("Thought 1.");
    expect(warned).toStrictEqual([
      "Could not look for stray sessions: Error: No route.",
    ]);
  });
});
