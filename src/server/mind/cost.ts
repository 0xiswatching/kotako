/**
 * What a turn costs. Prices are in US dollars per million tokens and were
 * read from Anthropic's pricing page on 2026-12-08. Check them before
 * trusting a projection made long after that.
 */

export interface Price {
  input: number;
  /** Input read back from the prompt cache. */
  cached: number;
  /** Input written to the prompt cache, to be read back for five minutes. */
  written: number;
  output: number;
}

/**
 * The models there is a price for, by name. Any other has none.
 *
 * Claude Haiku 5.5 costs five times as much for a request whose prompt is
 * over 100,000 tokens. Nothing here comes near that: the mind begins a new
 * session long before, and every other job reads a page or two.
 */
export const PRICES: ReadonlyMap<string, Price> = new Map([
  ["claude-fable-5-2", { cached: 0.2, input: 8, output: 40, written: 10 }],
  [
    "claude-haiku-5-5",
    { cached: 0.01, input: 0.1, output: 0.5, written: 0.125 },
  ],
  ["claude-opus-5-5", { cached: 0.2, input: 4, output: 20, written: 5 }],
  ["claude-sonnet-5-5", { cached: 0.1, input: 2, output: 10, written: 2.5 }],
]);

/** What one web search costs on top of its tokens. */
export const WEB_SEARCH_DOLLARS = 0.01;

/**
 * What an hour of a session's running costs on top of its tokens. Only the
 * time it is at work is counted, to the millisecond: a session that is
 * waiting to be told something costs nothing.
 */
export const RUNNING_DOLLARS_AN_HOUR = 0.08;

const MS_AN_HOUR = 3_600_000;

/** What a session's time at work costs, from how long that was. */
export const runningCost = (ms: number): number =>
  (Math.max(0, ms) / MS_AN_HOUR) * RUNNING_DOLLARS_AN_HOUR;

/**
 * Tokens used by one turn. `input` is all of what was read, and so includes
 * the `cached` tokens and the `written` ones. `reasoning` is kept for the
 * record: Claude counts its thinking in with the `output` and does not say
 * how much of it there was, so it is nought.
 */
export interface Usage {
  input: number;
  cached: number;
  output: number;
  reasoning: number;
  /**
   * Input written to the prompt cache, which costs a quarter more than
   * input that is only read. Left out, none was.
   */
  written?: number;
}

export const NO_USAGE: Usage = { cached: 0, input: 0, output: 0, reasoning: 0 };

export const addUsage = (a: Usage, b: Usage): Usage => ({
  cached: a.cached + b.cached,
  input: a.input + b.input,
  output: a.output + b.output,
  reasoning: a.reasoning + b.reasoning,
  written: (a.written ?? 0) + (b.written ?? 0),
});

/** The counts Claude gives for one request, or for a session's requests. */
export interface Counted {
  input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  output_tokens?: number | null;
}

/**
 * Claude's counts as usage. Claude counts what was read from the cache and
 * what was written to it apart from the rest of the input, so the three are
 * added up to give all that was read.
 */
export const toUsage = (counted: Counted): Usage => {
  const cached = counted.cache_read_input_tokens ?? 0;
  const written = counted.cache_creation_input_tokens ?? 0;

  return {
    cached,
    input: (counted.input_tokens ?? 0) + cached + written,
    output: counted.output_tokens ?? 0,
    reasoning: 0,
    written,
  };
};

const PER_MILLION = 1_000_000;

export const costOf = (usage: Usage, price: Price): number => {
  const written = usage.written ?? 0;

  return (
    ((usage.input - usage.cached - written) * price.input +
      usage.cached * price.cached +
      written * price.written +
      usage.output * price.output) /
    PER_MILLION
  );
};

/** The share of input tokens that came from the prompt cache, from 0 to 1. */
export const cachedShare = (usage: Usage): number =>
  usage.input === 0 ? 0 : usage.cached / usage.input;
