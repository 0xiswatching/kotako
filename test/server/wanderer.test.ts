import { describe, expect, it } from "bun:test";

import { beat, createLoop } from "../../src/server/heartbeat.ts";
import { observe } from "../../src/server/mind/observation.ts";
import { createWanderer } from "../../src/server/mind/wanderer.ts";
import type { Action } from "../../src/world/actions.ts";
import { isUse } from "../../src/world/activities.ts";
import { ANIMAL_KINDS, animalsAt } from "../../src/world/animals.ts";
import {
  DAY_MS,
  MINUTE,
  SECOND,
  SLEEPS_A_DAY,
  SLEEP_MS,
  bedtimeAt,
  dayStartAt,
  isSleepTime,
} from "../../src/world/clock.ts";
import { moodOf } from "../../src/world/feelings.ts";
import type { PlaceId } from "../../src/world/map.ts";
import type { NeedId } from "../../src/world/needs.ts";
import { NEED_IDS } from "../../src/world/needs.ts";
import type { WorldEvent } from "../../src/world/world.ts";
import { advanceWorld, createWorld } from "../../src/world/world.ts";

/** A morning, as Pikku wakes. */
const START = dayStartAt(300 * DAY_MS);
const DAYS = 4;
const TICK = 10 * SECOND;
const SAMPLE_EVERY = 5 * MINUTE;

/** Runs the wanderer through whole days the way the real loop would. */
const live = async (seed: number) => {
  let world = createWorld(seed, START);
  let loop = createLoop(START);
  const mind = createWanderer(seed);
  const events: WorldEvent[] = [];
  const uses = new Set<string>();
  const watched = new Set<string>();
  const thoughts: string[] = [];

  const needTotals = new Map<NeedId, number>();

  let moodTotal = 0;
  let samples = 0;
  let leastRest = 1;
  const restOnWaking: number[] = [];

  for (let at = START; at < START + DAYS * DAY_MS; at += TICK) {
    if (at >= loop.nextBeatAt) {
      // oxlint-disable-next-line no-await-in-loop -- each beat follows the last.
      const next = await beat(world, loop, mind, at);
      ({ world, loop } = next);
      events.push(...next.events);

      if (next.events.some((event) => event.kind === "woke")) {
        restOnWaking.push(world.creature.needs.rest);
      }

      const thought = next.turn?.thought ?? null;

      if (thought !== null) {
        thoughts.push(thought);
      }

      if (isUse(world.creature.activity.kind)) {
        uses.add(world.creature.activity.kind);
      }

      if (world.creature.activity.kind === "watching") {
        watched.add(animalsAt(world.creature.activity.placeId) ?? "");
      }
    }

    if ((at - START) % SAMPLE_EVERY === 0 && !isSleepTime(at)) {
      const { creature } = advanceWorld(world, at).world;
      samples += 1;
      moodTotal += moodOf(creature);
      leastRest = Math.min(leastRest, creature.needs.rest);

      for (const id of NEED_IDS) {
        needTotals.set(id, (needTotals.get(id) ?? 0) + creature.needs[id]);
      }
    }
  }

  return {
    averageMood: moodTotal / samples,
    averageNeeds: NEED_IDS.map((id) => (needTotals.get(id) ?? 0) / samples),
    events,
    leastRest,
    restOnWaking,
    thoughts,
    turns: loop.turns,
    uses,
    watched,
  };
};

/** What the wanderer asks for with nothing pressing, at a place in the rain. */
const inTheRain = async (
  placeId: PlaceId,
  heartbeat: number
): Promise<Action | null> => {
  const world = createWorld(1, START);
  let asked: Action | null = null;

  await createWanderer(1).takeTurn(
    {
      ...observe(
        {
          ...world,
          creature: {
            ...world.creature,
            activity: { ...world.creature.activity, placeId },
            needs: { belly: 1, comfort: 1, curiosity: 1, rest: 1, social: 1 },
          },
        },
        START,
        heartbeat,
        []
      ),
      weather: "rain",
    },
    (call) => {
      asked = call.action;

      return { ok: true, summary: "" };
    }
  );

  return asked;
};

const HEARTBEATS = Array.from({ length: 40 }, (_, index) => index + 1);

describe("the wanderer in the rain", () => {
  it("comes in to the nearest cover when it is out in the open", async () => {
    const from = ["soak", "patch", "jetty"] as const;

    const asked = await Promise.all(
      from.map((placeId) => inTheRain(placeId, 1))
    );

    expect(asked).toStrictEqual([
      { place: "shed", type: "go_to" },
      { place: "hollow", type: "go_to" },
      { place: "cafe", type: "go_to" },
    ]);
  });

  it("stays in while it is under cover", async () => {
    const asked = await Promise.all(
      HEARTBEATS.map((heartbeat) => inTheRain("lookout", heartbeat))
    );

    expect(asked.filter((action) => action?.type === "go_to")).toStrictEqual(
      []
    );
    expect(new Set(asked.map((action) => action?.type)).size).toBeGreaterThan(
      1
    );
  });
});

describe.each([1, 2, 3])("the wanderer, seed %i", (seed) => {
  const lived = live(seed);

  it("never asks for anything the world has to refuse", async () => {
    const { events } = await lived;
    expect(events.map((event) => event.kind)).not.toContain("refused");
  });

  it("never says a word, having none of its own to say", async () => {
    const { thoughts, turns } = await lived;
    expect(turns).toBeGreaterThan(100);
    expect(thoughts).toHaveLength(0);
  });

  it("goes to bed four times a day, missing no sleep, and gets up again", async () => {
    const { events } = await lived;
    const bedtimes = events.filter((event) => event.kind === "slept");
    const late = bedtimes.map((event) => event.at - bedtimeAt(event.at));
    const lateInAll = late.reduce((sum, ms) => sum + ms, 0);

    expect(bedtimes).toHaveLength(SLEEPS_A_DAY * DAYS);
    // It is in bed within a few minutes as a rule, and always before the
    // half hour is up, however long the thing it was in the middle of.
    expect(lateInAll / late.length).toBeLessThan(5 * MINUTE);
    expect(Math.max(...late)).toBeLessThan(SLEEP_MS);
    expect(events.filter((event) => event.kind === "woke")).toHaveLength(
      SLEEPS_A_DAY * DAYS - 1
    );
  });

  it("wakes rested from every sleep, and is never worn out between them", async () => {
    const { leastRest, restOnWaking } = await lived;

    expect(Math.min(...restOnWaking)).toBeGreaterThan(0.9);
    expect(leastRest).toBeGreaterThan(0.5);
  });

  it("makes use of every place on the island", async () => {
    const { uses } = await lived;
    expect(uses.size).toBe(8);
  });

  it("drops in on every kind of animal", async () => {
    const { watched } = await lived;
    expect([...watched].toSorted()).toStrictEqual(ANIMAL_KINDS.toSorted());
  });

  it("keeps itself fed, rested and in good spirits", async () => {
    const { averageMood, averageNeeds } = await lived;
    expect(Math.min(...averageNeeds)).toBeGreaterThan(0.5);
    expect(averageMood).toBeGreaterThan(0.4);
  });

  it("leaves the track now and then, and comes across what is out there", async () => {
    const { events } = await lived;
    const texts = events.map((event) => event.text);
    const found = texts.filter((text) => text.includes("came across"));

    expect(
      texts.some((text) => text.includes("had a wander round"))
    ).toBeTruthy();
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThanOrEqual(DAYS);
    expect(new Set(found).size).toBe(found.length);
  });

  it("takes a turn every few minutes", async () => {
    const { turns } = await lived;
    expect(turns / DAYS).toBeGreaterThan(110);
    expect(turns / DAYS).toBeLessThan(400);
  });
});
