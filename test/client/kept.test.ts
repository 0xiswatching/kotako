import { afterEach, describe, expect, it, vi } from "vitest";

import { keep, kept } from "../../src/client/kept.ts";

/** Somewhere to keep things that behaves as a browser's does. */
const shelf = (): Storage => {
  const words = new Map<string, string>();

  return {
    clear: () => {
      words.clear();
    },
    getItem: (name) => words.get(name) ?? null,
    key: (index) => [...words.keys()][index] ?? null,
    get length() {
      return words.size;
    },
    removeItem: (name) => {
      words.delete(name);
    },
    setItem: (name, word) => {
      words.set(name, word);
    },
  };
};

const refuse = (): never => {
  throw new Error("Nothing may be kept here.");
};

/** A browser that will keep nothing, and says so loudly. */
const refusing = (): Storage => ({
  ...shelf(),
  getItem: refuse,
  removeItem: refuse,
  setItem: refuse,
});

describe("what the browser keeps for the island", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is given back under the name it was kept under", () => {
    vi.stubGlobal("localStorage", shelf());
    keep("pikku-sound", "on");

    expect(kept("pikku-sound")).toBe("on");
    expect(kept("pikku-met")).toBeNull();
  });

  it("is let go of when nothing is kept in its place", () => {
    vi.stubGlobal("localStorage", shelf());
    keep("pikku-sound", "on");
    keep("pikku-sound", null);

    expect(kept("pikku-sound")).toBeNull();
  });

  it("is nothing, and no trouble, where the browser will keep nothing", () => {
    vi.stubGlobal("localStorage", refusing());

    expect(() => {
      keep("pikku-met", "yes");
      keep("pikku-met", null);
    }).not.toThrow();
    expect(kept("pikku-met")).toBeNull();
  });
});
