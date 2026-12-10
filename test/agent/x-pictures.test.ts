import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";

import type {
  CreatureAgent,
  GiftChecks,
} from "../../src/server/creature-agent.ts";
import { loadX } from "../../src/server/db/store.ts";
import type { Checked, Drawing, Maker } from "../../src/server/jobs/maker.ts";
import { trustWords } from "../../src/server/mind/moderation.ts";
import type { Action } from "../../src/world/actions.ts";
import { tinyPng } from "../server/fixtures/tiny-png.ts";
import { newsIn, playing, postsIn, pretendX, wakeOnX } from "./on-x.ts";

/**
 * A post of Kotako's with a drawing: drawn as a thing at the workbench is,
 * put up on X with what it shows, and posted with the words. Whatever goes
 * wrong with the drawing, the words still go.
 */

const TRUSTING: GiftChecks = { picture: trustWords, words: trustWords };

const SPEND = {
  dollars: 0.012,
  model: "maker-model",
  usage: { cached: 0, input: 20_000, output: 1500, reasoning: 0 },
};

const SHOWS = "A crab peeping out of a pink anemone.";

const DRAWN: Checked = {
  made: { shows: SHOWS, title: "Crab at Home" },
  picture: tinyPng(),
  spend: SPEND,
  state: "over",
  why: null,
};

/** A drawing that would not come out. */
const UNDRAWN: Checked = {
  made: null,
  picture: null,
  spend: SPEND,
  state: "over",
  why: "Nothing was made.",
};

/** A maker that is done at its first look, and notes what it was set to. */
const drawing = (begun: Drawing[], checked: Checked = DRAWN): Maker => ({
  begin: (asked) => {
    begun.push(asked);

    return Promise.resolve(`sess_${begun.length}`);
  },
  check: () => Promise.resolve(checked),
  stop: () => Promise.resolve(SPEND),
});

const POST: Action = {
  picture: "a crab in an anemone",
  text: "look who moved in",
  type: "post",
};

/** Longer than one look in on the drawing must wait for the next. */
const LATER_MS = 6000;

/**
 * Starts the drawing, looks in on it once it is done, and sends the post.
 * It answers with whether there was a post to send before the drawing was.
 */
const drawThenSend = async (agent: CreatureAgent): Promise<boolean> => {
  const early = agent.startPost();
  const now = Date.now();

  agent.tendMake(now);
  await agent.whenMade();
  agent.tendMake(now + LATER_MS);
  await agent.whenMade();
  agent.startPost();
  await agent.whenX();

  return early;
};

/** A world signed in to a pretend X, with a mind that posts once and a maker. */
const posting = async (
  agent: CreatureAgent,
  x: ReturnType<typeof pretendX>,
  maker: Maker
): Promise<number> => {
  const morning = await wakeOnX(agent, x, playing([POST]));
  agent.useMaker(maker);
  agent.useGiftChecks(TRUSTING);
  await agent.beatAt(morning);

  return morning;
};

describe("a post of Kotako's with a drawing", () => {
  it("waits for its drawing, which is put up with what it shows and posted with the words", async () => {
    const x = pretendX();
    const begun: Drawing[] = [];

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("drawn-post"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await posting(agent, x, drawing(begun));
        const waiting = postsIn(sql);
        const early = await drawThenSend(agent);

        return {
          early,
          gallery: agent.readGallery()?.total,
          makes: sql
            .exec("SELECT for_post, status, dollars FROM makes")
            .toArray(),
          news: (() => {
            agent.tellPosts(morning + 1);

            return newsIn(sql);
          })(),
          toldAsMade: agent.tellMakes(morning + 1),
          waiting,
        };
      }
    );

    expect(begun).toStrictEqual([
      { forPost: true, what: "a crab in an anemone" },
    ]);
    expect(x.uploaded).toStrictEqual([
      {
        alt: SHOWS,
        // It is put up as it was kept: stripped to the picture alone.
        bytes: expect.any(Number),
        category: "tweet_image",
        id: "7001",
      },
    ]);
    expect(x.posted).toStrictEqual([
      { answers: null, id: "9001", media: ["7001"], text: "look who moved in" },
    ]);
    // It is the post's, and no thing made at the workbench, though it is
    // paid for as one.
    // Nothing goes before its drawing is done.
    expect(result).toMatchObject({
      early: false,
      gallery: 0,
      makes: [{ dollars: SPEND.dollars, for_post: 1, status: "done" }],
      news: [
        {
          kind: "posted",
          link: "https://x.com/i/status/9001",
          text: "Kotako posted on X, with a drawing called “Crab at Home”: “look who moved in”",
        },
      ],
      toldAsMade: false,
      waiting: [{ status: "drawing" }],
    });
  });

  it("goes without its drawing when the drawing would not come out, and Kotako is told so", async () => {
    const x = pretendX();

    const news = await runInDurableObject(
      env.CreatureAgent.getByName("undrawn-post"),
      async (agent: CreatureAgent, state) => {
        const morning = await posting(agent, x, drawing([], UNDRAWN));
        await drawThenSend(agent);
        agent.tellPosts(morning + 1);

        return newsIn(state.storage.sql);
      }
    );

    expect(x.uploaded).toStrictEqual([]);
    expect(x.posted).toStrictEqual([
      { answers: null, id: "9001", text: "look who moved in" },
    ]);
    expect(news).toMatchObject([
      {
        text: "Kotako posted on X: “look who moved in” The drawing for it would not come out, so it went without one.",
      },
    ]);
  });

  it("goes without its drawing when X will not take it, with the trouble on the admin page", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const x = pretendX();

    const trouble = await runInDurableObject(
      env.CreatureAgent.getByName("refused-picture"),
      async (agent: CreatureAgent, state) => {
        await posting(agent, x, drawing([]));
        x.answerNext(400, { detail: "The picture is no good." });
        await drawThenSend(agent);

        return loadX(state.storage.sql).trouble?.why;
      }
    );

    warned.mockRestore();

    expect(trouble).toBe("X answered 400: The picture is no good.");
    expect(x.posted).toStrictEqual([
      { answers: null, id: "9001", text: "look who moved in" },
    ]);
  });

  it("goes without its drawing when the drawing is not where it was kept", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const x = pretendX();

    const posts = await runInDurableObject(
      env.CreatureAgent.getByName("lost-picture"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await posting(agent, x, drawing([]));
        const now = Date.now();
        agent.tendMake(now);
        await agent.whenMade();
        agent.tendMake(now + LATER_MS);
        await agent.whenMade();

        const { picture } = sql
          .exec<{ picture: string }>("SELECT picture FROM x_posts")
          .one();

        await env.PICTURES.delete(picture);
        agent.startPost();
        await agent.whenX();

        return sql.exec("SELECT status, picture FROM x_posts").toArray();
      }
    );

    warned.mockRestore();

    expect(x.uploaded).toStrictEqual([]);
    expect(x.posted).toHaveLength(1);
    // The drawing that did not go is no longer the post's.
    expect(posts).toStrictEqual([{ picture: null, status: "sent" }]);
  });

  it("still goes with its drawing when X will not take what the drawing shows", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const x = pretendX();

    await runInDurableObject(
      env.CreatureAgent.getByName("unsaid-picture"),
      async (agent: CreatureAgent) => {
        await posting(agent, x, drawing([]));
        agent.useX((address, init) =>
          address.endsWith("/media/metadata")
            ? Promise.resolve(Response.json({}, { status: 500 }))
            : x.ask(address, init)
        );
        await drawThenSend(agent);
      }
    );

    warned.mockRestore();

    expect(x.uploaded).toMatchObject([{ alt: null, id: "7001" }]);
    expect(x.posted).toMatchObject([{ media: ["7001"] }]);
  });

  it("is not drawn where the sign-in may not put pictures up, and the words go alone", async () => {
    const x = pretendX({ scope: "tweet.read tweet.write users.read" });
    const begun: Drawing[] = [];

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("no-pictures"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await posting(agent, x, drawing(begun));
        agent.startPost();
        await agent.whenX();
        agent.tellPosts(morning + 1);

        return {
          makes: sql.exec("SELECT id FROM makes").toArray(),
          news: newsIn(sql),
        };
      }
    );

    expect(begun).toStrictEqual([]);
    expect(result.makes).toStrictEqual([]);
    expect(x.posted).toStrictEqual([
      { answers: null, id: "9001", text: "look who moved in" },
    ]);
    expect(result.news).toMatchObject([
      { text: "Kotako posted on X: “look who moved in”" },
    ]);
  });
});
