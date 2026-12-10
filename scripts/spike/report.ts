import type { Usage } from "../../src/server/mind/cost.ts";
import { NO_USAGE, addUsage, cachedShare } from "../../src/server/mind/cost.ts";
import type { Rehearsal } from "./rehearsal.ts";
import { median, percentile, sum } from "./stats.ts";

/**
 * What a rehearsal came to, in a few lines for a terminal: how many turns
 * worked, how long they took, what they cost, and what a day of them would.
 */

export interface ReportOptions {
  /** How many turns a day to work the day's cost out for. */
  turnsPerDay: number;
}

const PERCENT = 100;
const SLOW = 95;

const dollars = (amount: number): string => `$${amount.toFixed(4)}`;

const ms = (amount: number): string =>
  Number.isNaN(amount) ? "n/a" : `${Math.round(amount)} ms`;

/** Each different reason a turn failed for, with how many failed for it. */
const reasons = (errors: readonly string[]): string[] => {
  const counted = new Map<string, number>();

  for (const error of errors) {
    counted.set(error, (counted.get(error) ?? 0) + 1);
  }

  return [...counted].map(([error, count]) => `  ${count} × ${error}`);
};

export const renderReport = (
  rehearsal: Rehearsal,
  { turnsPerDay }: ReportOptions
): string => {
  const { checks, turns } = rehearsal;
  const worked = turns.filter((turn) => turn.ok);
  const failed = turns.flatMap((turn) => (turn.ok ? [] : [turn.error ?? ""]));
  const unfit = turns.filter((turn) => turn.fit === false).length;
  const took = worked.map((turn) => turn.ms);
  const spent = sum(turns.map((turn) => turn.dollars));

  let usage: Usage = NO_USAGE;

  for (const turn of turns) {
    usage = addUsage(usage, turn.usage);
  }

  const each = turns.length === 0 ? 0 : (spent + checks.dollars) / turns.length;

  return [
    `Model: ${rehearsal.model}`,
    `Turns: ${worked.length} of ${turns.length} worked.`,
    ...reasons(failed),
    `Time a turn: ${ms(median(took))} in the middle, ${ms(percentile(took, SLOW))} for the slowest in twenty.`,
    `Read from the cache: ${Math.round(cachedShare(usage) * PERCENT)}% of ${usage.input} tokens in. ${usage.output} tokens out.`,
    `Checks: ${checks.count}, of which ${unfit} said a thought was not fit to show. ${dollars(checks.dollars)}.`,
    `Spent: ${dollars(spent + checks.dollars)} in all, ${dollars(each)} a turn.`,
    `A day of ${turnsPerDay} turns at that rate: $${(each * turnsPerDay).toFixed(2)}.`,
    ...(rehearsal.kept === null
      ? []
      : [`The session was left in place: ${rehearsal.kept}`]),
  ].join("\n");
};
