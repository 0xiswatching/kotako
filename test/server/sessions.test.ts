import { describe, expect, it } from "bun:test";

import { APIUserAbortError } from "@anthropic-ai/sdk";

import type { Fixtures } from "../../src/server/mind/sessions.ts";
import {
  createFixtures,
  describeError,
  nameSettings,
  openSession,
  overridesFor,
  removeSession,
  removeStrays,
} from "../../src/server/mind/sessions.ts";
import type { FakeApi } from "../fake-claude-api.ts";
import { apiError, createFakeApi } from "../fake-claude-api.ts";

const MODEL = "claude-haiku-5-5";
const WORLD = "7";

const BEING = {
  effort: "low",
  hands: false,
  instructions: "You are an octopus.",
  model: MODEL,
} as const;

/** A world's agent and environment, with what is remembered of them in view. */
const setUp = (kept: Fixtures | null = null) => {
  const api = createFakeApi({ respond: () => ({ text: "Yes." }) });
  let fixtures = kept;
  const lines: string[] = [];

  const fixed = createFixtures({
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

  const open = (api2: FakeApi = api, input?: string) =>
    openSession({
      being: BEING,
      client: api2.client,
      fixed,
      input,
      limitCents: 25,
      metadata: { purpose: "kotako-test", world: WORLD },
    });

  return {
    api,
    fixed,
    lines,
    log: (line: string): void => {
      lines.push(line);
    },
    open,
    remembered: () => fixtures,
  };
};

describe("a world's agent and environment", () => {
  it("are made the first time they are wanted, and remembered", async () => {
    const { api, fixed, remembered } = setUp();
    const first = await fixed.get();
    const second = await fixed.get();

    expect(first).toStrictEqual({ agentId: "agent_1", environmentId: "env_1" });
    expect(second).toBe(first);
    expect(remembered()).toStrictEqual(first);
    expect(api.agents.get("agent_1")).toMatchObject({
      metadata: { world: WORLD },
      model: MODEL,
      name: "kotako-7",
    });
    expect(api.environments.get("env_1")).toMatchObject({
      config: {
        networking: { allow_package_managers: true, type: "limited" },
        packages: { pip: ["pillow"] },
        type: "cloud",
      },
      name: "kotako-7",
    });
  });

  it("are made once, however many ask for them at the same moment", async () => {
    const { api, fixed } = setUp();
    await Promise.all([fixed.get(), fixed.get(), fixed.get()]);

    expect(api.agents.size).toBe(1);
    expect(api.environments.size).toBe(1);
  });

  it("are taken from what is remembered, with nothing asked of the API", async () => {
    const kept = { agentId: "agent_9", environmentId: "env_9" };
    const { api, fixed } = setUp(kept);

    expect(await fixed.get()).toStrictEqual(kept);
    expect(api.calls.size).toBe(0);
  });

  it("are found by their name by a world that has lost what it remembered", async () => {
    const { api, fixed } = setUp();
    await api.client.beta.agents.create({ model: MODEL, name: "someone-else" });
    await api.client.beta.agents.create({ model: MODEL, name: "kotako-7" });
    await api.client.beta.environments.create({ name: "someone-else" });
    await api.client.beta.environments.create({ name: "kotako-7" });

    expect(await fixed.get()).toStrictEqual({
      agentId: "agent_2",
      environmentId: "env_2",
    });
    expect(api.agents.size).toBe(2);
    expect(api.environments.size).toBe(2);
  });

  it("are looked for again by the next to ask, when they could not be had", async () => {
    const { api, fixed } = setUp();
    api.fail("agents.list", apiError(500, "It broke."), 1);

    await expect(fixed.get()).rejects.toThrow("It broke.");
    expect(await fixed.get()).toStrictEqual({
      agentId: "agent_1",
      environmentId: "env_1",
    });
  });
});

describe("what a session is to be", () => {
  it("is said in place of what the agent says, with no tools unless it has hands", () => {
    expect(overridesFor(BEING)).toStrictEqual({
      mcp_servers: [],
      model: { effort: "low", id: MODEL },
      skills: [],
      system: "You are an octopus.",
      tools: [],
      type: "agent_with_overrides",
    });
    expect(overridesFor({ ...BEING, hands: true }).tools).toStrictEqual([
      {
        configs: [
          { enabled: false, name: "web_fetch" },
          { enabled: false, name: "web_search" },
        ],
        default_config: {
          enabled: true,
          permission_policy: { type: "always_allow" },
        },
        type: "agent_toolset_20260401",
      },
    ]);
  });

  it("goes by a short name that changes whenever it does", () => {
    const one = nameSettings(overridesFor(BEING));

    const other = nameSettings(
      overridesFor({ ...BEING, instructions: "You are a crab." })
    );

    expect(one).toMatch(/^[\da-f]+$/u);
    expect(nameSettings(overridesFor(BEING))).toBe(one);
    expect(other).not.toBe(one);
  });
});

describe("opening a session", () => {
  it("opens it for the world's agent, with a limit on what it may spend", async () => {
    const { api, open } = setUp();
    const session = await open();

    expect(session.status).toBe("idle");
    expect(api.created.get(session.id)).toMatchObject({
      agent: { id: "agent_1", system: "You are an octopus." },
      budget: {
        max_list_cost: { amount: "25", currency: "USD" },
        type: "limit",
      },
      environment_id: "env_1",
      metadata: { purpose: "kotako-test", world: WORLD },
      title: "kotako-test",
    });
    expect(api.messages).toStrictEqual([]);
  });

  it("sets it to work at once when there is something to ask", async () => {
    const { api, open } = setUp();
    await open(api, "Make a wheel.");

    expect(api.messages).toStrictEqual(["Make a wheel."]);
  });

  it("has no title for a session that does not say what it is for", async () => {
    const { api, fixed } = setUp();

    const session = await openSession({
      being: BEING,
      client: api.client,
      fixed,
      limitCents: 5,
      metadata: {},
    });

    expect(api.created.get(session.id)?.title).toBeNull();
  });

  it("looks for the agent again when the one it remembered has gone", async () => {
    const { api, open, remembered } = setUp({
      agentId: "agent_gone",
      environmentId: "env_gone",
    });

    await expect(open()).rejects.toThrow("No agent.");
    expect(remembered()).toBeNull();

    const session = await open();

    expect(api.created.get(session.id)).toMatchObject({
      agent: { id: "agent_1" },
    });
  });

  it("keeps what it remembers when opening fails for another reason", async () => {
    const { api, open, remembered } = setUp();
    api.fail("sessions.create", apiError(529, "Too busy."), 1);

    await expect(open()).rejects.toThrow("Too busy.");
    expect(remembered()).toStrictEqual({
      agentId: "agent_1",
      environmentId: "env_1",
    });
  });
});

describe("removing a session", () => {
  it("deletes one that is doing nothing", async () => {
    const { api, lines, log, open } = setUp();
    const session = await open();
    await removeSession(api.client, session.id, log);

    expect(api.deleted).toStrictEqual([session.id]);
    expect(api.interrupted).toStrictEqual([]);
    expect(lines).toStrictEqual([]);
  });

  it("stops one that is at work first", async () => {
    const { api, log, open } = setUp();
    const working = await open();
    const waiting = await open();
    api.session(working.id).status = "running";
    api.session(waiting.id).status = "rescheduling";
    await removeSession(api.client, working.id, log);
    await removeSession(api.client, waiting.id, log);

    expect(api.interrupted).toStrictEqual([working.id, waiting.id]);
    expect(api.deleted).toStrictEqual([working.id, waiting.id]);
  });

  it("is no trouble if it has already gone", async () => {
    const { api, lines, log } = setUp();
    await removeSession(api.client, "session_gone", log);

    expect(lines).toStrictEqual([]);
  });

  it("notes one that could not be removed, and does not throw", async () => {
    const { api, lines, log, open } = setUp();
    const session = await open();
    api.fail("sessions.delete", apiError(500, "It broke."));
    await removeSession(api.client, session.id, log);

    expect(lines).toStrictEqual([
      `Could not remove session ${session.id}: 500 It broke. (type: api_error)`,
    ]);
  });
});

describe("removing strays", () => {
  it("removes the old sessions that carry the labels, and no others", async () => {
    let longAgo = true;

    const api = createFakeApi({
      createdAt: () => (longAgo ? 0 : Date.now()),
      respond: () => ({ text: "Yes." }),
    });

    const fixed = createFixtures({
      client: api.client,
      memory: { load: () => null, save: () => null },
      model: MODEL,
      world: WORLD,
    });

    const open = (purpose: string) =>
      openSession({
        being: BEING,
        client: api.client,
        fixed,
        limitCents: 5,
        metadata: { purpose, world: WORLD },
      });

    const old = await open("kotako-test");
    const other = await open("kotako-other");
    longAgo = false;
    const fresh = await open("kotako-test");
    const lines: string[] = [];

    await removeStrays(
      { client: api.client, fixed },
      { purpose: "kotako-test", world: WORLD },
      60,
      (line) => {
        lines.push(line);
      }
    );

    expect(api.deleted).toStrictEqual([old.id]);
    expect(api.open()).toStrictEqual([other.id, fresh.id]);
    expect(lines).toStrictEqual([]);
  });

  it("notes it when they cannot be looked for, and does not throw", async () => {
    const { api, fixed, lines, log } = setUp();
    api.fail("sessions.list", new TypeError("The socket closed."));
    await removeStrays({ client: api.client, fixed }, {}, 60, log);

    expect(lines).toStrictEqual([
      "Could not look for stray sessions: TypeError: The socket closed.",
    ]);
  });
});

describe("why a request went wrong", () => {
  it("is that it timed out, however the wait was called off", () => {
    const late = new DOMException("The operation timed out.", "TimeoutError");

    expect(describeError(new APIUserAbortError())).toBe("Timed out.");
    expect(describeError(late)).toBe("Timed out.");
  });

  it("is the API's status for it, and what the API said", () => {
    expect(describeError(apiError(429, "Slow down."))).toBe(
      "429 Slow down. (type: api_error)"
    );
  });

  it("is the name of any other error, and what it says", () => {
    expect(describeError(new TypeError("The socket closed."))).toBe(
      "TypeError: The socket closed."
    );
  });

  it("is whatever was thrown, if that was not an error at all", () => {
    expect(describeError("Out of paper.")).toBe("Out of paper.");
  });
});
