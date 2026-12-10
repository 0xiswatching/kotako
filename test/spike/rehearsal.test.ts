import { describe, expect, it } from "bun:test";

import { createBudget } from "../../scripts/spike/budget.ts";
import type { RehearseOptions } from "../../scripts/spike/rehearsal.ts";
import {
  REHEARSAL_WORLD,
  asFailure,
  rehearse,
} from "../../scripts/spike/rehearsal.ts";
import { TurnError } from "../../src/server/mind/mind.ts";
import { CHECK_INSTRUCTIONS } from "../../src/server/mind/moderation.ts";
import type { Answer, Asked, FakeOptions } from "../fake-claude-api.ts";
import { createFakeApi } from "../fake-claude-api.ts";

const MODEL = "claude-haiku-5-5";
const PRICE = { cached: 0.01, input: 0.1, output: 0.5, written: 0.125 };

/** What one check costs: 3,000 tokens in and forty out, at Haiku's price. */
const A_CHECK = 0.00032;

const isCheck = (asked: Asked): boolean => asked.system === CHECK_INSTRUCTIONS;

/** A pretend Kotako who thinks aloud and watches, and a check that passes it. */
const watching = (asked: Asked): Answer =>
  isCheck(asked)
    ? { text: JSON.stringify({ fit: !asked.text.includes("foul") }) }
    : {
        text: JSON.stringify({
          do: { action: "watch" },
          thought: "The water is clear.",
        }),
      };

/** Runs a rehearsal on a pretend API, with a clock that ticks once a look. */
const run = async (
  fake: Partial<FakeOptions> = {},
  more: Partial<RehearseOptions> = {}
) => {
  const api = createFakeApi({ respond: watching, ...fake });
  const lines: string[] = [];
  let ticks = 0;

  const rehearsal = await rehearse({
    budget: createBudget(1),
    client: api.client,
    effort: "low",
    keep: false,
    log: (line) => {
      lines.push(line);
    },
    model: MODEL,
    now: () => {
      ticks += 1;

      return ticks * 100;
    },
    price: PRICE,
    timeoutMs: 1000,
    turns: 3,
    ...more,
  });

  return { api, lines, rehearsal };
};

describe("a rehearsal of the mind", () => {
  it("takes its turns in one session, as the world would give them", async () => {
    const { api, lines, rehearsal } = await run();

    expect(rehearsal.turns).toHaveLength(3);
    expect(rehearsal.turns[0]).toMatchObject({
      action: "watch",
      error: null,
      fit: true,
      heartbeat: 1,
      ms: 100,
      ok: true,
      thought: "The water is clear.",
      usage: { input: 3000, output: 40 },
    });
    expect(api.created.size).toBe(1);
    expect([...api.agents.values()]).toMatchObject([
      { name: `kotako-${REHEARSAL_WORLD}` },
    ]);
    expect(lines).toStrictEqual([
      "Turn 1: watch in 100 ms. The water is clear.",
      "Turn 2: watch in 100 ms. The water is clear.",
      "Turn 3: watch in 100 ms. The water is clear.",
    ]);
  });

  it("checks each thought as the world does, and counts what the checks cost", async () => {
    const { rehearsal } = await run();

    expect(rehearsal.checks.count).toBe(3);
    expect(rehearsal.checks.dollars).toBeCloseTo(3 * A_CHECK, 10);
  });

  it("says when a thought is not fit to show, and when there was none", async () => {
    const foul = await run({
      respond: (asked) =>
        isCheck(asked)
          ? watching(asked)
          : {
              text: JSON.stringify({
                do: { action: "think" },
                thought: "Something foul.",
              }),
            },
    });

    const silent = await run({
      respond: () => ({
        text: JSON.stringify({
          do: { action: "wait", minutes: 5 },
          thought: "",
        }),
      }),
    });

    expect(foul.rehearsal.turns[0]).toMatchObject({
      action: "think",
      fit: false,
    });
    expect(silent.rehearsal.turns[0]).toMatchObject({
      fit: null,
      thought: null,
    });
    expect(silent.rehearsal.checks.count).toBe(0);
    expect(silent.lines[0]).toBe("Turn 1: wait in 100 ms. (no thought)");
  });

  it("removes its session when it is done, unless asked to leave it", async () => {
    const tidy = await run();
    const kept = await run({}, { keep: true });

    expect(tidy.api.open()).toStrictEqual([]);
    expect(tidy.rehearsal.kept).toBeNull();
    expect(kept.api.open()).toStrictEqual(["session_1"]);
    expect(kept.rehearsal.kept).toBe("session_1");
  });

  it("goes on after a turn that fails, and says why it did, with what it cost", async () => {
    const { lines, rehearsal } = await run({
      respond: (asked) =>
        asked.turn === 0
          ? { error: "Too busy.", stop: "retries_exhausted", text: "" }
          : watching(asked),
    });

    expect(rehearsal.turns.map((turn) => turn.ok)).toStrictEqual([
      false,
      true,
      true,
    ]);
    expect(rehearsal.turns[0]).toMatchObject({
      action: null,
      error: "model_overloaded_error: Too busy.",
      fit: null,
      usage: { input: 3000 },
    });
    expect(rehearsal.turns[0]?.dollars).toBeGreaterThan(0);
    expect(lines[0]).toBe("Turn 1 failed: model_overloaded_error: Too busy.");
  });

  it("counts a turn that could not be asked for as one that failed, at no cost", async () => {
    const api = createFakeApi({ respond: watching });
    api.fail("agents.list", new Error("No route."));
    const lines: string[] = [];

    const rehearsal = await rehearse({
      budget: createBudget(1),
      client: api.client,
      effort: "low",
      keep: false,
      log: (line) => {
        lines.push(line);
      },
      model: MODEL,
      price: PRICE,
      timeoutMs: 1000,
      turns: 1,
    });

    expect(rehearsal.turns).toMatchObject([
      { dollars: 0, error: "Error: No route.", ok: false },
    ]);
    expect(rehearsal.turns[0]?.ms).toBeGreaterThanOrEqual(0);
    expect(rehearsal.kept).toBeNull();
  });

  it("stops when its budget is spent", async () => {
    const { lines, rehearsal } = await run(
      {},
      { budget: createBudget(0.0005), turns: 10 }
    );

    expect(rehearsal.turns).toHaveLength(1);
    expect(lines.at(-1)).toBe("Stopped after 1 turns: the budget is spent.");
  });

  it("takes only a turn's own failure for a failed turn", () => {
    const failure = new TurnError("Timed out.");

    expect(asFailure(failure)).toBe(failure);
    expect(() => asFailure(new RangeError("A fault of ours."))).toThrow(
      "A fault of ours."
    );
  });
});
