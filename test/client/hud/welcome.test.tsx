import { afterEach, describe, expect, it } from "bun:test";

import { useWelcome, Welcome } from "../../../src/client/hud/welcome.tsx";
import { draw, press, withPage } from "../page.ts";
import { found, worded } from "./on-the-page.ts";

withPage();

/** The name the browser keeps under whether the note has been read. */
const KEPT = "kotako-met";

/** The reef's page: the note while it is still to be read. */
const Reef = () => {
  const [unread, read] = useWelcome();

  return unread ? <Welcome onClose={read} /> : <p>Only the reef.</p>;
};

/** How many times the note has asked to be put away. */
const put = { away: 0 };

const onClose = (): void => {
  put.away += 1;
};

const refuse = (): never => {
  throw new Error("Nothing may be kept here.");
};

/** What the browser has to keep things in, before a test puts its own there. */
let own: PropertyDescriptor | undefined;

/** Gives the page a browser that will keep nothing, and says so loudly. */
const keepNothing = (): void => {
  own = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: refuse, removeItem: refuse, setItem: refuse },
  });
};

describe("the note for a first visit", () => {
  afterEach(() => {
    if (own) {
      Object.defineProperty(globalThis, "localStorage", own);
      own = undefined;
    }

    localStorage.removeItem(KEPT);
    put.away = 0;
  });

  it("says what the visitor is looking at, under its own heading", async () => {
    const within = await draw(<Welcome onClose={onClose} />);
    const note = found(within.querySelector("section"));

    const heading = document.querySelector(
      `#${note.getAttribute("aria-labelledby")}`
    );

    expect(heading?.textContent).toBe("Meet Kotako");
    expect(note.textContent).toContain(
      "An AI is its mind and nobody steers it"
    );
    expect(note.textContent).toContain("The bar along the bottom opens");
    expect(note.textContent).toContain("The card in the corner says how it is");
  });

  it("links to the docs, in a tab of their own", async () => {
    const within = await draw(<Welcome onClose={onClose} />);
    const link = worded(within, "a", "How Kotako works, in a new tab");

    expect(link.getAttribute("href")).toBe("/docs");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("asks to be put away when Start watching is pressed", async () => {
    const within = await draw(<Welcome onClose={onClose} />);
    await press(worded(within, "button", "Start watching"));

    expect(put.away).toBe(1);
  });

  it("is shown to someone who has not been before", async () => {
    const within = await draw(<Reef />);

    expect(within.querySelector("h2")?.textContent).toBe("Meet Kotako");
  });

  it("is put away once read, and the browser remembers that it was", async () => {
    const within = await draw(<Reef />);
    await press(worded(within, "button", "Start watching"));

    expect(within.textContent).toBe("Only the reef.");
    expect(localStorage.getItem(KEPT)).toBe("yes");
  });

  it("is not shown again to someone who has read it", async () => {
    const first = await draw(<Reef />);
    await press(worded(first, "button", "Start watching"));
    const next = await draw(<Reef />);

    expect(next.textContent).toBe("Only the reef.");
  });

  it("is put away for now, and there again next time, where the browser keeps nothing", async () => {
    keepNothing();
    const first = await draw(<Reef />);
    await press(worded(first, "button", "Start watching"));
    const next = await draw(<Reef />);

    expect(first.textContent).toBe("Only the reef.");
    expect(next.querySelector("h2")?.textContent).toBe("Meet Kotako");
  });
});
