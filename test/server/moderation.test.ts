import { describe, expect, it } from "bun:test";

import type { Usage } from "../../src/server/mind/cost.ts";
import {
  CHECK_INSTRUCTIONS,
  CHECK_MODEL,
  VERDICT_SCHEMA,
  createModerator,
  createPictureModerator,
  isFitToShow,
  pictureFrom,
  trustWords,
} from "../../src/server/mind/moderation.ts";
import type { Answer } from "../fake-claude-api.ts";
import { createFakeApi } from "../fake-claude-api.ts";

const FIT: Answer = { text: '{"fit":true}' };
const UNFIT: Answer = { text: '{"fit":false}' };
const PICTURE = "data:image/jpeg;base64,AAAA";

/** A pretend Claude that gives the verdict it is told to. */
const pretend = (answer: Answer) => createFakeApi({ respond: () => answer });

describe("the check on Kotako's words", () => {
  it("passes words Claude says are fit, and asks for a yes or a no", async () => {
    const { client, questions } = pretend(FIT);

    await expect(createModerator({ client })("G'day!")).resolves.toBeTruthy();
    expect(questions).toStrictEqual([
      {
        max_tokens: 64,
        messages: [
          { content: [{ text: "G'day!", type: "text" }], role: "user" },
        ],
        model: CHECK_MODEL,
        output_config: {
          effort: "low",
          format: { schema: VERDICT_SCHEMA, type: "json_schema" },
        },
        system: CHECK_INSTRUCTIONS,
        thinking: { type: "disabled" },
      },
    ]);
  });

  it("stops words Claude says are not fit", async () => {
    const { client } = pretend(UNFIT);

    await expect(
      createModerator({ client })("Something.")
    ).resolves.toBeFalsy();
  });

  it("checks a picture the same way, given as a data URL", async () => {
    const { client, questions } = pretend(FIT);
    const unfit = pretend(UNFIT);

    await expect(
      createPictureModerator({ client })(PICTURE)
    ).resolves.toBeTruthy();
    await expect(
      createPictureModerator({ client: unfit.client })(PICTURE)
    ).resolves.toBeFalsy();
    expect(questions[0]?.messages).toStrictEqual([
      {
        content: [
          {
            source: { data: "AAAA", media_type: "image/jpeg", type: "base64" },
            type: "image",
          },
        ],
        role: "user",
      },
    ]);
  });

  it("does not show a picture Claude cannot look at, and does not ask", async () => {
    const { client, questions } = pretend(FIT);
    const check = createPictureModerator({ client });

    await expect(check("data:image/bmp;base64,AAAA")).resolves.toBeFalsy();
    await expect(check("https://example.org/a.png")).resolves.toBeFalsy();
    expect(questions).toStrictEqual([]);
    expect(pictureFrom("data:image/png;base64,AAAA")).toMatchObject({
      source: { media_type: "image/png" },
    });
  });

  it("does not take an answer that is not a plain yes as a pass", async () => {
    const refused = pretend({ ...FIT, stopReason: "refusal" });
    const cutOff = pretend({ ...FIT, stopReason: "max_tokens" });
    const rambling = pretend({ text: "It looks fine to me." });
    const unsure = pretend({ text: '{"fit":"yes"}' });

    for (const { client } of [refused, cutOff, rambling, unsure]) {
      // oxlint-disable-next-line no-await-in-loop -- one check at a time is what is being tested.
      await expect(
        createModerator({ client })("Something.")
      ).resolves.toBeFalsy();
    }
  });

  it("says what each check cost", async () => {
    const { client } = pretend(FIT);
    const spent: { dollars: number; usage: Usage }[] = [];

    await createModerator({
      client,
      onSpend: (dollars, usage) => {
        spent.push({ dollars, usage });
      },
    })("G'day!");

    expect(spent).toHaveLength(1);
    expect(spent[0]?.usage).toMatchObject({ input: 3000, output: 40 });
    // 3,000 tokens in at ten cents a million, and forty out at fifty.
    expect(spent[0]?.dollars).toBeCloseTo(0.00032, 10);
  });

  it("gives up on a check that takes too long", async () => {
    const { client } = pretend({ ...FIT, hangs: true });
    const words = createModerator({ client, timeoutMs: 10 });
    const picture = createPictureModerator({ client, timeoutMs: 10 });

    await expect(words("G'day!")).rejects.toThrow();
    await expect(picture(PICTURE)).rejects.toThrow();
  });

  it("fails words when Claude cannot be reached", async () => {
    const api = pretend(FIT);
    api.fail("messages.create", new Error("Offline."));

    await expect(
      isFitToShow(createModerator({ client: api.client }), "G'day!")
    ).resolves.toBeFalsy();
  });

  it("lets a scripted mind's own lines through", async () => {
    await expect(isFitToShow(trustWords, "No rush.")).resolves.toBeTruthy();
  });
});
