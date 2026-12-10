import { describe, expect, it } from "bun:test";

import { APIUserAbortError } from "@anthropic-ai/sdk";

import type { SessionEvent } from "../../src/server/mind/turn.ts";
import { CutShortError, followTurn } from "../../src/server/mind/turn.ts";
import { event, toAsync } from "../fake-claude-api.ts";

const running = event({
  processed_at: "2026-01-01T00:00:00.000Z",
  type: "session.status_running",
});

const asked = event({ type: "span.model_request_start" });

const said = (text: string): SessionEvent =>
  event({ content: [{ text, type: "text" }], type: "agent.message" });

const answered = event({
  is_error: false,
  model_usage: {
    cache_creation_input_tokens: 50,
    cache_read_input_tokens: 1000,
    input_tokens: 150,
    output_tokens: 30,
  },
  type: "span.model_request_end",
});

type Why =
  | "budget_reached"
  | "end_turn"
  | "refusal"
  | "requires_action"
  | "retries_exhausted";

const idle = (why: Why = "end_turn"): SessionEvent =>
  event({
    processed_at: "2026-01-01T00:00:03.000Z",
    stop_reason: { type: why },
    type: "session.status_idle",
  });

const wentWrong = event({
  error: { message: "Too busy.", type: "model_overloaded_error" },
  type: "session.error",
});

const ended = event({
  processed_at: "2026-01-01T00:00:01.500Z",
  type: "session.status_terminated",
});

const follow = (events: SessionEvent[]) =>
  followTurn({ events: toAsync(events) });

// A stream that breaks after what it has already handed over.
const breaking = async function* breaking(
  events: SessionEvent[]
): AsyncGenerator<SessionEvent> {
  yield* events;

  throw new APIUserAbortError();
};

/** How following a turn failed. Following that ends well fails the test. */
const cutShort = async (
  events: AsyncIterable<SessionEvent>
): Promise<CutShortError> => {
  try {
    await followTurn({ events });
  } catch (error) {
    if (error instanceof CutShortError) {
      return error;
    }
  }

  throw new Error("The turn was followed to its end.");
};

describe("following a turn", () => {
  it("returns the answer, what it used and how long the session worked", async () => {
    const outcome = await follow([
      running,
      asked,
      said('{"do":{"action":"wait","minutes":5},"thought":""}'),
      answered,
      idle(),
    ]);

    expect(outcome).toStrictEqual({
      commentary: null,
      error: null,
      items: {
        "agent.message": 1,
        "span.model_request_end": 1,
        "span.model_request_start": 1,
      },
      runningMs: 3000,
      status: "completed",
      text: '{"do":{"action":"wait","minutes":5},"thought":""}',
      usage: {
        cached: 1000,
        input: 1200,
        output: 30,
        reasoning: 0,
        written: 50,
      },
    });
  });

  it("adds up every request the turn made of the model", async () => {
    const outcome = await follow([
      running,
      asked,
      answered,
      asked,
      said("Done."),
      answered,
      idle(),
    ]);

    expect(outcome.usage).toMatchObject({ input: 2400, output: 60 });
  });

  it("takes the last thing said for the answer, and keeps what came before it", async () => {
    const outcome = await follow([
      running,
      said("Let me see."),
      said("The answer."),
      idle(),
    ]);

    expect(outcome.text).toBe("The answer.");
    expect(outcome.commentary).toBe("Let me see.");
  });

  it("reads only the words of what was said", async () => {
    const outcome = await follow([
      running,
      event({
        content: [{ type: "redacted" }, { text: "A picture.", type: "text" }],
        type: "agent.message",
      }),
      idle(),
    ]);

    expect(outcome.text).toBe("A picture.");
  });

  it("has an empty answer for a turn in which nothing was said", async () => {
    const outcome = await follow([running, idle()]);

    expect(outcome.text).toBe("");
    expect(outcome.status).toBe("completed");
  });

  it("is not ended by the session being idle before the turn starts", async () => {
    const outcome = await follow([idle(), running, said("Later."), idle()]);

    expect(outcome.text).toBe("Later.");
  });

  it("says when the turn has begun, once", async () => {
    let begun = 0;

    await followTurn({
      events: toAsync([running, running, said("Yes."), idle()]),
      onBegun: () => {
        begun += 1;
      },
    });

    expect(begun).toBe(1);
  });

  it("has begun once the agent is seen at work, whether or not the session said so", async () => {
    let begun = 0;

    const outcome = await followTurn({
      events: toAsync([idle(), asked, said("Yes."), answered, idle()]),
      onBegun: () => {
        begun += 1;
      },
    });

    expect(outcome).toMatchObject({
      runningMs: 0,
      status: "completed",
      text: "Yes.",
    });
    expect(begun).toBe(1);
  });

  it("takes no notice of what it has no use for", async () => {
    const outcome = await follow([
      running,
      event({ type: "agent.thinking" }),
      said("Yes."),
      idle(),
    ]);

    expect(outcome.items).toStrictEqual({
      "agent.message": 1,
      "agent.thinking": 1,
    });
  });

  it("counts no time for a turn whose times cannot be read", async () => {
    const outcome = await follow([
      event({ processed_at: "then", type: "session.status_running" }),
      said("Yes."),
      idle(),
    ]);

    expect(outcome.runningMs).toBe(0);
  });
});

describe("a turn read back from a session set to work as it opened", () => {
  it("has already begun, and has no time of its own", async () => {
    const outcome = await followTurn({
      events: toAsync([asked, said("Made."), answered, idle()]),
      underWay: true,
    });

    expect(outcome).toMatchObject({
      runningMs: 0,
      status: "completed",
      text: "Made.",
    });
  });
});

describe("a turn that does not end as it should", () => {
  it("fails, and says why the session stopped", async () => {
    const refused = await follow([running, idle("refusal")]);
    const spent = await follow([running, idle("budget_reached")]);
    const waiting = await follow([running, idle("requires_action")]);
    const gaveUp = await follow([running, idle("retries_exhausted")]);

    expect(refused).toMatchObject({
      error: "The model would not answer.",
      status: "failed",
    });
    expect(spent.error).toBe("The session reached its spending limit.");
    expect(waiting.error).toBe(
      "The session is waiting on a tool it was never given."
    );
    expect(gaveUp.error).toBe("The session gave up after trying again.");
  });

  it("gives the session's own reason, if it gave one", async () => {
    const outcome = await follow([
      running,
      answered,
      wentWrong,
      idle("retries_exhausted"),
    ]);

    expect(outcome).toMatchObject({
      error: "model_overloaded_error: Too busy.",
      status: "failed",
      usage: { input: 1200 },
    });
  });

  it("is not failed by an error the session got over", async () => {
    const outcome = await follow([running, wentWrong, said("Yes."), idle()]);

    expect(outcome).toMatchObject({ error: null, status: "completed" });
  });

  it("fails when the session ends, with its reason if it gave one", async () => {
    const plain = await follow([running, ended]);
    const reasoned = await follow([running, wentWrong, ended]);

    expect(plain).toMatchObject({
      error: "The session ended.",
      runningMs: 1500,
      status: "failed",
    });
    expect(reasoned.error).toBe("model_overloaded_error: Too busy.");
  });
});

describe("a turn that is not followed to its end", () => {
  it("is cut short when the events stop first, with what it had used", async () => {
    const failure = await cutShort(toAsync([running, answered]));

    expect(failure.name).toBe("CutShortError");
    expect(failure.message).toBe("The events ended before the turn did.");
    expect(failure.usage).toMatchObject({ input: 1200, output: 30 });
  });

  it("is cut short when reading them goes wrong, and says how", async () => {
    const failure = await cutShort(breaking([running, answered]));

    expect(failure.message).toBe("Timed out.");
    expect(failure.usage).toMatchObject({ input: 1200 });
  });
});
