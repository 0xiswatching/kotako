import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

import type {
  CreatureAgent,
  GiftChecks,
  Offer,
} from "../../src/server/creature-agent.ts";
import type { Judge, Judged, Offering } from "../../src/server/jobs/gifts.ts";
import type { Mind } from "../../src/server/mind/mind.ts";
import { TurnError } from "../../src/server/mind/mind.ts";
import { trustWords } from "../../src/server/mind/moderation.ts";
import type { Observation } from "../../src/server/mind/observation.ts";
import { VISITOR_COOKIE } from "../../src/server/visitors.ts";
import { MINUTE, nextWakeAt } from "../../src/world/clock.ts";
import { GIFTS_PER_VISITOR, GIFTS_WAITING } from "../../src/world/gifts.ts";
import type { PlaceId } from "../../src/world/map.ts";
import { PLACES } from "../../src/world/map.ts";
import type { GiftAnswer } from "../../src/world/pages.ts";
import { CREATURE_NAME } from "../../src/world/viewer.ts";
import { tinyJpeg } from "../server/fixtures/tiny-jpeg.ts";

const ORIGIN = "http://pikku.test";

/** Longer than the walk from anywhere to anywhere. */
const WALK_MS = 5 * MINUTE;

const TRUSTING: GiftChecks = { picture: trustWords, words: trustWords };

const SPEND = {
  dollars: 0.001,
  model: "judge-model",
  usage: { cached: 0, input: 7000, output: 30, reasoning: 0 },
};

/** A judge that makes the same thing of every gift, and keeps what it saw. */
const judging =
  (judged: Judged, shown: Offering[] = []): Judge =>
  (offering) => {
    shown.push(offering);

    return Promise.resolve({ judged, spend: SPEND });
  };

const KEEPS: Judged = { caption: null, outcome: "kept" };

/** Where a seeker is pointed. A test moves it by changing the place. */
interface Target {
  place: PlaceId;
}

/** A mind that walks to wherever it is pointed, and stays there. */
const seeker = (seen: Observation[], target: Target): Mind => ({
  moderate: trustWords,
  takeTurn: async (observation, act) => {
    seen.push(observation);
    await act({
      action:
        observation.place === target.place
          ? { minutes: 1, type: "wait" }
          : { place: target.place, type: "go_to" },
      id: `seeker-${observation.heartbeat}`,
    });

    return { thought: "Off I go." };
  },
});

const aNote = (note: string, cookie: string | null = null): Offer => ({
  cookie,
  kind: "note",
  name: " Sam ",
  note,
  picture: null,
});

const aPicture = (): Offer => ({
  cookie: null,
  kind: "picture",
  name: "Sam",
  note: null,
  picture: tinyJpeg(),
});

/** Where a gift that was taken landed. */
const placeOf = (answer: GiftAnswer): PlaceId => {
  if (!answer.ok || answer.gift.place === null) {
    throw new Error("The gift was not taken.");
  }

  return answer.gift.place;
};

const whyOf = (answer: GiftAnswer): string => (answer.ok ? "ok" : answer.why);

/** The cookie a browser would send back after being given this value. */
const cookieOf = (sealed: string | null): string =>
  `${VISITOR_COOKIE}=${sealed ?? ""}`;

/**
 * Walks Pikku to a place the morning after, lets whatever is waiting there
 * be looked at and told, and gives the mind one more turn to hear of it.
 */
const visit = async (agent: CreatureAgent, morning: number) => {
  await agent.beatAt(morning);
  const there = morning + WALK_MS;
  await agent.beatAt(there);
  const started = agent.startJudging(there);
  await agent.whenJudged();
  const told = agent.tellGifts(there + 10_000);
  await agent.beatAt(there + 2 * MINUTE);

  return { started, there, told };
};

describe("a note left for Pikku", () => {
  it("waits where it lands until Pikku comes by, then is told as news", async () => {
    const seen: Observation[] = [];
    const shown: Offering[] = [];

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("gifted"),
      async (agent: CreatureAgent, state) => {
        await agent.onStart();
        const target: Target = { place: "hollow" };
        agent.useMind(seeker(seen, target));
        agent.useGiftChecks(TRUSTING);
        agent.useJudge(judging(KEEPS, shown));
        const left = await agent.leaveGift(aNote("Hello from\nthe mainland!"));
        target.place = placeOf(left.answer);
        const waiting = agent.state?.gifts;
        const morning = nextWakeAt(Date.now());
        const early = agent.startJudging(morning);
        const visited = await visit(agent, morning);

        return {
          again: agent.tellGifts(visited.there + 11_000),
          early,
          gifts: state.storage.sql
            .exec(
              "SELECT name, note, status, outcome, attempts, dollars FROM gifts"
            )
            .toArray(),
          kept: agent.state?.gifts,
          news: seen.at(-1)?.news.map((event) => event.text),
          place: target.place,
          visited,
          waiting,
        };
      }
    );

    const where = PLACES[result.place].name;

    expect(result).toMatchObject({
      again: false,
      early: false,
      visited: { started: true, told: true },
    });
    expect(result.place).not.toBe("hollow");
    expect(shown).toStrictEqual([
      {
        from: "Sam",
        kind: "note",
        note: "Hello from the mainland!",
        picture: null,
      },
    ]);
    expect(result.news).toContain(
      `Pikku found a note from Sam at ${where} and kept it. It says: “Hello from the mainland!”`
    );
    expect([result.waiting, result.kept, result.gifts]).toMatchObject([
      [{ kind: "note", place: result.place, state: "waiting" }],
      [{ kind: "note", place: result.place, state: "kept" }],
      [
        {
          attempts: 1,
          dollars: 0.001,
          name: "Sam",
          note: "Hello from the mainland!",
          outcome: "kept",
          status: "judged",
        },
      ],
    ]);
  });

  it("is shown to its own visitor, and to everyone once Pikku has kept it", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("gifted"),
      async (agent: CreatureAgent) => {
        const second = await agent.leaveGift(aNote("And another thing."));

        return {
          mine: await agent.readOwnGifts(cookieOf(second.sealed)),
          page: agent.readGifts(),
          stranger: await agent.readOwnGifts(null),
        };
      }
    );

    expect(result.page).toMatchObject({
      kept: [{ caption: null, from: "Sam", note: "Hello from the mainland!" }],
      open: true,
      waiting: 1,
    });
    expect(result.mine).toMatchObject({
      gifts: [{ fate: null, kind: "note" }],
      left: GIFTS_PER_VISITOR - 1,
    });
    expect(result.stranger).toStrictEqual({
      gifts: [],
      left: GIFTS_PER_VISITOR,
    });
  });
});

describe("what a visitor may leave", () => {
  it("is only so many things in a day, however they are judged", async () => {
    const answers = await runInDurableObject(
      env.CreatureAgent.getByName("generous"),
      async (agent: CreatureAgent) => {
        await agent.onStart();
        agent.useGiftChecks(TRUSTING);
        agent.useJudge(judging(KEEPS));
        const first = await agent.leaveGift(aNote("One."));
        const cookie = cookieOf(first.sealed);
        const more: GiftAnswer[] = [];

        for (let left = 1; left <= GIFTS_PER_VISITOR; left += 1) {
          // oxlint-disable-next-line no-await-in-loop -- one after another, as a visitor would.
          const next = await agent.leaveGift(aNote(`Number ${left}.`, cookie));
          more.push(next.answer);
        }

        const other = await agent.leaveGift(aNote("From someone else."));

        const forged = await agent.leaveGift(
          aNote("Me again.", `${VISITOR_COOKIE}=someone.else`)
        );

        return {
          forged: forged.sealed !== null,
          more: more.map((answer) => whyOf(answer)),
          other: whyOf(other.answer),
        };
      }
    );

    expect(answers.more).toStrictEqual([
      ...Array.from({ length: GIFTS_PER_VISITOR - 1 }, () => "ok"),
      "limit",
    ]);
    expect(answers.other).toBe("ok");
    expect(answers.forged).toBeTruthy();
  });

  it("is nothing once the island has all it can hold", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("crowded"),
      async (agent: CreatureAgent) => {
        await agent.onStart();
        agent.useGiftChecks(TRUSTING);
        agent.useJudge(judging(KEEPS));
        const answers: GiftAnswer[] = [];

        for (let left = 0; left <= GIFTS_WAITING; left += 1) {
          // oxlint-disable-next-line no-await-in-loop -- one after another.
          const next = await agent.leaveGift(aNote(`Note ${left}.`));
          answers.push(next.answer);
        }

        return {
          places: new Set(agent.state?.gifts?.map((gift) => gift.place)),
          whys: answers.map((answer) => whyOf(answer)),
        };
      }
    );

    expect(result.whys.slice(0, GIFTS_WAITING)).toStrictEqual(
      Array.from({ length: GIFTS_WAITING }, () => "ok")
    );
    expect(result.whys.at(-1)).toBe("full");
    // Every place but the one Pikku is at has something before any has two.
    expect(result.places.size).toBe(Object.keys(PLACES).length - 1);
    expect(result.places.has("hollow")).toBeFalsy();
  });

  it("is not something that fails the check, of which nothing is kept", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("guarded"),
      async (agent: CreatureAgent, state) => {
        await agent.onStart();
        const checked: string[] = [];
        agent.useGiftChecks({
          picture: trustWords,
          words: (text) => {
            checked.push(text);

            return Promise.resolve(false);
          },
        });
        agent.useJudge(judging(KEEPS));
        const left = await agent.leaveGift(aNote("Something horrid."));

        return {
          checked,
          mine: await agent.readOwnGifts(cookieOf(left.sealed)),
          onMap: agent.state?.gifts,
          rows: state.storage.sql
            .exec("SELECT name, note, place, status, outcome FROM gifts")
            .toArray(),
          why: whyOf(left.answer),
        };
      }
    );

    expect(result.why).toBe("unfit");
    expect(result.checked).toStrictEqual(["Sam\nSomething horrid."]);
    expect(result.onMap).toStrictEqual([]);
    expect(result.rows).toStrictEqual([
      { name: "", note: null, outcome: "unfit", place: null, status: "judged" },
    ]);
    expect(result.mine).toMatchObject({
      gifts: [{ fate: "unfit", place: null }],
      left: GIFTS_PER_VISITOR - 1,
    });
  });

  it("is nothing at all when there is nothing to check it with", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("shut"),
      async (agent: CreatureAgent) => {
        await agent.onStart();
        // No checks and no judge are set: the tests have no key for either.
        const empty = await agent.leaveGift(aNote("Hello?"));
        agent.useGiftChecks(TRUSTING);
        agent.useJudge(judging(KEEPS));
        const blank = await agent.leaveGift(aNote(" \n "));
        const long = await agent.leaveGift(aNote("x".repeat(141)));

        const broken = await agent.leaveGift({
          ...aPicture(),
          picture: tinyJpeg().subarray(0, 300),
        });

        return {
          open: agent.readGifts()?.open,
          whys: [empty, blank, long, broken].map((left) => whyOf(left.answer)),
        };
      }
    );

    expect(result.whys).toStrictEqual(["closed", "empty", "empty", "picture"]);
    expect(result.open).toBeTruthy();
  });
});

const text = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => String.fromCodePoint(byte)).join("");

describe("a picture left for Pikku", () => {
  it("is kept without the camera's notes, and shown to the judge alone", async () => {
    const shown: Offering[] = [];
    const checked: string[] = [];

    const result = await runInDurableObject(
      env.CreatureAgent.getByName(CREATURE_NAME),
      async (agent: CreatureAgent) => {
        await agent.onStart();
        const target: Target = { place: "hollow" };
        agent.useMind(seeker([], target));
        agent.useGiftChecks({
          picture: (url) => {
            checked.push(url);

            return Promise.resolve(true);
          },
          words: trustWords,
        });
        agent.useJudge(
          judging(
            { caption: "A capybara asleep in the sun.", outcome: "kept" },
            shown
          )
        );
        const left = await agent.leaveGift(aPicture());
        target.place = placeOf(left.answer);
        const id = left.answer.ok ? left.answer.gift.id : "";
        const before = agent.giftPicture(id);
        const stored = await env.PICTURES.get(`gifts/${id}.jpg`);
        const bytes = new Uint8Array((await stored?.arrayBuffer()) ?? []);
        const visited = await visit(agent, nextWakeAt(Date.now()));

        return {
          after: agent.giftPicture(id),
          before,
          id,
          kept: agent.readGifts()?.kept,
          stored: text(bytes),
          visited,
        };
      }
    );

    expect(result.stored).toContain("JFIF");
    expect(result.stored).not.toContain("Exif");
    expect(checked).toStrictEqual([shown[0]?.picture]);
    expect(
      shown[0]?.picture?.startsWith("data:image/jpeg;base64,")
    ).toBeTruthy();
    expect(result).toMatchObject({
      after: `gifts/${result.id}.jpg`,
      before: null,
      kept: [{ caption: "A capybara asleep in the sun.", kind: "picture" }],
      visited: { started: true, told: true },
    });
  });

  it("is served to anyone once Pikku has kept it, and the page says so", async () => {
    const page = await exports.default.fetch(
      new Request(`${ORIGIN}/api/gifts`)
    );

    const body: { open: boolean; siteKey: string; kept: { id: string }[] } =
      await page.json();

    const picture = await exports.default.fetch(
      new Request(`${ORIGIN}/api/gifts/${body.kept[0]?.id}.jpg`)
    );

    const missing = await exports.default.fetch(
      new Request(
        `${ORIGIN}/api/gifts/11111111-2222-4333-8444-555555555555.jpg`
      )
    );

    const mine = await exports.default.fetch(
      new Request(`${ORIGIN}/api/gifts/mine`)
    );

    expect(body).toMatchObject({
      open: true,
      siteKey: "1x00000000000000000000AA",
    });
    expect(picture.headers.get("Content-Type")).toBe("image/jpeg");
    expect(text(new Uint8Array(await picture.arrayBuffer()))).toContain("JFIF");
    expect(missing.status).toBe(404);
    await expect(mine.json()).resolves.toStrictEqual({
      gifts: [],
      left: GIFTS_PER_VISITOR,
    });
  });

  it("is deleted when Pikku lets it go", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("picky"),
      async (agent: CreatureAgent) => {
        await agent.onStart();
        const target: Target = { place: "hollow" };
        const seen: Observation[] = [];
        agent.useMind(seeker(seen, target));
        agent.useGiftChecks(TRUSTING);
        agent.useJudge(judging({ caption: "A blur.", outcome: "gone" }));
        const left = await agent.leaveGift(aPicture());
        target.place = placeOf(left.answer);
        const id = left.answer.ok ? left.answer.gift.id : "";
        const before = await env.PICTURES.head(`gifts/${id}.jpg`);
        await visit(agent, nextWakeAt(Date.now()));

        return {
          after: await env.PICTURES.head(`gifts/${id}.jpg`),
          before: before !== null,
          news: seen.at(-1)?.news.map((event) => event.text),
          onMap: agent.state?.gifts,
          place: target.place,
          shown: agent.giftPicture(id),
        };
      }
    );

    expect(result).toMatchObject({ after: null, before: true, shown: null });
    expect(result.onMap).toStrictEqual([]);
    expect(result.news).toContain(
      `Pikku found a picture from Sam at ${PLACES[result.place].name}, had a look and let the wind take it.`
    );
  });
});

describe("a gift that cannot be looked at", () => {
  it("is left for a while, tried again, and lost in the end", async () => {
    const result = await runInDurableObject(
      env.CreatureAgent.getByName("unlucky"),
      async (agent: CreatureAgent, state) => {
        await agent.onStart();
        const target: Target = { place: "hollow" };
        const seen: Observation[] = [];
        agent.useMind(seeker(seen, target));
        agent.useGiftChecks(TRUSTING);
        agent.useJudge(() =>
          Promise.reject(new TurnError("The judge was out.", SPEND))
        );
        const left = await agent.leaveGift(aNote("Hello?"));
        target.place = placeOf(left.answer);
        const first = await visit(agent, nextWakeAt(Date.now()));
        const tooSoon = agent.startJudging(first.there + MINUTE);
        const tries: boolean[] = [];

        for (const later of [11, 22, 33]) {
          tries.push(agent.startJudging(first.there + later * MINUTE));
          // oxlint-disable-next-line no-await-in-loop -- one try after another.
          await agent.whenJudged();
        }

        const told = agent.tellGifts(first.there + 34 * MINUTE);

        return {
          first,
          rows: state.storage.sql
            .exec("SELECT status, outcome, attempts, error, dollars FROM gifts")
            .toArray(),
          text: agent.state?.events[0]?.text,
          told,
          tooSoon,
          tries,
          where: PLACES[target.place].name,
        };
      }
    );

    expect(result).toMatchObject({
      first: { started: true, told: false },
      told: true,
      tooSoon: false,
      tries: [true, true, false],
    });
    expect(result.rows).toStrictEqual([
      {
        attempts: 3,
        dollars: 0.003,
        error: "The judge was out.",
        outcome: "lost",
        status: "judged",
      },
    ]);
    expect(result.text).toBe(
      `Something was left for Pikku at ${result.where}, but the wind took it before Pikku could look.`
    );
  });
});
