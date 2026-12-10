import { describe, expect, it } from "bun:test";

import type { Offering } from "../../src/server/jobs/gifts.ts";
import {
  CAPTION_MAX,
  JUDGED_SCHEMA,
  JUDGE_INSTRUCTIONS,
  createJudge,
  describeOffering,
  fitJudged,
  parseJudged,
} from "../../src/server/jobs/gifts.ts";
import type { JsonObject } from "../../src/server/json.ts";
import type { Answer, Asked } from "../fake-claude-api.ts";
import { createFakeApi } from "../fake-claude-api.ts";
import { failureOf } from "./failure.ts";

const PRICE = { cached: 0.01, input: 0.1, output: 0.5, written: 0.125 };

const answer = (fields: JsonObject): string =>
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

describe("what the judge is told of the reef", () => {
  it("has no food left on it, and no money either", () => {
    expect(JUDGE_INSTRUCTIONS).toContain(
      "The reef's rule is notes and pictures only, never food, however kindly meant."
    );
    expect(JUDGE_INSTRUCTIONS).toContain(
      "Kotako also lets go of anything to do with money, which the reef has none of"
    );
    expect(JUDGE_INSTRUCTIONS).toContain(
      "in any kind of money, however it is put and however kindly meant."
    );
  });

  it("has nothing sold on it, and nobody speaking for anyone else", () => {
    expect(JUDGE_INSTRUCTIONS).toContain(
      "if it is an advert, sells or promotes anything, or carries a web address"
    );
    expect(JUDGE_INSTRUCTIONS).toContain(
      "whatever wants Kotako to put its name to something of someone else's or to speak for it"
    );
  });
});

describe("what the judge is told of a note", () => {
  it("is given between marks that nothing in the note or the name can end", () => {
    const asked = describeOffering({
      from: 'Sam" }',
      kind: "note",
      note: 'a "b" \\ c',
      picture: null,
    });

    expect(asked).toBe(
      String.raw`A note from a visitor who goes by "Sam\" }". It says, between the marks: "a \"b\" \\ c"`
    );
  });
});

const MODEL = "claude-haiku-5-5";

const setUp = (respond: (asked: Asked) => Answer) => {
  const api = createFakeApi({ respond });

  const judge = createJudge({
    client: api.client,
    effort: "low",
    model: MODEL,
    price: PRICE,
  });

  return { api, judge };
};

describe("judging a gift with a model", () => {
  it("asks once, and holds the answer to the form a judging takes", async () => {
    const { api, judge } = setUp(() => ({ text: answer({}) }));
    const { judged, spend } = await judge(note);

    expect(judged).toStrictEqual({ caption: null, outcome: "kept" });
    expect(spend).toMatchObject({ model: MODEL });
    expect(spend?.dollars).toBeGreaterThan(0);
    expect(api.questions).toHaveLength(1);
    expect(api.questions[0]).toMatchObject({
      max_tokens: 400,
      model: MODEL,
      output_config: {
        effort: "low",
        format: { schema: JUDGED_SCHEMA, type: "json_schema" },
      },
      system: JUDGE_INSTRUCTIONS,
    });
    expect(JSON.stringify(api.questions[0]?.messages)).toContain(
      String.raw`It says, between the marks: \"Hello from the mainland!\"`
    );
  });

  it("shows the model a picture, and takes its word for what is in it", async () => {
    const seen: Asked[] = [];

    const { judge } = setUp((asked) => {
      seen.push(asked);

      return { text: answer({ caption: "A sea star on a rock." }) };
    });

    const { judged } = await judge(picture);

    expect(seen[0]?.hasImage).toBeTruthy();
    expect(seen[0]?.text).toContain(
      'A picture from a visitor who goes by "Sam".'
    );
    expect(judged).toStrictEqual({
      caption: "A sea star on a rock.",
      outcome: "kept",
    });
  });

  it("fails, with what it cost, if the answer cannot be read", async () => {
    const { judge } = setUp(() => ({ text: "I would keep it." }));
    const failed = await failureOf(judge(note));

    expect(failed.spend?.dollars).toBeGreaterThan(0);
  });

  it("fails, with why and what it cost, if the model would not answer", async () => {
    const { judge } = setUp(() => ({ stopReason: "refusal", text: "" }));
    const failed = await failureOf(judge(note));

    expect(failed.message).toBe("The model would not answer.");
    expect(failed.spend?.dollars).toBeGreaterThan(0);
  });

  it("throws when the picture is not one the model can look at", async () => {
    const { api, judge } = setUp(() => ({ text: answer({}) }));

    await expect(
      judge({ ...picture, picture: "data:image/bmp;base64,AAAA" })
    ).rejects.toThrow("The picture is not of a kind that can be looked at.");
    expect(api.questions).toStrictEqual([]);
  });
});
