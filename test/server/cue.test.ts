import { describe, expect, it } from "vitest";

import { cueOf, remember } from "../../src/server/memory/cue.ts";
import type { Memory, MemoryState } from "../../src/server/memory/memory.ts";
import { emptyMemory } from "../../src/server/memory/memory.ts";
import { observe } from "../../src/server/mind/observation.ts";
import { DAY_MS } from "../../src/world/clock.ts";
import { createWorld } from "../../src/world/world.ts";

const START = 200 * DAY_MS;

const memory = (id: string, text: string, tier: Memory["tier"]): Memory => ({
  id,
  // Made the day before the one these tests are set on.
  madeOn: 0,
  recalls: 0,
  strength: 0.5,
  text,
  tier,
  touchedOn: 0,
});

const held: MemoryState = {
  ...emptyMemory(),
  memories: [
    memory("m1", "A nap in the Hollow is best when it rains.", "long"),
    memory("m2", "The ferry was late.", "short"),
    memory("m3", "Moss grows on the shed roof.", "long"),
  ],
};

/** Pikku at home on the first morning, having just heard some news. */
const atHome = (news: string[] = []) =>
  observe(
    createWorld(1, START),
    START,
    1,
    news.map((text) => ({ at: START, kind: "arrived" as const, text }))
  );

describe("what is going on, as a memory might share it", () => {
  it("is the place, what it is for, the weather and the news", () => {
    const observation = atHome(["The ferry came in."]);

    expect(cueOf(observation)).toBe(
      `the Hollow. nap. ${observation.weather}. The ferry came in.`
    );
  });

  it("is the landmark, out at one, where there is nothing to be done", () => {
    const world = createWorld(1, START);

    const observation = observe(
      {
        ...world,
        creature: {
          ...world.creature,
          activity: { ...world.creature.activity, landmark: "wall" },
        },
      },
      START,
      1,
      []
    );

    expect(cueOf(observation)).toBe(`the old wall. ${observation.weather}`);
  });

  it("has in it what only Pikku was there to see", () => {
    const observation = observe(createWorld(1, START), START, 1, [
      {
        aside: "One croaked and the rest answered.",
        at: START,
        kind: "finished",
        text: "Pikku sat with the frogs.",
      },
    ]);

    expect(cueOf(observation)).toContain(
      "Pikku sat with the frogs. One croaked and the rest answered."
    );
  });
});

describe("what an observation brings to mind", () => {
  it("is the memories that share a subject with it", () => {
    const { remembered, state } = remember(held, atHome());

    expect(remembered.recalled).toStrictEqual([
      "A nap in the Hollow is best when it rains.",
    ]);
    expect(state.memories[0]?.recalls).toBe(1);
  });

  it("takes in the news as well", () => {
    const { remembered } = remember(held, atHome(["The ferry came in."]));

    expect(remembered.recalled).toContain("The ferry was late.");
  });

  it("comes with the lasting memories, whatever is going on", () => {
    const { remembered } = remember(held, atHome());

    expect(remembered.known).toStrictEqual([
      "A nap in the Hollow is best when it rains.",
      "Moss grows on the shed roof.",
    ]);
  });

  it("is nothing when Pikku remembers nothing", () => {
    const empty = emptyMemory();
    const { remembered, state } = remember(empty, atHome());

    expect(remembered).toStrictEqual({ known: [], recalled: [] });
    expect(state).toBe(empty);
  });
});
