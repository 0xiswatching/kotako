import { describe, expect, it } from "bun:test";

import {
  NO_USAGE,
  PRICES,
  RUNNING_DOLLARS_AN_HOUR,
  addUsage,
  cachedShare,
  costOf,
  runningCost,
  toUsage,
} from "../../src/server/mind/cost.ts";

const NOTHING = { cached: 0, input: 0, output: 0, written: 0 };
const sonnet = PRICES.get("claude-sonnet-5-5") ?? NOTHING;

describe("the cost of a turn", () => {
  it("charges what was read from the cache at its own rate and the rest in full", () => {
    const usage = {
      cached: 900_000,
      input: 1_000_000,
      output: 0,
      reasoning: 0,
    };

    expect(costOf(usage, sonnet)).toBeCloseTo(0.2 + 0.09, 10);
  });

  it("charges what was written to the cache at its own rate too", () => {
    const usage = {
      cached: 0,
      input: 1_000_000,
      output: 0,
      reasoning: 0,
      written: 400_000,
    };

    expect(costOf(usage, sonnet)).toBeCloseTo(1.2 + 1, 10);
  });

  it("charges output", () => {
    const usage = { cached: 0, input: 0, output: 200_000, reasoning: 0 };

    expect(costOf(usage, sonnet)).toBeCloseTo(2, 10);
  });

  it("knows a price for every model Kotako is set to run on", () => {
    expect([...PRICES.keys()].toSorted()).toStrictEqual([
      "claude-fable-5-2",
      "claude-haiku-5-5",
      "claude-opus-5-5",
      "claude-sonnet-5-5",
    ]);
  });

  it("charges a session for the time it is at work, by the hour", () => {
    expect(RUNNING_DOLLARS_AN_HOUR).toBe(0.08);
    expect(runningCost(3_600_000)).toBeCloseTo(0.08, 10);
    expect(runningCost(4500)).toBeCloseTo(0.0001, 10);
    expect(runningCost(0)).toBe(0);
  });

  it("works out how much of the input was cached", () => {
    const usage = { cached: 750, input: 1000, output: 10, reasoning: 0 };

    expect(cachedShare(usage)).toBe(0.75);
    expect(cachedShare({ ...usage, cached: 0, input: 0 })).toBe(0);
  });

  it("adds usage up", () => {
    const usage = { cached: 1, input: 2, output: 3, reasoning: 4, written: 5 };

    expect(addUsage(usage, usage)).toStrictEqual({
      cached: 2,
      input: 4,
      output: 6,
      reasoning: 8,
      written: 10,
    });
    expect(addUsage(NO_USAGE, { ...NO_USAGE, input: 7 })).toMatchObject({
      input: 7,
      written: 0,
    });
  });

  it("adds what Claude counts apart into all that was read", () => {
    expect(
      toUsage({
        cache_creation_input_tokens: 50,
        cache_read_input_tokens: 1000,
        input_tokens: 150,
        output_tokens: 30,
      })
    ).toStrictEqual({
      cached: 1000,
      input: 1200,
      output: 30,
      reasoning: 0,
      written: 50,
    });
    expect(toUsage({ input_tokens: null })).toStrictEqual({
      cached: 0,
      input: 0,
      output: 0,
      reasoning: 0,
      written: 0,
    });
  });
});
