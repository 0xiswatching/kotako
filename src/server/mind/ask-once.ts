import type Anthropic from "@anthropic-ai/sdk";

import type { Schema } from "../json.ts";
import type { Usage } from "./cost.ts";
import { toUsage } from "./cost.ts";
import { pictureFrom } from "./moderation.ts";

/**
 * Asks a model one question and takes its one answer. It is for the jobs
 * beside the mind that are over in a single go: going over the day while
 * Kotako sleeps, looking at what a visitor left, and looking something up.
 *
 * It is one request to Claude's Messages API, which keeps nothing: there is
 * no session to open, to pay for by the hour or to clear away afterwards.
 */

/** How hard a model thinks before it answers. */
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;

export type Effort = (typeof EFFORTS)[number];

export interface AskOptions {
  client: Anthropic;
  model: string;
  effort: Effort;
  /** What the model is, and what it is to answer with. */
  instructions: string;
  /** The question, in words. */
  input: string;
  /** A picture to go with the question, as a data URL. */
  picture?: string | null;
  /**
   * What the answer must look like. Claude holds itself to it, so the answer
   * is always JSON of this form. It cannot be asked for along with a search
   * of the web, whose answer says where each thing was read: an answer that
   * was searched for is read out of the text afterwards.
   */
  schema?: Schema;
  /** How many times the web may be searched. Left out, it may not be. */
  searches?: number;
  /**
   * The most the answer may run to, in tokens, with the thinking before it.
   * A request can spend no more than this: it is the one limit there is.
   */
  maxTokens: number;
  signal?: AbortSignal;
}

export interface Asked {
  /** The answer. Empty if there was none. */
  text: string;
  /** Why there is no answer to use, or null if there is one. */
  error: string | null;
  usage: Usage;
  /** How many times the web was searched. */
  searches: number;
}

/** Why an answer that did not simply end cannot be used. */
const WHY_NOT: ReadonlyMap<string, string> = new Map([
  ["max_tokens", "The answer was cut short."],
  ["model_context_window_exceeded", "There was too much to read."],
  ["pause_turn", "The search was not finished."],
  ["refusal", "The model would not answer."],
]);

/**
 * How long one answer is waited for at the most, whatever the client waits
 * for anything else. Whoever asks gives up sooner, by its own signal: this
 * only stops a question nobody is waiting on from hanging.
 */
const ASK_LIMIT_MS = 180_000;

type Shown = Anthropic.TextBlockParam | Anthropic.ImageBlockParam;

/**
 * The model's answer, with what it cost. It throws if the question could
 * not be asked at all, or a picture was not one Claude can look at.
 */
export const askOnce = async (options: AskOptions): Promise<Asked> => {
  const { client, effort, schema, searches = 0 } = options;
  const shown: Shown[] = [];

  if (options.picture !== undefined && options.picture !== null) {
    const picture = pictureFrom(options.picture);

    if (picture === null) {
      throw new Error("The picture is not of a kind that can be looked at.");
    }

    shown.push(picture);
  }

  shown.push({ text: options.input, type: "text" });

  const answer = await client.messages.create(
    {
      max_tokens: options.maxTokens,
      messages: [{ content: shown, role: "user" }],
      model: options.model,
      output_config:
        schema === undefined || searches > 0
          ? { effort }
          : { effort, format: { schema, type: "json_schema" } },
      system: options.instructions,
      ...(searches > 0 && {
        tools: [
          {
            // The model asks for each search itself, and reads what it finds.
            allowed_callers: ["direct"],
            max_uses: searches,
            name: "web_search",
            type: "web_search_20260318",
          },
        ],
      }),
    },
    { signal: options.signal, timeout: ASK_LIMIT_MS }
  );

  // What comes before the last thing looked up is the model talking while
  // it works. The answer is what it says once it has finished reading.
  const lastRead = answer.content.findLastIndex(
    (block) => block.type === "web_search_tool_result"
  );

  const text = answer.content
    .slice(lastRead + 1)
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("");

  const stopped = answer.stop_reason ?? "end_turn";

  return {
    error:
      stopped === "end_turn"
        ? null
        : (WHY_NOT.get(stopped) ?? `The answer stopped at "${stopped}".`),
    searches: answer.usage.server_tool_use?.web_search_requests ?? 0,
    text,
    usage: toUsage(answer.usage),
  };
};
