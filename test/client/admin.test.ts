import { describe, expect, it } from "bun:test";

import {
  ago,
  dayLabel,
  describeBusy,
  describeSpent,
  describeState,
  describeTick,
  describeTurn,
  dollars,
  share,
  span,
  until,
} from "../../src/client/admin/words.ts";
import type { AdminPage } from "../../src/world/admin.ts";

const NOW = 1_800_000_000_000;

/** A page with only the parts these tests look at. */
const pageWith = (part: {
  paused?: AdminPage["paused"];
  spent?: boolean;
  standIn?: boolean;
  tickedAt?: number;
}): AdminPage =>
  // SAFETY: the words under test read these parts of a page and no others.
  ({
    loop: { standIn: part.standIn ?? false, tickedAt: part.tickedAt ?? null },
    money: { spent: part.spent ?? false },
    now: NOW,
    paused: part.paused ?? null,
  }) as AdminPage;

describe("money on the admin page", () => {
  it("is given more closely when it is small", () => {
    expect(dollars(0)).toBe("$0");
    expect(dollars(0.0284)).toBe("$0.028");
    expect(dollars(1.836)).toBe("$1.84");
    expect(dollars(10)).toBe("$10.00");
  });

  it("is set against the day's limit, if there is one", () => {
    // SAFETY: `describeSpent` reads the limit and what is spent, and no more.
    const money = { budget: 10, spentToday: 0.12 } as AdminPage["money"];

    expect(describeSpent(money)).toBe("$0.12 of $10.00");
    expect(describeSpent({ ...money, budget: null })).toBe(
      "$0.12, with no limit"
    );
  });

  it("is counted by the day in UTC", () => {
    expect(dayLabel(Date.UTC(2026, 11, 3))).toBe("3 Dec");
  });
});

describe("lengths of time on the admin page", () => {
  it("are given in the largest unit that fits", () => {
    expect(span(400)).toBe("0 s");
    expect(span(12_000)).toBe("12 s");
    expect(span(5 * 60_000 + 59_000)).toBe("5 min");
    expect(span(3 * 3_600_000)).toBe("3 h");
    expect(span(2 * 86_400_000 + 5)).toBe("2 d");
  });

  it("count back from when the page was read", () => {
    expect(ago(NOW, NOW - 90_000)).toBe("1 min ago");
    expect(ago(NOW, NOW - 1500)).toBe("just now");
    expect(ago(NOW, NOW + 500)).toBe("just now");
    expect(until(NOW, NOW + 15 * 3_600_000 + 5)).toBe("in 15 h");
  });
});

describe("the loop on the admin page", () => {
  it("says how the last turn went", () => {
    const turn = {
      action: "go_to cove",
      error: null,
      ms: 5200,
      ok: true,
      realAt: NOW - 12_000,
    };

    expect(describeTurn(turn, NOW)).toBe("12 s ago, took 5 s: go_to cove");
    expect(
      describeTurn({ ...turn, error: "It timed out.", ok: false }, NOW)
    ).toBe("12 s ago, took 5 s, failed: It timed out.");
    expect(describeTurn(null, NOW)).toBe("None yet");
  });

  it("says what is under way, and how much came from the cache", () => {
    expect(describeBusy([])).toBe("Nothing");
    expect(describeBusy(["heartbeat", "make"])).toBe(
      "a turn, making something"
    );
    expect(share(0.968)).toBe("97%");
    expect(share(null)).toBe("Not known yet");
  });

  it("says when it last ticked, if it has since the restart", () => {
    expect(describeTick(pageWith({ tickedAt: NOW - 3000 }))).toBe("3 s ago");
    expect(describeTick(pageWith({}))).toBe("Not since the last restart");
  });

  it("says whether Pikku is running, and why not if not", () => {
    const paused = pageWith({ paused: { since: NOW - 120_000 }, spent: true });

    expect(describeState(pageWith({}))).toBe("Running.");
    expect(describeState(pageWith({ standIn: true }))).toContain("stand-in");
    expect(describeState(pageWith({ spent: true }))).toContain(
      "money is spent"
    );
    expect(describeState(paused)).toContain("Paused 2 min ago.");
  });
});
