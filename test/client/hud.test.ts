import { describe, expect, it } from "vitest";

import { levelOf, percentOf, toneOf } from "../../src/client/hud/levels.ts";
import { SHOWN_FOR_MS, keyOf } from "../../src/client/hud/use-thought.ts";

describe("how a ring is drawn", () => {
  it("is green while all is well", () => {
    expect(toneOf(1)).toBe("good");
    expect(toneOf(0.5)).toBe("good");
  });

  it("turns amber once a need starts to weigh, and red when it presses", () => {
    expect(toneOf(0.49)).toBe("middling");
    expect(toneOf(0.3)).toBe("middling");
    expect(toneOf(0.29)).toBe("low");
    expect(toneOf(0)).toBe("low");
  });

  it("fills half way for a feeling that is neither good nor bad", () => {
    expect(levelOf(0)).toBe(0.5);
    expect(levelOf(1)).toBe(1);
    expect(levelOf(-1)).toBe(0);
  });

  it("never fills past full or empties past empty", () => {
    expect(levelOf(3)).toBe(1);
    expect(levelOf(-3)).toBe(0);
    expect(percentOf(1.4)).toBe(100);
    expect(percentOf(-0.2)).toBe(0);
    expect(percentOf(0.724)).toBe(72);
  });
});

describe("telling one thought from the next", () => {
  it("has nothing to tell when there is no thought", () => {
    expect(keyOf(null, 1000)).toBeNull();
  });

  it("takes the same words about a later activity to be a new thought", () => {
    expect(keyOf("No rush.", 1000)).toBe(keyOf("No rush.", 1000));
    expect(keyOf("No rush.", 1000)).not.toBe(keyOf("No rush.", 2000));
    expect(keyOf("No rush.", 1000)).not.toBe(keyOf("Home time.", 1000));
  });

  it("keeps a thought up for ten seconds", () => {
    expect(SHOWN_FOR_MS).toBe(10_000);
  });
});
