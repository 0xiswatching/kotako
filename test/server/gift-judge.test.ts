import { describe, expect, it } from "vitest";

import type { Offering } from "../../src/server/jobs/gifts.ts";
import {
  CAPTION_MAX,
  JUDGE_INSTRUCTIONS,
  createJudge,
  fitJudged,
  parseJudged,
} from "../../src/server/jobs/gifts.ts";
import { TurnError } from "../../src/server/mind/mind.ts";
import type { Answer, Asked } from "../fake-agents-api.ts";
import { createFakeApi } from "../fake-agents-api.ts";

const PRICE = { cached: 0.01, input: 0.1, output: 0.5 };

const answer = (fields: Record<string, unknown>): string =>
  JSON.stringify({
    caption: "",
    fit: true,
    food: false,
    keep: true,
    ...fields,
  });

const note: Offering = {
  from: "Sam",
  kind: "note",
  note: "Hello from the mainland!",
  picture: null,
};

const picture: Offering = {
  from: "Sam",
  kind: "picture",
  note: null,
  picture: "data:image/jpeg;base64,AAAA",
};

describe("what the judge made of a gift", () => {
  it("keeps what is fit, is not food and is worth keeping", () => {
    expect(parseJudged(answer({}), "note")).toStrictEqual({
      ok: true,
      value: { caption: null, outcome: "kept" },
    });
    expect(parseJudged(answer({ keep: false }), "note")).toMatchObject({
      value: { outcome: "gone" },
    });
  });

  it("turns food away, and anything unfit before that", () => {
    const outcomes = [
      answer({ food: true }),
      answer({ fit: false, food: true }),
      answer({ fit: false }),
    ].map((text) => parseJudged(text, "note"));

    expect(outcomes).toMatchObject([
      { value: { outcome: "food" } },
      { value: { outcome: "unfit" } },
      { value: { outcome: "unfit" } },
    ]);
  });

  it("takes anything short of a clear yes as a no", () => {
    expect(parseJudged('{"keep":"yes"}', "note")).toMatchObject({
      value: { outcome: "unfit" },
    });
    expect(parseJudged(answer({ keep: "certainly" }), "note")).toMatchObject({
      value: { outcome: "gone" },
    });
    expect(parseJudged("Keep it!", "note")).toStrictEqual({
      ok: false,
      reason: "The answer was not a JSON object.",
    });
  });

  it("says what a picture shows, in one short line with no address", () => {
    const long = `A capybara by a pond. See www.example.com/more ${"and reeds ".repeat(20)}`;
    const judged = parseJudged(answer({ caption: long }), "picture");
    const caption = judged.ok ? (judged.value.caption ?? "") : "";

    expect(
      caption.startsWith("A capybara by a pond. See and reeds")
    ).toBeTruthy();
    expect(caption.length).toBeLessThanOrEqual(CAPTION_MAX);
    expect(parseJudged(answer({ caption: "A pond." }), "note")).toMatchObject({
      value: { caption: null },
    });
  });

  it("does not keep a picture it could say nothing about", () => {
    expect(parseJudged(answer({ caption: "  " }), "picture")).toStrictEqual({
      ok: true,
      value: { caption: null, outcome: "unfit" },
    });
  });
});

/** A check that must not be made. */
const never = () => Promise.reject(new Error("Not asked."));

describe("the check on a caption", () => {
  it("makes the gift unfit if the caption fails", async () => {
    const judged = { caption: "Something.", outcome: "kept" as const };

    await expect(
      fitJudged(judged, () => Promise.resolve(false))
    ).resolves.toStrictEqual({ caption: null, outcome: "unfit" });
    await expect(
      fitJudged(judged, () => Promise.resolve(true))
    ).resolves.toStrictEqual(judged);
  });

  it("has nothing to check when there is no caption", async () => {
    const judged = { caption: null, outcome: "kept" as const };

    await expect(fitJudged(judged, never)).resolves.toStrictEqual(judged);
  });
});

const setUp = (respond: (asked: Asked) => Answer) => {
  const api = createFakeApi({ respond, usageAfterReads: 1 });

  const judge = createJudge({
    client: api.client,
    effort: "low",
    log: () => {
      // Nothing is expected to be said.
    },
    model: "gpt-6-luna",
    price: PRICE,
    world: "world-1",
  });

  return { api, judge };
};

describe("judging a gift with a model", () => {
  it("asks once, in a session that can do nothing else, and tidies up", async () => {
    const { api, judge } = setUp(() => ({ text: answer({}) }));
    const { judged, spend } = await judge(note);
    const [params] = api.created.values();

    expect(judged).toStrictEqual({ caption: null, outcome: "kept" });
    expect(spend?.dollars).toBeGreaterThan(0);
    expect(params).toMatchObject({
      agent: { instructions: JUDGE_INSTRUCTIONS, model: "gpt-6-luna" },
      metadata: { purpose: "pikku-judge", world: "world-1" },
    });
    expect(api.messages[0]).toContain("<<<\nHello from the mainland!\n>>>");
    expect(api.open()).toHaveLength(0);
  });

  it("shows the model a picture, and takes its word for what is in it", async () => {
    const seen: Asked[] = [];

    const { judge } = setUp((asked) => {
      seen.push(asked);

      return { text: answer({ caption: "A capybara asleep in the sun." }) };
    });

    const { judged } = await judge(picture);

    expect(seen[0]?.hasImage).toBeTruthy();
    expect(seen[0]?.text).toContain(
      'A picture from a visitor who goes by "Sam".'
    );
    expect(judged).toStrictEqual({
      caption: "A capybara asleep in the sun.",
      outcome: "kept",
    });
  });

  it("fails, with what it cost, if the answer cannot be read", async () => {
    const { api, judge } = setUp(() => ({ text: "I would keep it." }));
    const failed = await judge(note).catch((error: unknown) => error);

    expect(failed).toBeInstanceOf(TurnError);
    expect((failed as TurnError).spend?.dollars).toBeGreaterThan(0);
    expect(api.open()).toHaveLength(0);
  });
});
