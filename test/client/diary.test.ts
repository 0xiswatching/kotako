import { describe, expect, it } from "vitest";

import { describeDay } from "../../src/client/diary/words.ts";

describe("which day a page of the diary is", () => {
  it("is said from today backwards, and never as a number of Pikku's days", () => {
    expect(describeDay(0)).toBe("Today");
    expect(describeDay(1)).toBe("Yesterday");
    expect(describeDay(2)).toBe("2 days ago");
    expect(describeDay(40)).toBe("40 days ago");
  });
});
