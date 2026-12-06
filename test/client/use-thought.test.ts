import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";
import { setTimeout as wait } from "node:timers/promises";

import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";

import type { Thinking } from "../../src/client/hud/use-thought.ts";
import { useThought } from "../../src/client/hud/use-thought.ts";

/** A little longer than a thought takes to fade once it is no longer up. */
const FADED = 340;

interface Had {
  thought: string | null;
  since: number;
  doing: boolean;
}

/** What the hook gave each time the page was drawn, latest last. */
const seen: Thinking[] = [];

/** A page with nothing on it but the thought it is given. */
const Watcher = ({ thought, since, doing }: Had): null => {
  seen.push(useThought(thought, since, doing));

  return null;
};

let root: Root | null = null;

/** Draws the page again with what Pikku is thinking now. */
const show = async (had: Had): Promise<void> => {
  await act(() => {
    root?.render(createElement(Watcher, had));
  });
};

/** Lets real time go by, with the page keeping up. */
const pass = async (ms: number): Promise<void> => {
  await act(async () => {
    await wait(ms);
  });
};

describe("a thought on the page", () => {
  beforeAll(() => {
    GlobalRegistrator.register();
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  });

  afterEach(async () => {
    await act(() => {
      root?.unmount();
    });

    root = null;
    seen.length = 0;
  });

  afterAll(async () => {
    Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
    await GlobalRegistrator.unregister();
  });

  it("is up for as long as Pikku goes on doing what it came with", async () => {
    root = createRoot(document.createElement("div"));
    await show({ doing: true, since: 10, thought: "Off for a snack." });
    await pass(FADED);

    expect(seen.at(-1)).toStrictEqual({
      key: "10:Off for a snack.",
      open: true,
      text: "Off for a snack.",
    });
  });

  it("stays a moment to fade once Pikku is doing something else, then goes", async () => {
    root = createRoot(document.createElement("div"));
    await show({ doing: true, since: 10, thought: "Off for a snack." });
    await show({ doing: false, since: 10, thought: "Off for a snack." });
    const fading = seen.at(-1);
    await pass(FADED);

    expect(fading).toMatchObject({ open: false, text: "Off for a snack." });
    expect(seen.at(-1)).toMatchObject({ open: false, text: null });
  });

  it("does not take the next thought down when the one before finishes fading", async () => {
    root = createRoot(document.createElement("div"));
    await show({ doing: false, since: 10, thought: "Off for a snack." });
    // A new thought comes before the old one has gone.
    await show({ doing: true, since: 20, thought: "Lovely leaves." });
    await pass(FADED);

    expect(seen.at(-1)).toStrictEqual({
      key: "20:Lovely leaves.",
      open: true,
      text: "Lovely leaves.",
    });
  });

  it("is nothing when Pikku has nothing in mind", async () => {
    root = createRoot(document.createElement("div"));
    await show({ doing: false, since: 10, thought: null });
    await pass(FADED);

    expect(seen.at(-1)).toStrictEqual({ key: null, open: false, text: null });
  });
});
