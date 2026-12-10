import { describe, expect, it } from "bun:test";

import type Anthropic from "@anthropic-ai/sdk";

import type { Schema } from "../../src/server/json.ts";
import type { AskOptions } from "../../src/server/mind/ask-once.ts";
import { EFFORTS, askOnce } from "../../src/server/mind/ask-once.ts";
import type { Answer } from "../fake-claude-api.ts";
import { createFakeApi } from "../fake-claude-api.ts";

const SCHEMA: Schema = {
  additionalProperties: false,
  properties: { tide: { type: "string" } },
  required: ["tide"],
  type: "object",
};

/** Asks the one question these tests ask. */
const ask = (client: Anthropic, more: Partial<AskOptions> = {}) =>
  askOnce({
    client,
    effort: "low",
    input: "What is the tide doing?",
    instructions: "You watch the tide.",
    maxTokens: 300,
    model: "claude-haiku-5-5",
    ...more,
  });

const pretend = (answer: Answer) => createFakeApi({ respond: () => answer });

/** Why an answer that stopped in some way is no answer, if it is none. */
const stopped = async (
  stopReason: Answer["stopReason"]
): Promise<string | null> => {
  const outcome = await ask(pretend({ stopReason, text: "…" }).client);

  return outcome.error;
};

describe("asking a model one question", () => {
  it("gives the answer and what it used", async () => {
    const api = pretend({ text: "Going out." });
    const outcome = await ask(api.client);

    expect(outcome).toStrictEqual({
      error: null,
      searches: 0,
      text: "Going out.",
      usage: { cached: 0, input: 3000, output: 40, reasoning: 0, written: 0 },
    });
    expect(api.questions).toStrictEqual([
      {
        max_tokens: 300,
        messages: [
          {
            content: [{ text: "What is the tide doing?", type: "text" }],
            role: "user",
          },
        ],
        model: "claude-haiku-5-5",
        output_config: { effort: "low" },
        system: "You watch the tide.",
      },
    ]);
  });

  it("waits longer for its answer than the client waits for anything else", async () => {
    const stop = new AbortController();
    const api = pretend({ text: "Going out." });
    await ask(api.client, { signal: stop.signal });

    expect(api.requests).toStrictEqual([
      { signal: stop.signal, timeout: 180_000 },
    ]);
  });

  it("holds the answer to a form when it is given one", async () => {
    const api = pretend({ text: '{"tide":"out"}' });
    await ask(api.client, { effort: "high", schema: SCHEMA });

    expect(api.questions[0]?.output_config).toStrictEqual({
      effort: "high",
      format: { schema: SCHEMA, type: "json_schema" },
    });
    expect(EFFORTS).toContain("high");
  });

  it("shows a picture before the question, when there is one", async () => {
    const api = pretend({ text: "A shell." });
    await ask(api.client, { picture: "data:image/png;base64,AAAA" });
    await ask(api.client, { picture: null });

    expect(api.questions[0]?.messages[0]?.content).toStrictEqual([
      {
        source: { data: "AAAA", media_type: "image/png", type: "base64" },
        type: "image",
      },
      { text: "What is the tide doing?", type: "text" },
    ]);
    expect(api.questions[1]?.messages[0]?.content).toHaveLength(1);
  });

  it("will not ask about a picture Claude cannot look at", async () => {
    const api = pretend({ text: "A shell." });

    await expect(
      ask(api.client, { picture: "data:image/bmp;base64,AAAA" })
    ).rejects.toThrow("The picture is not of a kind that can be looked at.");
    expect(api.questions).toStrictEqual([]);
  });

  it("lets the model search the web, and takes what it says after reading", async () => {
    const api = pretend({
      aside: "I will look that up.",
      searches: 2,
      text: "Spring tides are the big ones.",
    });

    const outcome = await ask(api.client, { schema: SCHEMA, searches: 3 });

    expect(outcome).toMatchObject({
      error: null,
      searches: 2,
      text: "Spring tides are the big ones.",
    });
    expect(api.questions[0]?.tools).toStrictEqual([
      {
        allowed_callers: ["direct"],
        max_uses: 3,
        name: "web_search",
        type: "web_search_20260318",
      },
    ]);
    // An answer cannot be held to a form while the model is searching.
    expect(api.questions[0]?.output_config).toStrictEqual({ effort: "low" });
  });

  it("says why an answer is no answer", async () => {
    expect(await stopped("max_tokens")).toBe("The answer was cut short.");
    expect(await stopped("refusal")).toBe("The model would not answer.");
    expect(await stopped("pause_turn")).toBe("The search was not finished.");
    expect(await stopped("model_context_window_exceeded")).toBe(
      "There was too much to read."
    );
    expect(await stopped("tool_use")).toBe('The answer stopped at "tool_use".');
    expect(await stopped(null)).toBeNull();
  });

  it("throws when the question cannot be asked", async () => {
    const api = createFakeApi({
      rejects: ["claude-haiku-5-5"],
      respond: () => ({ text: "" }),
    });

    await expect(ask(api.client)).rejects.toThrow(
      "is not one that can be used"
    );
    await expect(
      ask(pretend({ text: "" }).client, { signal: AbortSignal.abort() })
    ).rejects.toThrow();
  });
});
