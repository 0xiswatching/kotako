/**
 * A running total of what the run has spent, by our own sums. It is looked
 * at before every turn, so the run stops once the limit is reached.
 */
export interface Budget {
  readonly limit: number;
  spent: () => number;
  left: () => number;
  isSpent: () => boolean;
  spend: (dollars: number) => void;
}

export const createBudget = (limit: number): Budget => {
  let spent = 0;
  const left = (): number => Math.max(0, limit - spent);

  return {
    isSpent: () => spent >= limit,
    left,
    limit,
    spend: (dollars) => {
      spent += dollars;
    },
    spent: () => spent,
  };
};
