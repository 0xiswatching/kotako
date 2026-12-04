/**
 * What a turn costs. Prices are in US dollars per million tokens and were
 * read from OpenAI's pricing page on 2026-12-03. Check them before trusting
 * a projection made long after that.
 */

export interface Price {
  input: number;
  cached: number;
  output: number;
}

export const PRICES: Readonly<Record<string, Price>> = {
  "gpt-6-astra": { cached: 1, input: 10, output: 50 },
  "gpt-6-luna": { cached: 0.01, input: 0.1, output: 0.5 },
  "gpt-6-sol": { cached: 0.2, input: 2, output: 10 },
  "gpt-6.1-terra": { cached: 0.05, input: 1, output: 5 },
  "gpt-6.2-astra": { cached: 0.4, input: 8, output: 40 },
  "gpt-6.2-sol": { cached: 0.1, input: 2, output: 10 },
};

/** What one web search costs on top of its tokens. */
export const WEB_SEARCH_DOLLARS = 0.01;

/**
 * Tokens used by one turn. `input` includes the `cached` tokens, and
 * `output` includes the `reasoning` tokens, as the API reports them.
 */
export interface Usage {
  input: number;
  cached: number;
  output: number;
  reasoning: number;
}

export const NO_USAGE: Usage = { cached: 0, input: 0, output: 0, reasoning: 0 };

export const addUsage = (a: Usage, b: Usage): Usage => ({
  cached: a.cached + b.cached,
  input: a.input + b.input,
  output: a.output + b.output,
  reasoning: a.reasoning + b.reasoning,
});

const PER_MILLION = 1_000_000;

export const costOf = (usage: Usage, price: Price): number =>
  ((usage.input - usage.cached) * price.input +
    usage.cached * price.cached +
    usage.output * price.output) /
  PER_MILLION;

/** The share of input tokens that came from the prompt cache, from 0 to 1. */
export const cachedShare = (usage: Usage): number =>
  usage.input === 0 ? 0 : usage.cached / usage.input;

/**
 * A running total of what the run has spent, by our own sums. Every paid
 * call is checked against it first, so the run stops at the limit even if
 * the API's own spending limit is slow to notice.
 */
export interface Budget {
  readonly limit: number;
  spent: () => number;
  left: () => number;
  isSpent: () => boolean;
  spend: (dollars: number) => void;
  /** The most a new session may spend, in whole US cents, at least one. */
  sessionLimitCents: () => number;
}

const CENTS = 100;

export const createBudget = (limit: number): Budget => {
  let spent = 0;
  const left = (): number => Math.max(0, limit - spent);

  return {
    isSpent: () => spent >= limit,
    left,
    limit,
    sessionLimitCents: () => Math.max(1, Math.ceil(left() * CENTS)),
    spend: (dollars) => {
      spent += dollars;
    },
    spent: () => spent,
  };
};
