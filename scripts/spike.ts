import process from "node:process";
import { parseArgs } from "node:util";

import Anthropic from "@anthropic-ai/sdk";

import type { Effort } from "../src/server/mind/ask-once.ts";
import { EFFORTS } from "../src/server/mind/ask-once.ts";
import { PRICES } from "../src/server/mind/cost.ts";
import { createBudget } from "./spike/budget.ts";
import { REHEARSAL_WORLD, rehearse } from "./spike/rehearsal.ts";
import { renderReport } from "./spike/report.ts";

/**
 * The paid test: a few turns of Kotako's real mind against the real Claude
 * API, to see that it works there, how long a turn takes and what one costs.
 * Everything else in the project is tested against a pretend API, which
 * proves our own logic and nothing about Anthropic's.
 *
 *   bun run spike                   says what would be run, and sends nothing
 *   bun run spike --budget 1        runs it, spending no more than a dollar
 *
 * The key is read from ANTHROPIC_API_KEY, which `bun run spike` takes from
 * `.dev.vars` if it is there. See docs/reference/agents-api.mdx for the rest.
 */

const HELP = `Usage: bun run spike [options]

  --budget <dollars>     The most this run may spend. Without it nothing is sent.
  --model <name>         The model to rehearse on. Default: claude-haiku-5-5
  --turns <n>            How many turns to take. Default: 20
  --effort <level>       How hard it thinks: ${EFFORTS.join(", ")}. Default: low
  --timeout <seconds>    Give up on a turn after this long. Default: 60
  --turns-per-day <n>    Turns in a day, for the day's cost. Default: 270
  --keep                 Leave the session in place afterwards
  --help                 Show this`;

const { values: flags } = parseArgs({
  options: {
    budget: { type: "string" },
    effort: { default: "low", type: "string" },
    help: { default: false, type: "boolean" },
    keep: { default: false, type: "boolean" },
    model: { default: "claude-haiku-5-5", type: "string" },
    timeout: { default: "60", type: "string" },
    turns: { default: "20", type: "string" },
    "turns-per-day": { default: "270", type: "string" },
  },
});

const say = (line: string): void => {
  process.stdout.write(`${line}\n`);
};

/** Stops with a reason. Nothing has been sent by the time this is called. */
const refuse = (why: string): never => {
  process.stderr.write(`${why}\n`);
  process.exit(1);
};

const isEffort = (value: string): value is Effort =>
  EFFORTS.some((effort) => effort === value);

const MS_PER_SECOND = 1000;

const main = async (): Promise<void> => {
  if (flags.help) {
    say(HELP);

    return;
  }

  const price = PRICES.get(flags.model);
  const turns = Number(flags.turns);
  const timeout = Number(flags.timeout);
  const turnsPerDay = Number(flags["turns-per-day"]);
  const { effort } = flags;

  if (!price) {
    return refuse(`No price is known for the model "${flags.model}".`);
  }

  if (!isEffort(effort)) {
    return refuse(`--effort must be one of: ${EFFORTS.join(", ")}.`);
  }

  if (![turns, timeout, turnsPerDay].every((value) => value > 0)) {
    return refuse("--turns, --timeout and --turns-per-day must be numbers.");
  }

  say(
    `${turns} turns of the mind on ${flags.model}, each thought checked, in a session of the agent and environment named kotako-${REHEARSAL_WORLD}.`
  );

  if (flags.budget === undefined) {
    say("Nothing was sent. Give --budget <dollars> to run it.");

    return;
  }

  const limit = Number(flags.budget);
  const key = process.env.ANTHROPIC_API_KEY;

  if (!(limit > 0)) {
    return refuse("--budget must be a number of dollars.");
  }

  if (!key) {
    return refuse("ANTHROPIC_API_KEY is not set. Put it in .dev.vars.");
  }

  const rehearsal = await rehearse({
    budget: createBudget(limit),
    client: new Anthropic({ apiKey: key, maxRetries: 0 }),
    effort,
    keep: flags.keep,
    log: say,
    model: flags.model,
    price,
    timeoutMs: timeout * MS_PER_SECOND,
    turns,
  });

  say("");
  say(renderReport(rehearsal, { turnsPerDay }));
};

await main();
