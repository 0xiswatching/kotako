import { describe, expect, it } from "bun:test";

import { createBudget } from "../../scripts/spike/budget.ts";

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

  it("keeps count of what has been spent, past the limit too", () => {
    const budget = createBudget(1);
    budget.spend(0.75);
    budget.spend(0.75);

    expect(budget.spent()).toBe(1.5);
    expect(budget.limit).toBe(1);
    expect(budget.left()).toBe(0);
  });
});
