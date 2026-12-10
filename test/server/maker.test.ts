import { describe, expect, it } from "bun:test";

import {
  MAKER_INSTRUCTIONS,
  POST_DRAWER_INSTRUCTIONS,
  PICTURE_NAME,
  PICTURE_PATH,
  createMaker,
  fitMade,
  parseMade,
  tidyWhat,
} from "../../src/server/jobs/maker.ts";
import type { Moderate } from "../../src/server/mind/moderation.ts";
import type { Fixtures } from "../../src/server/mind/sessions.ts";
import { createFixtures } from "../../src/server/mind/sessions.ts";
import { MADE_MAX_BYTES } from "../../src/world/made.ts";
import type { Answer, FakeOptions } from "../fake-claude-api.ts";
import { apiError, createFakeApi } from "../fake-claude-api.ts";
import { tinyPng } from "./fixtures/tiny-png.ts";

const MODEL = "claude-haiku-5-5";
const PRICE = { cached: 0.01, input: 0.1, output: 0.5, written: 0.125 };
const WORLD = "7";

const ANSWER = JSON.stringify({
  made: true,
  shows: "A wind chime of old tins and shells hangs from a stick.",
  title: "Tins and Shells",
});

/** A pretend session that makes the wind chime and saves its picture. */
const finished = (over: Partial<Answer> = {}): Answer => ({
  saves: [{ bytes: tinyPng(), name: PICTURE_NAME }],
  text: ANSWER,
  ...over,
});

/** A maker on a pretend API, whose one kind of session does as it is told. */
const pretend = (answer: Answer, fake: Partial<FakeOptions> = {}) => {
  const api = createFakeApi({ respond: () => answer, ...fake });
  let fixtures: Fixtures | null = null;
  const lines: string[] = [];

  const maker = createMaker({
    client: api.client,
    effort: "low",
    fixed: createFixtures({
      client: api.client,
      memory: {
        load: () => fixtures,
        save: (next) => {
          fixtures = next;
        },
      },
      model: MODEL,
      world: WORLD,
    }),
    log: (line) => {
      lines.push(line);
    },
    model: MODEL,
    pictureWaitMs: 1,
    price: PRICE,
    world: WORLD,
  });

  /** Sets a thing going and looks in on it. */
  const make = async () => {
    const id = await maker.begin({ forPost: false, what: "a wind chime" });

    return await maker.check(id);
  };

  return { api, lines, make, maker };
};

const fit: Moderate = () => Promise.resolve(true);
const unfit: Moderate = () => Promise.resolve(false);

describe("what the maker says of what it made", () => {
  it("is kept as a name and a line", () => {
    expect(parseMade(ANSWER)).toStrictEqual({
      ok: true,
      value: {
        shows: "A wind chime of old tins and shells hangs from a stick.",
        title: "Tins and Shells",
      },
    });
  });

  it("loses any link, address or word of where the picture is kept", () => {
    const linked = parseMade(
      JSON.stringify({
        made: true,
        shows:
          "Two frogs sail a milk-carton boat. [View the picture](</workspace/outputs/picture.png>).",
        title: "Frogs' Boat https://example.com/boat",
      })
    );

    const pathed = parseMade(
      JSON.stringify({
        made: true,
        shows: "A kite of leaves, saved at /workspace/outputs/picture.png",
        title: "Leaf Kite",
      })
    );

    expect(linked).toMatchObject({
      value: {
        shows: "Two frogs sail a milk-carton boat.",
        title: "Frogs' Boat",
      },
    });
    expect(pathed).toMatchObject({
      value: { shows: "A kite of leaves, saved at" },
    });
  });

  it("is cut to length", () => {
    const long = parseMade(
      JSON.stringify({
        made: true,
        shows: "A very long boat. ".repeat(40),
        title: "Boat ".repeat(40),
      })
    );

    expect(long.ok && long.value?.title.length).toBeLessThanOrEqual(60);
    expect(long.ok && long.value?.shows.length).toBeLessThanOrEqual(160);
  });

  it("counts for nothing if nothing was made, or it has no name", () => {
    const notMade = JSON.stringify({ made: false, shows: "x", title: "y" });

    const unnamed = JSON.stringify({
      made: true,
      shows: "A boat.",
      title: " ",
    });

    expect(parseMade(notMade)).toStrictEqual({ ok: true, value: null });
    expect(parseMade(unnamed)).toStrictEqual({ ok: true, value: null });
    expect(parseMade("A boat!")).toMatchObject({ ok: false });
  });

  it("counts for nothing if its name or its line is not words at all", () => {
    const unnamed = JSON.stringify({ made: true, shows: "A boat.", title: 7 });
    const unsaid = JSON.stringify({ made: true, shows: null, title: "Boat" });

    expect(parseMade(unnamed)).toStrictEqual({ ok: true, value: null });
    expect(parseMade(unsaid)).toStrictEqual({ ok: true, value: null });
  });

  it("is checked like anything else that is shown", async () => {
    const made = { shows: "A boat.", title: "Boat" };

    await expect(fitMade(made, fit)).resolves.toStrictEqual(made);
    await expect(fitMade(made, unfit)).resolves.toBeNull();
  });
});

describe("starting to make something", () => {
  it("opens a session with a small computer, a spending limit and the thing to make", async () => {
    const { api, maker } = pretend(finished());

    const id = await maker.begin({
      forPost: false,
      what: "a wind chime\nfrom old tins",
    });

    const created = api.created.get(id);

    expect(id).toBe("session_1");
    expect(created).toMatchObject({
      agent: {
        id: "agent_1",
        model: { effort: "low", id: MODEL },
        system: MAKER_INSTRUCTIONS,
        tools: [{ type: "agent_toolset_20260401" }],
      },
      budget: {
        max_list_cost: { amount: "25", currency: "USD" },
        type: "limit",
      },
      environment_id: "env_1",
      metadata: { purpose: "kotako-maker", world: WORLD },
    });
    expect(api.messages).toStrictEqual([
      "Kotako wants to make: a wind chime from old tins",
    ]);
  });

  it("is told to draw for a post, not to make a thing in the hold, when the drawing goes with one", async () => {
    const { api, maker } = pretend(finished());

    const id = await maker.begin({
      forPost: true,
      what: "a crab in an anemone",
    });

    expect(api.created.get(id)).toMatchObject({
      agent: { system: POST_DRAWER_INSTRUCTIONS },
      metadata: { purpose: "kotako-maker", world: WORLD },
    });
    expect(api.messages).toStrictEqual([
      "Kotako wants a drawing of: a crab in an anemone",
    ]);
    expect(POST_DRAWER_INSTRUCTIONS).toContain(PICTURE_PATH);
    expect(POST_DRAWER_INSTRUCTIONS).toContain(
      "Put no words, letters or numbers"
    );
    expect(POST_DRAWER_INSTRUCTIONS).not.toContain("hold of a sunken boat");
  });

  it("tells it where to save the picture, and keeps what is asked for short", () => {
    expect(PICTURE_PATH).toBe("/mnt/session/outputs/picture.png");
    expect(MAKER_INSTRUCTIONS).toContain(PICTURE_PATH);
    expect(MAKER_INSTRUCTIONS).toContain("one JSON object and nothing else");
    expect(tidyWhat("a kite ".repeat(30)).length).toBeLessThanOrEqual(80);
  });

  it("clears away a session that an earlier thing left behind", async () => {
    let longAgo = true;

    const { api, maker } = pretend(finished(), {
      createdAt: () => (longAgo ? 0 : Date.now()),
    });

    const left = await maker.begin({ forPost: false, what: "a kite" });
    longAgo = false;
    const next = await maker.begin({ forPost: false, what: "a wind chime" });

    expect(api.deleted).toStrictEqual([left]);
    expect(api.open()).toStrictEqual([next]);
  });
});

describe("looking in on what is being made", () => {
  it("says it is still going while the session is at work", async () => {
    const working = pretend(finished({ hangs: true }));
    const waiting = pretend(finished());
    const id = await waiting.maker.begin({ forPost: false, what: "a kite" });
    waiting.api.session(id).status = "rescheduling";

    await expect(working.make()).resolves.toStrictEqual({ state: "going" });
    await expect(waiting.maker.check(id)).resolves.toStrictEqual({
      state: "going",
    });
    expect(working.api.deleted).toStrictEqual([]);
  });

  it("collects the picture and its words, and removes the session", async () => {
    const { api, make } = pretend(finished());
    const checked = await make();

    expect(checked).toMatchObject({
      made: { title: "Tins and Shells" },
      state: "over",
      why: null,
    });
    expect(checked.state === "over" && checked.picture).toStrictEqual(
      tinyPng()
    );
    expect(api.deleted).toStrictEqual(["session_1"]);
  });

  it("counts the tokens and the time at work in what it cost", async () => {
    const { make } = pretend(finished(), { baseTokens: 50_000 });
    const checked = await make();
    const spend = checked.state === "over" ? checked.spend : null;

    // A hundred tokens read, 49,900 written to the cache and forty written
    // out, at the price given above, and two seconds of a session at work.
    expect(spend?.dollars).toBeCloseTo(0.0062675 + 0.08 / 1800, 10);
    expect(spend?.usage).toStrictEqual({
      cached: 0,
      input: 50_000,
      output: 40,
      reasoning: 0,
      written: 49_900,
    });
    expect(spend?.model).toBe(MODEL);
  });

  it("asks once more for a picture that is a moment in turning up", async () => {
    const late = pretend(finished(), { filesAfterLists: 1 });
    const never = pretend(finished(), { filesAfterLists: 5 });
    const found = await late.make();

    expect(found.state === "over" && found.picture).toStrictEqual(tinyPng());
    await expect(never.make()).resolves.toMatchObject({
      picture: null,
      why: "No picture was saved, or it was too big.",
    });
    expect(never.api.calls.get("files.list")).toBe(2);
  });

  it("says why when nothing came of it", async () => {
    const failed = pretend(
      finished({ error: "It fell over.", stop: "terminated" })
    );

    const spent = pretend(finished({ stop: "budget_reached" }));
    const unsaved = pretend(finished({ saves: [] }));

    const refused = pretend(
      finished({ text: JSON.stringify({ made: false, shows: "", title: "" }) })
    );

    await expect(failed.make()).resolves.toMatchObject({
      made: null,
      picture: null,
      why: "model_overloaded_error: It fell over.",
    });
    await expect(spent.make()).resolves.toMatchObject({
      why: "The session reached its spending limit.",
    });
    await expect(unsaved.make()).resolves.toMatchObject({
      picture: null,
      why: "No picture was saved, or it was too big.",
    });
    await expect(refused.make()).resolves.toMatchObject({
      why: "Nothing was made.",
    });
    expect(failed.api.deleted).toStrictEqual(["session_1"]);
    // Nothing is asked for from a session that made nothing.
    expect(refused.api.calls.get("files.list")).toBeUndefined();
  });

  it("says why when what the session said cannot be read, or it said nothing", async () => {
    const rambling = pretend(finished({ text: "Here is your wind chime!" }));
    const silent = pretend(finished({ text: "" }));

    await expect(rambling.make()).resolves.toMatchObject({
      made: null,
      picture: null,
      state: "over",
      why: "The answer was not a JSON object.",
    });
    await expect(silent.make()).resolves.toMatchObject({
      made: null,
      why: "The answer was not a JSON object.",
    });
    expect(silent.api.deleted).toStrictEqual(["session_1"]);
  });

  it("takes only the one picture it asked for, and not a huge one", async () => {
    const other = pretend(
      finished({ saves: [{ bytes: tinyPng(), name: "notes.txt" }] })
    );

    const huge = pretend(
      finished({
        saves: [
          { bytes: new Uint8Array(MADE_MAX_BYTES + 1), name: PICTURE_NAME },
        ],
      })
    );

    await expect(other.make()).resolves.toMatchObject({ picture: null });
    await expect(huge.make()).resolves.toMatchObject({ picture: null });
    expect(huge.api.calls.get("files.download")).toBeUndefined();
  });

  it("counts a session that stopped without saying how as one that failed", async () => {
    const { api, maker } = pretend(finished({ hangs: true }));
    const id = await maker.begin({ forPost: false, what: "a kite" });
    // It is no longer at work, and never said that its turn was over.
    api.session(id).status = "idle";
    const checked = await maker.check(id);

    expect(checked).toMatchObject({
      made: null,
      picture: null,
      state: "over",
      why: "The session stopped without saying why.",
    });
    expect(checked.state === "over" && checked.spend.usage.input).toBe(3000);
    expect(api.deleted).toStrictEqual([id]);
  });

  it("throws, and leaves the session, when what it did cannot be read back", async () => {
    const { api, maker } = pretend(finished());
    const id = await maker.begin({ forPost: false, what: "a kite" });
    api.fail("events.list", new Error("No route."));

    await expect(maker.check(id)).rejects.toThrow("No route.");
    expect(api.deleted).toStrictEqual([]);
  });
});

describe("giving up on what is being made", () => {
  it("stops the session, removes it and says what it had cost", async () => {
    const { api, maker } = pretend(finished({ hangs: true }));
    const id = await maker.begin({ forPost: false, what: "a kite" });
    const spend = await maker.stop(id);

    expect(api.interrupted).toStrictEqual([id]);
    expect(api.deleted).toStrictEqual([id]);
    expect(spend.usage).toMatchObject({ input: 3000, output: 40 });
    expect(spend.dollars).toBeGreaterThan(0);
    expect(spend.model).toBe(MODEL);
  });

  it("counts nothing when what the session used cannot be found out", async () => {
    const { api, lines, maker } = pretend(finished({ hangs: true }));
    const id = await maker.begin({ forPost: false, what: "a kite" });
    api.fail("sessions.retrieve", apiError(500, "It broke."));
    const spend = await maker.stop(id);

    expect(spend.dollars).toBe(0);
    expect(spend.usage).toStrictEqual({
      cached: 0,
      input: 0,
      output: 0,
      reasoning: 0,
    });
    expect(lines).toStrictEqual([
      `Could not remove session ${id}: 500 It broke. (type: api_error)`,
    ]);
  });

  it("is no trouble if the session has already gone", async () => {
    const { lines, maker } = pretend(finished());
    const spend = await maker.stop("session_gone");

    expect(spend.dollars).toBe(0);
    expect(lines).toStrictEqual([]);
  });
});
