import type Anthropic from "@anthropic-ai/sdk";
import { APIError, APIUserAbortError } from "@anthropic-ai/sdk";
import type { BetaManagedAgentsAgentToolset20260401Params } from "@anthropic-ai/sdk/resources/beta/agents/agents";
import type { BetaCloudConfigParams } from "@anthropic-ai/sdk/resources/beta/environments/environments";
import type {
  BetaManagedAgentsAgentWithOverridesParams,
  BetaManagedAgentsSession,
} from "@anthropic-ai/sdk/resources/beta/sessions/sessions";

import type { Effort } from "./ask-once.ts";

/**
 * What every session on Claude Managed Agents has in common, whoever opens
 * it: Kotako's mind, which is one long session, and the making of a thing,
 * which is a short one with a small computer to itself.
 *
 * A session cannot be opened by itself. It is opened for an agent that is
 * already there, in an environment that is already there, and both are kept
 * by Anthropic until they are done away with. So each world has one agent
 * and one environment of its own, made the first time either is wanted and
 * remembered from then on. What a session is to be (its model, its
 * instructions and its tools) is said when the session is opened, in place
 * of whatever the agent says.
 */

/** The status the API gives for something that is not there. */
const NOT_FOUND = 404;

export const describeError = (cause: unknown): string => {
  // The only thing that aborts a request here is a turn running out of time.
  if (cause instanceof APIUserAbortError) {
    return "Timed out.";
  }

  // The message of an API error already begins with its status.
  if (cause instanceof APIError) {
    return cause.message;
  }

  if (cause instanceof Error) {
    return cause.name === "TimeoutError"
      ? "Timed out."
      : `${cause.name}: ${cause.message}`;
  }

  return String(cause);
};

/** Whether an error says that what was asked for is not there. */
const isMissing = (cause: unknown): boolean =>
  cause instanceof APIError && cause.status === NOT_FOUND;

/** The agent and the environment a world's sessions are opened with. */
export interface Fixtures {
  agentId: string;
  environmentId: string;
}

/** Where a world keeps the names of its agent and its environment. */
export interface FixtureMemory {
  load: () => Fixtures | null;
  save: (fixtures: Fixtures | null) => void;
}

export interface FixtureOptions {
  client: Anthropic;
  /** A name for this world, which its agent and environment go by. */
  world: string;
  /** The model the agent is made with. A session names its own. */
  model: string;
  memory: FixtureMemory;
}

/** A world's agent and environment, made if they are not there yet. */
export interface Fixed {
  get: () => Promise<Fixtures>;
  /**
   * Forgets them, so that the next call to `get` looks for them afresh. It
   * is for when one has been done away with behind the world's back.
   */
  forget: () => void;
}

/**
 * The environment's small computer can reach the places packages are fetched
 * from and nowhere else, and comes with Pillow, which is what a thing is
 * drawn with.
 */
const ENVIRONMENT_CONFIG: BetaCloudConfigParams = {
  networking: { allow_package_managers: true, type: "limited" },
  packages: { pip: ["pillow"] },
  type: "cloud",
};

export const createFixtures = (options: FixtureOptions): Fixed => {
  const { client, memory, world } = options;
  const name = `kotako-${world}`;
  let finding: Promise<Fixtures> | null = null;

  /** The world's agent, if it has been made before and is still there. */
  const agentThere = async (): Promise<string | null> => {
    for await (const agent of client.beta.agents.list()) {
      if (agent.name === name) {
        return agent.id;
      }
    }

    return null;
  };

  const environmentThere = async (): Promise<string | null> => {
    for await (const environment of client.beta.environments.list()) {
      if (environment.name === name) {
        return environment.id;
      }
    }

    return null;
  };

  const makeAgent = async (): Promise<string> => {
    const made = await client.beta.agents.create({
      description:
        "Kotako, an octopus on a reef. Each session says what it is to be.",
      metadata: { world },
      model: options.model,
      name,
    });

    return made.id;
  };

  const makeEnvironment = async (): Promise<string> => {
    const made = await client.beta.environments.create({
      config: ENVIRONMENT_CONFIG,
      description: "Where Kotako's sessions run.",
      metadata: { world },
      name,
    });

    return made.id;
  };

  /**
   * Finds the two, and makes whichever is not there. A world that has lost
   * what it remembered finds the ones it made before by their name, and so
   * never makes a second of either.
   */
  const find = async (): Promise<Fixtures> => {
    const kept = memory.load();

    if (kept !== null) {
      return kept;
    }

    const [agentId, environmentId] = await Promise.all([
      agentThere(),
      environmentThere(),
    ]);

    const fixtures = {
      agentId: agentId ?? (await makeAgent()),
      environmentId: environmentId ?? (await makeEnvironment()),
    };

    memory.save(fixtures);

    return fixtures;
  };

  return {
    forget: () => {
      finding = null;
      memory.save(null);
    },
    get: async () => {
      finding ??= find();

      try {
        return await finding;
      } catch (error) {
        // The next one to ask tries again.
        finding = null;
        throw error;
      }
    },
  };
};

/** What a session is to be, in place of what its agent says. */
export interface Being {
  model: string;
  effort: Effort;
  instructions: string;
  /** Whether it is given the small computer's tools: a shell and files. */
  hands: boolean;
}

type Overrides = Omit<BetaManagedAgentsAgentWithOverridesParams, "id">;

/** The small computer's tools, with nothing that reaches the web. */
const HANDS: BetaManagedAgentsAgentToolset20260401Params = {
  configs: [
    { enabled: false, name: "web_fetch" },
    { enabled: false, name: "web_search" },
  ],
  default_config: {
    enabled: true,
    permission_policy: { type: "always_allow" },
  },
  type: "agent_toolset_20260401",
};

/** The settings a session is opened with. */
export const overridesFor = (being: Being): Overrides => ({
  mcp_servers: [],
  model: { effort: being.effort, id: being.model },
  skills: [],
  system: being.instructions,
  tools: being.hands ? [HANDS] : [],
  type: "agent_with_overrides",
});

const HASH_START = 7;
const HASH_STEP = 31;
const HASH_SIZE = 2_147_483_647;
const HEX = 16;

/**
 * A short name for some settings, which is a different one whenever they
 * change. A session keeps the instructions it was opened with, so a change
 * to Kotako's persona only takes hold in a new one.
 */
export const nameSettings = (settings: Overrides): string => {
  let hash = HASH_START;

  for (const character of JSON.stringify(settings)) {
    hash = (hash * HASH_STEP + (character.codePointAt(0) ?? 0)) % HASH_SIZE;
  }

  return hash.toString(HEX);
};

export interface OpenOptions {
  client: Anthropic;
  fixed: Fixed;
  being: Being;
  /** Says what the session is for, so that a stray one can be found. */
  metadata: Record<string, string>;
  /** The most the session may spend, in cents. Anthropic holds it to that. */
  limitCents: number;
  /** What to ask as it opens, if it is to begin work at once. */
  input?: string;
  signal?: AbortSignal;
}

/**
 * Opens a session. With something to ask, it is at work from the moment it
 * opens. With nothing, it waits to be told something.
 */
export const openSession = async (
  options: OpenOptions
): Promise<BetaManagedAgentsSession> => {
  const { client, fixed, input } = options;
  const { agentId, environmentId } = await fixed.get();

  try {
    return await client.beta.sessions.create(
      {
        agent: { ...overridesFor(options.being), id: agentId },
        budget: {
          max_list_cost: {
            amount: String(options.limitCents),
            currency: "USD",
          },
          type: "limit",
        },
        environment_id: environmentId,
        ...(input !== undefined && {
          initial_events: [
            { content: [{ text: input, type: "text" }], type: "user.message" },
          ],
        }),
        metadata: options.metadata,
        title: options.metadata.purpose ?? null,
      },
      { signal: options.signal }
    );
  } catch (error) {
    // The agent or the environment has gone, so they are looked for again.
    if (isMissing(error)) {
      fixed.forget();
    }

    throw error;
  }
};

/** Stops whatever a session is doing and deletes it. It never throws. */
export const removeSession = async (
  client: Anthropic,
  id: string,
  log: (line: string) => void
): Promise<void> => {
  const { sessions } = client.beta;

  try {
    const found = await sessions.retrieve(id);

    if (found.status === "running" || found.status === "rescheduling") {
      await sessions.events.send(id, { events: [{ type: "user.interrupt" }] });
    }

    await sessions.delete(id);
  } catch (error) {
    // One that has already gone is as removed as it can be.
    if (!isMissing(error)) {
      log(`Could not remove session ${id}: ${describeError(error)}`);
    }
  }
};

const MS_PER_SECOND = 1000;

/**
 * Removes the sessions of a world's agent that carry these labels and were
 * opened longer ago than a number of seconds. A request to open a session
 * can fail on our side and still open one, and a session whose owner was
 * stopped half-way is still there. It never throws.
 */
export const removeStrays = async (
  { client, fixed }: Pick<OpenOptions, "client" | "fixed">,
  metadata: Record<string, string>,
  olderThanSeconds: number,
  log: (line: string) => void
): Promise<void> => {
  try {
    const { agentId } = await fixed.get();
    const wanted = Object.entries(metadata);
    const strays: string[] = [];

    const before = new Date(
      Date.now() - olderThanSeconds * MS_PER_SECOND
    ).toISOString();

    for await (const session of client.beta.sessions.list({
      agent_id: agentId,
      "created_at[lt]": before,
    })) {
      if (wanted.every(([key, value]) => session.metadata[key] === value)) {
        strays.push(session.id);
      }
    }

    await Promise.all(strays.map((id) => removeSession(client, id, log)));
  } catch (error) {
    log(`Could not look for stray sessions: ${describeError(error)}`);
  }
};
