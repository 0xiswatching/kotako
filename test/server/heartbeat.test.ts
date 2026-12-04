import { describe, expect, it } from "vitest";

import type { LoopState } from "../../src/server/heartbeat.ts";
import { beat, createLoop } from "../../src/server/heartbeat.ts";
import type { Act, Mind } from "../../src/server/mind/mind.ts";
import type { Observation } from "../../src/server/mind/observation.ts";
import type { Action, ActionResult } from "../../src/world/actions.ts";
import { AWAKE_MS, DAY_MS, MINUTE, SECOND } from "../../src/world/clock.ts";
import type { World } from "../../src/world/world.ts";
import { createWorld } from "../../src/world/world.ts";

const SEED = 5;
const START = 200 * DAY_MS;

/** A mind that does as it is told and keeps a record of what it was shown. */
const scripted = (actions: Action[], thought = "Just because.") => {
  const seen: Observation[] = [];
  const results: ActionResult[] = [];
  const mind: Mind = {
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
      takeTurn: () => Promise.reject(new Error("The mind is unreachable.")),
    };
    const next = await beat(world, { ...loop, failures: 30 }, broken, START);
    expect(next.loop.nextBeatAt - START).toBe(10 * MINUTE);
  });
});
