import { describe, expect, it } from "vitest";

import type { LoopState } from "../../src/server/heartbeat.ts";
import { beat, createLoop, paceOf } from "../../src/server/heartbeat.ts";
import type { Act, Mind, Spend } from "../../src/server/mind/mind.ts";
import { TurnError } from "../../src/server/mind/mind.ts";
import type { Moderate } from "../../src/server/mind/moderation.ts";
import { trustWords } from "../../src/server/mind/moderation.ts";
import type { Observation } from "../../src/server/mind/observation.ts";
import type { Action, ActionResult } from "../../src/world/actions.ts";
import { AWAKE_MS, DAY_MS, MINUTE, SECOND } from "../../src/world/clock.ts";
import type { World } from "../../src/world/world.ts";
import { createWorld } from "../../src/world/world.ts";

const SEED = 5;
const START = 200 * DAY_MS;

/** A mind that does as it is told and keeps a record of what it was shown. */
const scripted = (
  actions: Action[],
  thought = "Just because.",
  moderate: Moderate = trustWords
) => {
  const seen: Observation[] = [];
  const results: ActionResult[] = [];
  const mind: Mind = {
    moderate,
    takeTurn: async (observation, act) => {
      seen.push(observation);
      for (const action of actions) {
        // oxlint-disable-next-line no-await-in-loop -- actions happen in order.
        results.push(await act({ action, id: `test-${seen.length}` }));
      }
      return { thought };
    },
  };
  return { mind, results, seen };
};

/** What a turn on a model might cost, with a given share of it cached. */
const spendOf = (input: number, cached: number): Spend => ({
  dollars: 0.02,
  model: "test-model",
  usage: { cached, input, output: 50, reasoning: 0 },
});

/** A mind that does nothing, and charges for it. */
const costing = (spend: Spend): Mind => ({
  moderate: trustWords,
  takeTurn: () => Promise.resolve({ spend, thought: null }),
});

/** A check that fails everything, and one that cannot be made at all. */
const unfit: Moderate = () => Promise.resolve(false);
const down: Moderate = () => Promise.reject(new Error("No answer."));

const fresh = (at = START): { world: World; loop: LoopState } => ({
  loop: createLoop(at),
  world: createWorld(SEED, at),
});

describe("heartbeat", () => {
  it("gives the mind a turn when Pikku has nothing on", async () => {
    const { world, loop } = fresh();
    const { mind, seen } = scripted([{ place: "patch", type: "go_to" }]);
    const next = await beat(world, loop, mind, START);

    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ heartbeat: 1, place: "hollow" });
    expect(next.world.creature.activity.kind).toBe("walking");
    expect(next.loop).toMatchObject({ thought: "Just because.", turns: 1 });
  });

  it("waits for a walk to end before asking the mind again", async () => {
    const { world, loop } = fresh();
    const { mind, seen } = scripted([{ place: "patch", type: "go_to" }]);
    const walking = await beat(world, loop, mind, START);
    const arrival = walking.world.creature.activity.endsAt ?? 0;
    expect(walking.loop.nextBeatAt).toBe(arrival);

    const midway = await beat(
      walking.world,
      walking.loop,
      mind,
      START + SECOND
    );
    expect(seen).toHaveLength(1);
    expect(midway.loop.turns).toBe(1);
    expect(midway.loop.nextBeatAt).toBe(arrival);
  });

  it("tells the mind what happened since it last looked", async () => {
    const { world, loop } = fresh();
    const { mind, seen } = scripted([{ place: "patch", type: "go_to" }]);
    const walking = await beat(world, loop, mind, START);
    const arrival = walking.world.creature.activity.endsAt ?? 0;

    const watcher = scripted([]);
    const arrived = await beat(
      walking.world,
      walking.loop,
      watcher.mind,
      arrival
    );
    expect(seen).toHaveLength(1);
    expect(watcher.seen[0]?.news).toMatchObject([{ kind: "arrived" }]);
    expect(watcher.seen[0]?.place).toBe("patch");
    expect(arrived.loop.inbox).toStrictEqual([]);
  });

  it("comes back sooner when Pikku is lively than when Pikku is worn out", async () => {
    const lively = fresh();
    lively.world.creature.needs.rest = 1;
    const tired = fresh();
    tired.world.creature.needs.rest = 0.1;
    const { mind } = scripted([]);

    const quick = await beat(lively.world, lively.loop, mind, START);
    const slow = await beat(tired.world, tired.loop, mind, START);
    expect(quick.loop.nextBeatAt - START).toBeLessThan(6 * SECOND);
    expect(slow.loop.nextBeatAt - START).toBeGreaterThan(12 * SECOND);
  });

  it("lets the mind do only one thing each turn", async () => {
    const { world, loop } = fresh();
    const { mind, results } = scripted([
      { place: "patch", type: "go_to" },
      { place: "cove", type: "go_to" },
    ]);
    const next = await beat(world, loop, mind, START);
    expect(results.map((result) => result.ok)).toStrictEqual([true, false]);
    expect(next.world.creature.activity.route).toStrictEqual([
      "hollow",
      "patch",
    ]);
  });

  it("sends Pikku to bed at bedtime without asking the mind", async () => {
    const bedtime = START + AWAKE_MS;
    const { world, loop } = fresh(bedtime);
    const { mind, seen } = scripted([{ place: "cove", type: "go_to" }]);

    const asleep = await beat(world, loop, mind, bedtime);
    expect(seen).toHaveLength(0);
    expect(asleep.world.creature.activity.kind).toBe("sleeping");
    expect(asleep.loop.nextBeatAt).toBe(START + DAY_MS);
    expect(asleep.loop.thought).toBeNull();
  });

  it("wakes the mind in the morning with the night's news", async () => {
    const bedtime = START + AWAKE_MS;
    const { world, loop } = fresh(bedtime);
    const { mind, seen } = scripted([{ place: "cove", type: "go_to" }]);

    const asleep = await beat(world, loop, mind, bedtime);
    const morning = await beat(asleep.world, asleep.loop, mind, START + DAY_MS);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.news).toMatchObject([{ kind: "slept" }, { kind: "woke" }]);
    expect(morning.world.creature.activity.kind).toBe("walking");
  });

  it("backs off further each time the mind fails, then recovers", async () => {
    const { world, loop } = fresh();
    const broken: Mind = {
      moderate: trustWords,
      takeTurn: (_observation: Observation, _act: Act) =>
        Promise.reject(new Error("The mind is unreachable.")),
    };

    const first = await beat(world, loop, broken, START);
    expect(first.loop).toMatchObject({ failures: 1, turns: 1 });
    const firstWait = first.loop.nextBeatAt - START;

    const retryAt = first.loop.nextBeatAt;
    const second = await beat(first.world, first.loop, broken, retryAt);
    expect(second.loop.failures).toBe(2);
    expect(second.loop.nextBeatAt - retryAt).toBe(firstWait * 2);

    const { mind } = scripted([]);
    const recovered = await beat(
      second.world,
      second.loop,
      mind,
      second.loop.nextBeatAt
    );
    expect(recovered.loop.failures).toBe(0);
  });

  it("never waits more than ten minutes after a failure", async () => {
    const { world, loop } = fresh();
    const broken: Mind = {
      moderate: trustWords,
      takeTurn: () => Promise.reject(new Error("The mind is unreachable.")),
    };
    const next = await beat(world, { ...loop, failures: 30 }, broken, START);
    expect(next.loop.nextBeatAt - START).toBe(10 * MINUTE);
  });
});

describe("the record of a turn", () => {
  it("says what Pikku did and whether the world allowed it", async () => {
    const { world, loop } = fresh();
    const { mind } = scripted([{ place: "patch", type: "go_to" }]);
    const { turn } = await beat(world, loop, mind, START);

    expect(turn).toStrictEqual({
      accepted: true,
      action: "go_to patch",
      at: START,
      error: null,
      heartbeat: 1,
      ok: true,
      spend: null,
    });
  });

  it("says what the turn cost, when the mind is one that costs", async () => {
    const { world, loop } = fresh();
    const spend = spendOf(4000, 3000);
    const { turn } = await beat(world, loop, costing(spend), START);

    expect(turn).toMatchObject({ action: null, ok: true, spend });
  });

  it("still counts the cost of a turn that went wrong", async () => {
    const { world, loop } = fresh();
    const spend = spendOf(4000, 0);
    const broken: Mind = {
      moderate: trustWords,
      takeTurn: () => Promise.reject(new TurnError("It timed out.", spend)),
    };
    const { turn } = await beat(world, loop, broken, START);

    expect(turn).toMatchObject({ error: "It timed out.", ok: false, spend });
  });

  it("is left out when the mind was not asked", async () => {
    const bedtime = START + AWAKE_MS;
    const { world, loop } = fresh(bedtime);
    const { mind } = scripted([]);

    const { turn } = await beat(world, loop, mind, bedtime);

    expect(turn).toBeNull();
  });
});

describe("resting", () => {
  it("puts Pikku to bed without asking the mind, however early it is", async () => {
    const { world, loop } = fresh();
    const { mind, seen } = scripted([{ place: "cove", type: "go_to" }]);
    const restUntil = START + 2.5 * DAY_MS;
    const next = await beat(world, loop, mind, START, { restUntil });

    expect(seen).toHaveLength(0);
    expect(next.world.creature.activity.kind).toBe("sleeping");
    expect(next.loop.nextBeatAt).toBe(START + 3 * DAY_MS);
    expect(next.events).toMatchObject([
      { text: "Pikku was worn out and turned in early." },
    ]);
  });

  it("gives the mind its turns back once the rest is over", async () => {
    const { world, loop } = fresh();
    const { mind, seen } = scripted([]);
    const restUntil = START - SECOND;
    await beat(world, loop, mind, START, { restUntil });

    expect(seen).toHaveLength(1);
  });
});

describe("the pace", () => {
  it("is the usual one until there is enough to judge the cache by", () => {
    expect(paceOf({ cached: 0, input: 0 })).toBe(1);
    expect(paceOf({ cached: 0, input: 19_000 })).toBe(1);
  });

  it("is the usual one while the cache covers what it should", () => {
    expect(paceOf({ cached: 60_000, input: 100_000 })).toBe(1);
    expect(paceOf({ cached: 95_000, input: 100_000 })).toBe(1);
  });

  it("slows as the cache covers less, down to a quarter of the speed", () => {
    expect(paceOf({ cached: 30_000, input: 100_000 })).toBeCloseTo(2.5, 10);
    expect(paceOf({ cached: 0, input: 100_000 })).toBe(4);
  });

  it("leaves longer between turns when the cache stops helping", async () => {
    const { world, loop } = fresh();
    const warm = await beat(
      world,
      loop,
      costing(spendOf(30_000, 27_000)),
      START
    );
    const cold = await beat(world, loop, costing(spendOf(30_000, 0)), START);

    expect(cold.loop.nextBeatAt - START).toBe(
      (warm.loop.nextBeatAt - START) * 4
    );
  });
});

describe("checking Pikku's words", () => {
  const hello: Action = { text: "Hello there!", type: "say" };

  it("says words that pass the check", async () => {
    const { world, loop } = fresh();
    const { mind, results } = scripted([hello]);
    const next = await beat(world, loop, mind, START);

    expect(results[0]?.ok).toBeTruthy();
    expect(next.world.said?.text).toBe("Hello there!");
    expect(next.events).toMatchObject([{ kind: "said" }]);
  });

  it("never says words that fail it, and tells the mind so", async () => {
    const { world, loop } = fresh();
    const { mind, results } = scripted([hello], "Just because.", unfit);
    const next = await beat(world, loop, mind, START);

    expect(results[0]).toMatchObject({ ok: false });
    expect(next.world.said).toBeNull();
    expect(next.events).toHaveLength(0);
    expect(next.turn).toMatchObject({ accepted: false, ok: true });
  });

  it("keeps a thought that fails it to Pikku", async () => {
    const { world, loop } = fresh();
    const { mind } = scripted([], "Something unkind.", unfit);
    const next = await beat(
      world,
      { ...loop, thought: "Before." },
      mind,
      START
    );

    expect(next.loop.thought).toBe("Before.");
  });

  it("treats a check that cannot be made as one that failed", async () => {
    const { world, loop } = fresh();
    const { mind, results } = scripted([hello], "Just because.", down);
    const next = await beat(world, loop, mind, START);

    expect(results[0]).toMatchObject({ ok: false });
    expect(next.world.said).toBeNull();
    expect(next.loop.thought).toBeNull();
  });

  it("checks only what will be shown", async () => {
    const { world, loop } = fresh();
    const checked: string[] = [];
    const noting: Moderate = (text) => {
      checked.push(text);
      return Promise.resolve(true);
    };
    const { mind } = scripted(
      [{ place: "patch", type: "go_to" }],
      "Off I go.",
      noting
    );
    await beat(world, loop, mind, START);

    expect(checked).toStrictEqual(["Off I go."]);
  });
});
