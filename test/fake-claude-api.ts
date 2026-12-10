import type Anthropic from "@anthropic-ai/sdk";
import { APIError, APIUserAbortError } from "@anthropic-ai/sdk";
import type { AgentCreateParams } from "@anthropic-ai/sdk/resources/beta/agents/agents";
import type { EnvironmentCreateParams } from "@anthropic-ai/sdk/resources/beta/environments/environments";
import type {
  BetaManagedAgentsStreamSessionEvents,
  EventListParams,
  EventSendParams,
  EventStreamParams,
} from "@anthropic-ai/sdk/resources/beta/sessions/events";
import type {
  SessionCreateParams,
  SessionListParams,
  SessionRetrieveParams,
} from "@anthropic-ai/sdk/resources/beta/sessions/sessions";

/**
 * A pretend Claude API, good enough to run the mind and its jobs against
 * without spending anything. It answers the calls our code makes, sends the
 * events a real session sends, in the order it sends them, and keeps a note
 * of everything it was asked.
 *
 * It only proves our own logic. Whether the real API behaves like this is
 * what the paid test is for.
 */

type SessionEvent = BetaManagedAgentsStreamSessionEvents;

type MessageParams = Anthropic.MessageCreateParamsNonStreaming;

/** What the pretend model is shown. */
export interface Asked {
  /** The words of the message. */
  text: string;
  /** The instructions it was given. */
  system: string;
  model: string;
  /** How many times this API has been asked before, in sessions and out. */
  turn: number;
  hasImage: boolean;
  /** The names of the tools it was given. */
  tools: string[];
  /** The session it was asked in, or null for a question on its own. */
  session: string | null;
}

/** Something a session saves where what it made is kept. */
export interface Saved {
  name: string;
  bytes: Uint8Array;
}

/** How a session can stop without ending its turn. */
type Stop =
  | "budget_reached"
  | "refusal"
  | "requires_action"
  | "retries_exhausted"
  | "terminated";

/** What the pretend model does with it. */
export interface Answer {
  /** The answer. */
  text: string;
  /** Something said before the answer. */
  aside?: string;
  /** In a session: stop this way, in place of ending the turn. */
  stop?: Stop;
  /** In a session: report this error before stopping. */
  error?: string;
  /** In a session: go on working, and never say the turn is over. */
  hangs?: boolean;
  /** In a session: what it saves. */
  saves?: Saved[];
  /** On its own: how many times it searches the web first. */
  searches?: number;
  /** On its own: why it stopped, if not because it had finished. */
  stopReason?: Anthropic.StopReason | null;
}

export interface FakeOptions {
  respond: (asked: Asked) => Answer;
  /** Models the API will not run. */
  rejects?: string[];
  /** Input tokens one request reads on a session's first turn. */
  baseTokens?: number;
  /** How many more each later turn reads. */
  tokensPerTurn?: number;
  /** How long a session is at work on a turn, in milliseconds. */
  worksForMs?: number;
  /** When a session opened now was created, in milliseconds. Left out, now. */
  createdAt?: () => number;
  /** How many times the saved files are asked for before they turn up. */
  filesAfterLists?: number;
}

/** What a request may carry besides its body. */
interface RequestOptions {
  signal?: AbortSignal | null;
  timeout?: number;
}

/** The calls that can be made to fail. */
export type Call =
  | "agents.create"
  | "agents.list"
  | "environments.create"
  | "environments.list"
  | "events.list"
  | "events.send"
  | "events.stream"
  | "files.download"
  | "files.list"
  | "messages.create"
  | "sessions.create"
  | "sessions.delete"
  | "sessions.list"
  | "sessions.retrieve";

interface FakeSession {
  id: string;
  agent: string;
  environment: string;
  createdAt: number;
  metadata: Record<string, string>;
  model: string;
  system: string;
  tools: string[];
  limitCents: number | null;
  status: "idle" | "rescheduling" | "running" | "terminated";
  turns: number;
  events: SessionEvent[];
  /** Whoever is listening for what happens next. */
  listeners: ((events: SessionEvent[]) => void)[];
  files: Saved[];
  listed: number;
  input: number;
  cached: number;
  written: number;
  output: number;
  activeSeconds: number;
}

export interface FakeApi {
  client: Anthropic;
  /** The agents and environments made, by ID. */
  agents: Map<string, AgentCreateParams>;
  environments: Map<string, EnvironmentCreateParams>;
  /** What each session was opened with. */
  created: Map<string, SessionCreateParams>;
  /** Every message sent to a session, in order. */
  messages: string[];
  /** Every question asked on its own, in order. */
  questions: MessageParams[];
  /** What each question on its own was sent with. */
  requests: RequestOptions[];
  deleted: string[];
  interrupted: string[];
  /** The sessions that are still there. */
  open: () => string[];
  /** One session, to look at or to change. */
  session: (id: string) => FakeSession;
  /** Makes a call fail, this many times or from now on. */
  fail: (call: Call, error?: Error, times?: number) => void;
  /** How many times each call was made. */
  calls: Map<Call, number>;
}

const OUTPUT_TOKENS = 40;
const CACHED_SHARE = 0.9;
const MS_PER_SECOND = 1000;

/** Some of a thing, and some of each thing inside it. */
type Part<Whole> = Whole extends readonly (infer Item)[]
  ? Part<Item>[]
  : Whole extends object
    ? { [Key in keyof Whole]?: Part<Whole[Key]> }
    : Whole;

/** Events are built from just the fields our code reads. */
export const event = (fields: Part<SessionEvent>): SessionEvent =>
  // SAFETY: a pretend event has only the fields our code reads, each of the
  // type the real one has, and our code touches no other.
  fields as SessionEvent;

/** A request that has already been called off fails as the real one does. */
const checkGoing = (request: RequestOptions | undefined): void => {
  if (request?.signal?.aborted) {
    throw new APIUserAbortError();
  }
};

// Hands things over one at a time, as a stream or a list from the network
// would. One whose request is called off part-way through fails there, as
// the real one does.
export const toAsync = async function* toAsync<Item>(
  items: Iterable<Item>,
  request?: RequestOptions
): AsyncGenerator<Item> {
  for (const next of items) {
    yield next;
    checkGoing(request);
  }
};

export const apiError = (status: number, message: string): APIError =>
  APIError.generate(
    status,
    { error: { message, type: "api_error" }, type: "error" },
    undefined,
    new Headers()
  );

const notFound = (what: string): APIError => apiError(404, `No ${what}.`);

/**
 * Passes a pretend API off as Anthropic's client, which is what the code
 * under test asks for. It is the one place a pretend thing is called the
 * real one: the client is a class with far more to it, and its calls give a
 * promise of its own kind, so nothing short of the real client has its type.
 */
export const clientWith = <Parts extends object>(parts: Parts): Anthropic =>
  // SAFETY: the code under test reaches the client only through `messages`
  // and `beta`, and only awaits or reads through what those calls give.
  // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- a pretend client has no type in common with the real class, so one assertion cannot say this.
  parts as unknown as Anthropic;

/** What is shown to the model: plain words, or blocks of words and pictures. */
type Shown = string | readonly { type: string; text?: string }[];

type Agent = SessionCreateParams["agent"];

type Model = Extract<Agent, { type: "agent_with_overrides" }>["model"];

const isWords = (
  shown: Shown | MessageParams["system"] | Agent | Model
): shown is string => typeof shown === "string";

/** The words of whatever was shown, and whether a picture came with them. */
const shownIn = (content: Shown): { text: string; hasImage: boolean } =>
  isWords(content)
    ? { hasImage: false, text: content }
    : {
        hasImage: content.some((block) => block.type === "image"),
        text: content.map((block) => block.text ?? "").join(""),
      };

const systemOf = (system: MessageParams["system"]): string => {
  if (system === undefined) {
    return "";
  }

  return isWords(system) ? system : system.map((block) => block.text).join("");
};

const at = (ms: number): string => new Date(ms).toISOString();

/** Something that never comes, as an answer that hangs never does. */
const never = (): Promise<never> =>
  // oxlint-disable-next-line promise/avoid-new -- nothing ever comes of it.
  new Promise<never>(() => {
    // Left unsettled.
  });

/** Waits for something, or for the request to be called off. */
const orCalledOff = async <Value>(
  waiting: Promise<Value>,
  request: RequestOptions | undefined
): Promise<Value> => {
  const signal = request?.signal;

  if (!signal) {
    return await waiting;
  }

  checkGoing(request);

  // oxlint-disable-next-line promise/avoid-new -- an abort has no promise form here.
  const calledOff = new Promise<never>((_resolve, reject) => {
    signal.addEventListener("abort", () => {
      reject(new APIUserAbortError());
    });
  });

  return await Promise.race([waiting, calledOff]);
};

export const createFakeApi = (options: FakeOptions): FakeApi => {
  const base = options.baseTokens ?? 3000;
  const growth = options.tokensPerTurn ?? 400;
  const worksFor = options.worksForMs ?? 2000;
  const sessions = new Map<string, FakeSession>();
  const failing = new Map<Call, { error: Error; times: number }>();
  let asked = 0;
  const made = new Map<string, number>();
  let tick = Date.UTC(2026, 0, 1);

  const api: Omit<FakeApi, "client"> = {
    agents: new Map(),
    calls: new Map(),
    created: new Map(),
    deleted: [],
    environments: new Map(),
    fail: (call, error = apiError(500, "It broke."), times = Infinity) => {
      failing.set(call, { error, times });
    },
    interrupted: [],
    messages: [],
    open: () => [...sessions.keys()],
    questions: [],
    requests: [],
    session: (id) => {
      const found = sessions.get(id);

      if (!found) {
        throw notFound("session");
      }

      return found;
    },
  };

  /** Counts a call, and fails it if it has been set to fail. */
  const begin = (call: Call, request?: RequestOptions): void => {
    api.calls.set(call, (api.calls.get(call) ?? 0) + 1);
    checkGoing(request);
    const set = failing.get(call);

    if (set && set.times > 0) {
      set.times -= 1;
      throw set.error;
    }
  };

  const refuse = (model: string): void => {
    if (options.rejects?.includes(model)) {
      throw apiError(400, `The model "${model}" is not one that can be used.`);
    }
  };

  /** Runs one turn of a session, and returns the events it produced. */
  const run = (session: FakeSession, text: string): SessionEvent[] => {
    const answer = options.respond({
      hasImage: false,
      model: session.model,
      session: session.id,
      system: session.system,
      text,
      tools: session.tools,
      turn: asked,
    });

    asked += 1;
    const read = base + growth * session.turns;
    const cached = session.turns === 0 ? 0 : Math.floor(read * CACHED_SHARE);
    const written = session.turns === 0 ? read - 100 : 0;
    session.turns += 1;
    session.input += read - cached - written;
    session.cached += cached;
    session.written += written;
    session.output += OUTPUT_TOKENS;
    session.files.push(...(answer.saves ?? []));
    const from = tick;
    tick += worksFor;

    const events: SessionEvent[] = [
      event({ processed_at: at(from), type: "session.status_running" }),
      event({ type: "span.model_request_start" }),
    ];

    if (answer.aside !== undefined) {
      events.push(
        event({
          content: [{ text: answer.aside, type: "text" }],
          type: "agent.message",
        })
      );
    }

    if (answer.text !== "") {
      events.push(
        event({
          content: [{ text: answer.text, type: "text" }],
          type: "agent.message",
        })
      );
    }

    events.push(
      event({
        is_error: false,
        model_usage: {
          cache_creation_input_tokens: written,
          cache_read_input_tokens: cached,
          input_tokens: read - cached - written,
          output_tokens: OUTPUT_TOKENS,
        },
        type: "span.model_request_end",
      })
    );

    if (answer.error !== undefined) {
      events.push(
        event({
          error: { message: answer.error, type: "model_overloaded_error" },
          type: "session.error",
        })
      );
    }

    if (answer.hangs) {
      session.status = "running";

      return events;
    }

    session.activeSeconds += worksFor / MS_PER_SECOND;

    if (answer.stop === "terminated") {
      session.status = "terminated";
      events.push(
        event({ processed_at: at(tick), type: "session.status_terminated" })
      );

      return events;
    }

    session.status = "idle";
    events.push(
      event({
        processed_at: at(tick),
        stop_reason: { type: answer.stop ?? "end_turn" },
        type: "session.status_idle",
      })
    );

    return events;
  };

  /** Runs a turn and tells whoever is listening what happened. */
  const take = (session: FakeSession, text: string): void => {
    api.messages.push(text);
    const events = run(session, text);
    session.events.push(...events);
    const listeners = session.listeners.splice(0);

    for (const tell of listeners) {
      tell(events);
    }
  };

  const view = (session: FakeSession) => ({
    agent: { id: session.agent },
    created_at: at(session.createdAt),
    environment_id: session.environment,
    id: session.id,
    metadata: session.metadata,
    status: session.status,
    type: "session",
    usage: {
      active_seconds: session.activeSeconds,
      cache_creation: { ephemeral_5m_input_tokens: session.written },
      cache_read_input_tokens: session.cached,
      input_tokens: session.input,
      output_tokens: session.output,
    },
  });

  /** A new ID: the first agent is agent_1, the first session session_1. */
  const named = (prefix: string): string => {
    const count = (made.get(prefix) ?? 0) + 1;
    made.set(prefix, count);

    return `${prefix}_${count}`;
  };

  const agents = {
    create: async (params: AgentCreateParams) => {
      begin("agents.create");
      await Promise.resolve();
      const id = named("agent");
      api.agents.set(id, params);

      return { id, name: params.name, version: 1 };
    },
    list: () => {
      begin("agents.list");

      return toAsync(
        [...api.agents].map(([id, { name }]) => ({ id, name, version: 1 }))
      );
    },
  };

  const environments = {
    create: async (params: EnvironmentCreateParams) => {
      begin("environments.create");
      await Promise.resolve();
      const id = named("env");
      api.environments.set(id, params);

      return { id, name: params.name };
    },
    list: () => {
      begin("environments.list");

      return toAsync(
        [...api.environments].map(([id, { name }]) => ({ id, name }))
      );
    },
  };

  const events = {
    list: (id: string, _params?: EventListParams, request?: RequestOptions) => {
      begin("events.list", request);

      return toAsync([...api.session(id).events], request);
    },
    send: async (
      id: string,
      params: EventSendParams,
      request?: RequestOptions
    ) => {
      begin("events.send", request);
      await Promise.resolve();
      const session = api.session(id);

      for (const sent of params.events) {
        if (sent.type === "user.interrupt") {
          api.interrupted.push(id);
          session.status = "idle";
        }

        if (sent.type === "user.message") {
          take(session, shownIn(sent.content).text);
        }
      }

      return { data: [] };
    },
    stream: async (
      id: string,
      _params?: EventStreamParams,
      request?: RequestOptions
    ) => {
      begin("events.stream", request);
      await Promise.resolve();
      const session = api.session(id);

      // Whoever opens a stream is listening from this moment, and not from
      // when the first event is asked for. What happened before is not sent.
      // oxlint-disable-next-line promise/avoid-new -- a listener has no promise form here.
      const next = new Promise<SessionEvent[]>((resolve) => {
        session.listeners.push(resolve);
      });

      return (async function* follow(): AsyncGenerator<SessionEvent> {
        yield* toAsync(await orCalledOff(next, request), request);

        // A stream goes on until it is closed. One whose turn never ends is
        // only ever left by being called off.
        if (session.status === "running") {
          await orCalledOff(never(), request);
        }
      })();
    },
  };

  const sessionsApi = {
    create: async (params: SessionCreateParams, request?: RequestOptions) => {
      begin("sessions.create", request);
      await Promise.resolve();
      const { agent } = params;

      if (isWords(agent) || agent.type !== "agent_with_overrides") {
        throw apiError(
          400,
          "The pretend API only opens sessions that say what they are to be."
        );
      }

      if (!api.agents.has(agent.id)) {
        throw notFound("agent");
      }

      if (!api.environments.has(params.environment_id ?? "")) {
        throw notFound("environment");
      }

      const model = isWords(agent.model)
        ? agent.model
        : (agent.model?.id ?? "");

      refuse(model);
      const id = named("session");
      const amount = params.budget?.max_list_cost.amount;

      const session: FakeSession = {
        activeSeconds: 0,
        agent: agent.id,
        cached: 0,
        createdAt: options.createdAt?.() ?? Date.now(),
        environment: params.environment_id ?? "",
        events: [],
        files: [],
        id,
        input: 0,
        limitCents: amount === undefined ? null : Number(amount),
        listed: 0,
        listeners: [],
        metadata: params.metadata ?? {},
        model,
        output: 0,
        status: "idle",
        system: agent.system ?? "",
        tools: (agent.tools ?? []).map((tool) => tool.type),
        turns: 0,
        written: 0,
      };

      sessions.set(id, session);
      api.created.set(id, params);

      for (const first of params.initial_events ?? []) {
        if (first.type === "user.message") {
          take(session, shownIn(first.content).text);
        }
      }

      return view(session);
    },
    delete: async (id: string) => {
      begin("sessions.delete");
      await Promise.resolve();
      api.session(id);
      sessions.delete(id);
      api.deleted.push(id);

      return { id, type: "session_deleted" };
    },
    events,
    list: (params: SessionListParams = {}) => {
      begin("sessions.list");
      const before = params["created_at[lt]"];

      return toAsync(
        [...sessions.values()].flatMap((session) =>
          (params.agent_id === undefined ||
            session.agent === params.agent_id) &&
          (before === undefined || at(session.createdAt) < before)
            ? [view(session)]
            : []
        )
      );
    },
    retrieve: async (
      id: string,
      _params?: SessionRetrieveParams,
      request?: RequestOptions
    ) => {
      begin("sessions.retrieve", request);
      await Promise.resolve();

      return view(api.session(id));
    },
  };

  const files = {
    download: async (id: string) => {
      begin("files.download");
      await Promise.resolve();
      const [sessionId = "", index = ""] = id.split("/");
      const saved = api.session(sessionId).files[Number(index)];

      if (!saved) {
        throw notFound("file");
      }

      return new Response(saved.bytes);
    },
    list: (params: { scope_id?: string; betas?: string[] }) => {
      begin("files.list");
      const session = api.session(params.scope_id ?? "");
      session.listed += 1;
      const there = session.listed > (options.filesAfterLists ?? 0);

      return toAsync(
        (there ? session.files : []).map((saved, index) => ({
          filename: saved.name,
          id: `${session.id}/${index}`,
          size_bytes: saved.bytes.length,
        }))
      );
    },
  };

  const messages = {
    create: async (params: MessageParams, request?: RequestOptions) => {
      begin("messages.create", request);
      await Promise.resolve();
      refuse(params.model);
      api.questions.push(params);
      api.requests.push(request ?? {});
      const shown = shownIn(params.messages.at(-1)?.content ?? "");

      const answer = options.respond({
        ...shown,
        model: params.model,
        session: null,
        system: systemOf(params.system),
        tools: (params.tools ?? []).map((tool) =>
          "name" in tool ? tool.name : tool.type
        ),
        turn: asked,
      });

      asked += 1;

      if (answer.hangs) {
        await orCalledOff(never(), request);
      }

      const searches = answer.searches ?? 0;

      const looked = Array.from({ length: searches }, (_unused, index) => [
        { id: `search_${index}`, name: "web_search", type: "server_tool_use" },
        { tool_use_id: `search_${index}`, type: "web_search_tool_result" },
      ]).flat();

      return {
        content: [
          ...(answer.aside === undefined
            ? []
            : [{ text: answer.aside, type: "text" }]),
          ...looked,
          { text: answer.text, type: "text" },
        ],
        stop_reason:
          answer.stopReason === undefined ? "end_turn" : answer.stopReason,
        usage: {
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 0,
          input_tokens: base,
          output_tokens: OUTPUT_TOKENS,
          ...(searches > 0 && {
            server_tool_use: { web_search_requests: searches },
          }),
        },
      };
    },
  };

  return {
    ...api,
    client: clientWith({
      beta: { agents, environments, files, sessions: sessionsApi },
      messages,
    }),
  };
};
