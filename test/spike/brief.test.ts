import { describe, expect, it } from "vitest";

import {
  ACTION_NAMES,
  TOOLS,
  describeObservation,
  instructionsFor,
  parseAction,
  parseDecision,
  parseThought,
} from "../../scripts/spike/brief.ts";
import { observe } from "../../src/server/mind/observation.ts";
import { DAY_MS } from "../../src/world/clock.ts";
import { PLACE_IDS } from "../../src/world/map.ts";
import { createWorld } from "../../src/world/world.ts";

const START = 200 * DAY_MS;

describe("what the model is told", () => {
  it("names every place in the instructions", () => {
    const instructions = instructionsFor("tool");

    for (const place of PLACE_IDS) {
      expect(instructions).toContain(`- ${place}: `);
    }
  });

  it("explains the actions in words only when there are no tools", () => {
    expect(instructionsFor("structured")).toContain("- use_place: ");
    expect(instructionsFor("tool")).not.toContain("- use_place: ");
  });

  it("offers a tool for each thing the world can do", () => {
    expect(TOOLS.map((tool) => tool.name)).toStrictEqual([...ACTION_NAMES]);
  });

  it("describes a turn in a few lines", () => {
    const world = createWorld(1, START);
    const news = [{ at: START, kind: "woke" as const, text: "Pikku woke up." }];
    const text = describeObservation(observe(world, START, 1, news));

    expect(text).toContain("You are at hollow, idle.");
    expect(text).toContain("belly 80, rest 80, company 80");
    expect(text).toContain("Using this place (nap, for rest): ready now.");
    expect(text).toContain("Since you last looked: Pikku woke up.");
  });
});

describe("reading what the model asked for", () => {
  it("reads each kind of action", () => {
    expect(parseAction("go_to", { place: "patch" })).toStrictEqual({
      ok: true,
      value: { place: "patch", type: "go_to" },
    });
    expect(parseAction("say", { text: "Morning." })).toStrictEqual({
      ok: true,
      value: { text: "Morning.", type: "say" },
    });
    expect(parseAction("wait", { seconds: 20 })).toStrictEqual({
      ok: true,
      value: { seconds: 20, type: "wait" },
    });
    expect(parseAction("use_place", {})).toStrictEqual({
      ok: true,
      value: { type: "use_place" },
    });
  });

  it("reads arguments that arrive as text", () => {
    expect(parseAction("go_to", '{"place":"cove"}')).toStrictEqual({
      ok: true,
      value: { place: "cove", type: "go_to" },
    });
  });

  it("turns down what makes no sense", () => {
    expect(parseAction("go_to", { place: "the moon" }).ok).toBeFalsy();
    expect(parseAction("say", { text: "  " }).ok).toBeFalsy();
    expect(parseAction("wait", { seconds: "a bit" }).ok).toBeFalsy();
    expect(parseAction("fly", {}).ok).toBeFalsy();
  });

  it("reads a thought and an action given together", () => {
    const text = JSON.stringify({
      action: "go_to",
      place: "patch",
      seconds: null,
      text: null,
      thought: "Breakfast.",
    });

    expect(parseDecision(text)).toStrictEqual({
      ok: true,
      value: {
        action: { place: "patch", type: "go_to" },
        thought: "Breakfast.",
      },
    });
  });

  it("turns down an answer that is not a decision", () => {
    expect(parseDecision("Off to the patch!").ok).toBeFalsy();
    expect(parseDecision('{"thought":"Hm."}').ok).toBeFalsy();
  });

  it("reads a closing thought", () => {
    expect(parseThought('{"thought":"Lovely leaves."}')).toBe("Lovely leaves.");
    expect(parseThought("Lovely leaves.")).toBeNull();
  });
});
