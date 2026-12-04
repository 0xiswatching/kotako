import { describe, expect, it } from "vitest";

import {
  PRICES,
  addUsage,
  cachedShare,
  costOf,
  createBudget,
} from "../../scripts/spike/cost.ts";

const terra = PRICES["gpt-6.1-terra"] ?? { cached: 0, input: 0, output: 0 };

describe("the cost of a turn", () => {
  it("charges cached input at the cached rate and the rest in full", () => {
    const usage = {
      cached: 900_000,
      input: 1_000_000,
      output: 0,
      reasoning: 0,
    };

    expect(costOf(usage, terra)).toBeCloseTo(0.1 + 0.045, 10);
  });

  it("charges output, which already includes the reasoning", () => {
    const usage = { cached: 0, input: 0, output: 200_000, reasoning: 150_000 };

    expect(costOf(usage, terra)).toBeCloseTo(1, 10);
  });

  it("works out how much of the input was cached", () => {
    const usage = { cached: 750, input: 1000, output: 10, reasoning: 0 };

    expect(cachedShare(usage)).toBe(0.75);
    expect(cachedShare({ ...usage, cached: 0, input: 0 })).toBe(0);
  });

  it("adds usage up", () => {
    const usage = { cached: 1, input: 2, output: 3, reasoning: 4 };

    expect(addUsage(usage, usage)).toStrictEqual({
      cached: 2,
      input: 4,
      output: 6,
      reasoning: 8,
    });
  });
});

describe("the budget", () => {
  it("is spent once the limit is reached", () => {
    const budget = createBudget(1);
    budget.spend(0.6);

    expect(budget.isSpent()).toBeFalsy();
    expect(budget.left()).toBeCloseTo(0.4, 10);

    budget.spend(0.4);

    expect(budget.isSpent()).toBeTruthy();
    expect(budget.left()).toBe(0);
  });

  it("gives a new session what is left, in whole cents", () => {
    const budget = createBudget(2);
    budget.spend(0.755);

    expect(budget.sessionLimitCents()).toBe(125);
  });

  it("never gives a session less than a cent, the least the API allows", () => {
    const budget = createBudget(1);
    budget.spend(1.5);

    expect(budget.sessionLimitCents()).toBe(1);
  });
});
