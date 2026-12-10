import type Anthropic from "@anthropic-ai/sdk";

import type { Mind } from "../../../src/server/mind/mind.ts";
import {
  CHECK_INSTRUCTIONS,
  trustWords,
} from "../../../src/server/mind/moderation.ts";
import type { Observation } from "../../../src/server/mind/observation.ts";
import type { Action } from "../../../src/world/actions.ts";
import type { Answer, Asked, FakeApi } from "../../fake-claude-api.ts";
import { createFakeApi } from "../../fake-claude-api.ts";

/**
 * What the tests of a world with a key give it to talk to in place of
 * Claude: the pretend API, which also answers the checks on what is shown. A
 * world that is given none is refused the network, as `vitest.config.ts` has
 * it, so nothing here or anywhere else in these tests can spend money.
 */

/** What the checks on words and pictures were shown. */
export interface Checks {
  /** Each picture that was checked, as the data URL it was given as. */
  pictures: string[];
  /** Each line of words that was checked. */
  words: string[];
}

/** A pretend Claude, with what it was asked kept where a test can see it. */
export interface Pretend {
  api: FakeApi;
  /** Each question the pretend model was asked, in order, but for the checks. */
  asked: Asked[];
  checks: Checks;
  client: Anthropic;
}

/** The pictures in a question, each as the data URL it was given as. */
const picturesIn = (
  question: Anthropic.MessageCreateParamsNonStreaming | undefined
): string[] =>
  (question?.messages ?? []).flatMap(({ content }) =>
    Array.isArray(content)
      ? content.flatMap((block) =>
          block.type === "image" && block.source.type === "base64"
            ? [`data:${block.source.media_type};base64,${block.source.data}`]
            : []
        )
      : []
  );

/**
 * A pretend Claude whose model answers as it is told to. A check on what is
 * shown is answered here and not by the test: it passes everything but
 * words with "foul" in them.
 */
export const pretendClaude = (respond: (asked: Asked) => Answer): Pretend => {
  const asked: Asked[] = [];
  const checks: Checks = { pictures: [], words: [] };

  const api: FakeApi = createFakeApi({
    respond: (question) => {
      if (question.system !== CHECK_INSTRUCTIONS) {
        asked.push(question);

        return respond(question);
      }

      if (question.hasImage) {
        checks.pictures.push(...picturesIn(api.questions.at(-1)));
      } else {
        checks.words.push(question.text);
      }

      return {
        text: JSON.stringify({ fit: !question.text.includes("foul") }),
      };
    },
  });

  return { api, asked, checks, client: api.client };
};

/**
 * A mind of the tests' own, which does as it is told and may have the one
 * thought. It stands in for the mind where it is a job beside the mind that
 * is being tested.
 */
export const scripted = (
  choose: (observation: Observation) => Action,
  thought: string | null = null
): Mind => ({
  moderate: trustWords,
  takeTurn: async (observation, act) => {
    await act({
      action: choose(observation),
      id: `scripted-${observation.heartbeat}`,
    });

    return { thought };
  },
});
