import { describe, expect, it } from "bun:test";

import type { Rehearsal, Rehearsed } from "../../scripts/spike/rehearsal.ts";
import { renderReport } from "../../scripts/spike/report.ts";

const turn = (over: Partial<Rehearsed> = {}): Rehearsed => ({
  action: "watch",
  dollars: 0.001,
  error: null,
  fit: true,
  heartbeat: 1,
  ms: 1200,
  ok: true,
  thought: "The water is clear.",
  usage: { cached: 900, input: 1000, output: 40, reasoning: 0 },
  ...over,
});

const failed = (error: string): Rehearsed =>
  turn({
    action: null,
    dollars: 0,
    error,
    fit: null,
    ok: false,
    thought: null,
  });

const REHEARSAL: Rehearsal = {
  checks: { count: 3, dollars: 0.0012 },
  kept: null,
  model: "claude-haiku-5-5",
  turns: [
    turn(),
    turn({ ms: 1800 }),
    turn({ fit: false, ms: 3000 }),
    failed("Timed out."),
    failed("Timed out."),
    failed("The model would not answer."),
  ],
};

describe("the report of a rehearsal", () => {
  it("says how many turns worked, how long they took and what they cost", () => {
    expect(renderReport(REHEARSAL, { turnsPerDay: 270 })).toBe(
      [
        "Model: claude-haiku-5-5",
        "Turns: 3 of 6 worked.",
        "  2 × Timed out.",
        "  1 × The model would not answer.",
        "Time a turn: 1800 ms in the middle, 3000 ms for the slowest in twenty.",
        "Read from the cache: 90% of 6000 tokens in. 240 tokens out.",
        "Checks: 3, of which 1 said a thought was not fit to show. $0.0012.",
        "Spent: $0.0042 in all, $0.0007 a turn.",
        "A day of 270 turns at that rate: $0.19.",
      ].join("\n")
    );
  });

  it("says where the session is, if it was left in place", () => {
    const report = renderReport(
      { ...REHEARSAL, kept: "session_1" },
      { turnsPerDay: 270 }
    );

    expect(report.split("\n").at(-1)).toBe(
      "The session was left in place: session_1"
    );
  });

  it("has nothing to add up for a rehearsal that took no turns", () => {
    const report = renderReport(
      { ...REHEARSAL, checks: { count: 0, dollars: 0 }, turns: [] },
      { turnsPerDay: 270 }
    );

    expect(report).toContain("Turns: 0 of 0 worked.");
    expect(report).toContain("Time a turn: n/a in the middle");
    expect(report).toContain("Spent: $0.0000 in all, $0.0000 a turn.");
  });

  it("gives no reason for a failure that had none", () => {
    const report = renderReport(
      { ...REHEARSAL, turns: [turn({ error: null, ok: false })] },
      { turnsPerDay: 1 }
    );

    expect(report).toContain("  1 × \n");
  });
});
