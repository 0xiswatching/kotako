import { afterEach, describe, expect, it } from "bun:test";

import { Menu } from "../../../src/client/hud/menu.tsx";
import { ACCOUNT } from "../../../src/client/routes.ts";
import type { PanelId } from "../../../src/client/routes.ts";
import { draw, withPage } from "../page.ts";
import { click, named, wordsOf } from "./on-the-page.ts";

withPage();

/** Each page the menu asked to have opened, or null to have one shut. */
const opened: (PanelId | null)[] = [];

const onOpen = (panel: PanelId | null): void => {
  opened.push(panel);
};

/** Where a button leads and what it is called, as a screen reader has it. */
const way = (link: Element): string =>
  `${link.getAttribute("aria-label")} at ${link.getAttribute("href")}`;

describe("the bar of slots along the foot, to the pages", () => {
  afterEach(() => {
    opened.length = 0;
  });

  it("has a way to each page, then to the docs and to its account on X", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open={null} waiting={0} />
    );

    const menu = named(within, "More about Kotako");

    expect([...menu.querySelectorAll("a")].map(way)).toStrictEqual([
      "Diary at /diary",
      "Memories at /memories",
      "Gallery at /gallery",
      "Gifts at /gifts",
      "Brain at /brain",
      "Docs, in a new tab at /docs",
      `Kotako on X, in a new tab at ${ACCOUNT.href}`,
    ]);
  });

  it("opens a page over the reef when its button is pressed, and goes nowhere", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open={null} waiting={0} />
    );

    const pressed = await click(named(within, "Diary"));

    expect(opened).toStrictEqual(["diary"]);
    expect(pressed.defaultPrevented).toBeTruthy();
  });

  it("opens another page in place of the one that is open", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open="diary" waiting={0} />
    );

    await click(named(within, "Gallery"));

    expect(opened).toStrictEqual(["gallery"]);
  });

  it("shuts the page that is open when its own button is pressed", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open="diary" waiting={0} />
    );

    await click(named(within, "Diary"));

    expect(opened).toStrictEqual([null]);
  });

  it("marks the button of the page that is open, and no other", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open="gallery" waiting={0} />
    );

    const current = [...within.querySelectorAll('[aria-current="page"]')];

    expect(current).toStrictEqual([named(within, "Gallery")]);
  });

  it("names each slot over it, for where its name is not written under it", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open="gallery" waiting={0} />
    );

    const sides = [...within.querySelectorAll<HTMLElement>("p")].map(
      (tip) => tip.dataset.side
    );

    expect(wordsOf(within, "p")).toStrictEqual([
      "Diary",
      "Memories",
      "Gallery",
      "Gifts",
      "Brain",
      "Docs",
      "Kotako on X",
    ]);
    expect(new Set(sides)).toStrictEqual(new Set(["above"]));
  });

  it("writes each slot's name under its picture, but for X, which its mark names", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open={null} waiting={0} />
    );

    const names = [...within.querySelectorAll("a")].map(
      (link) => link.textContent
    );

    expect(names).toStrictEqual([
      "Diary",
      "Memories",
      "Gallery",
      "Gifts",
      "Brain",
      "Docs",
      "",
    ]);
  });

  it("leaves a click that asks for a new tab or window to the browser", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open={null} waiting={0} />
    );

    const diary = named(within, "Diary");

    const clicks = [
      await click(diary, { metaKey: true }),
      await click(diary, { ctrlKey: true }),
      await click(diary, { shiftKey: true }),
      await click(diary, { button: 1 }),
    ];

    expect(clicks.filter((made) => made.defaultPrevented)).toStrictEqual([]);
    expect(opened).toStrictEqual([]);
  });

  it("prints how many gifts are on the doorstep on the way to the gifts", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open={null} waiting={3} />
    );

    expect(named(within, "Gifts, 3 on the doorstep").textContent).toBe(
      "Gifts3"
    );
    expect(wordsOf(within, "p")).toContain("Gifts: 3 on the doorstep");
  });

  it("prints no number on it while the doorstep is empty, or on any other way", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open={null} waiting={0} />
    );

    const waiting = await draw(
      <Menu coin={false} onOpen={onOpen} open={null} waiting={3} />
    );

    expect(named(within, "Gifts").textContent).toBe("Gifts");
    expect(named(waiting, "Diary").textContent).toBe("Diary");
  });

  it("has a way to the treasure as well, on a reef with a coin", async () => {
    const within = await draw(
      <Menu coin onOpen={onOpen} open={null} waiting={0} />
    );

    await click(named(within, "Treasure"));

    expect(named(within, "Treasure").getAttribute("href")).toBe("/treasure");
    expect(opened).toStrictEqual(["treasure"]);
  });

  it("opens the docs and its account on X in a tab of their own", async () => {
    const within = await draw(
      <Menu coin={false} onOpen={onOpen} open={null} waiting={0} />
    );

    const apart = [
      named(within, "Docs, in a new tab"),
      named(within, "Kotako on X, in a new tab"),
    ];

    expect(apart.map((link) => link.getAttribute("target"))).toStrictEqual([
      "_blank",
      "_blank",
    ]);
    expect(apart.map((link) => link.getAttribute("rel"))).toStrictEqual([
      "noopener noreferrer",
      "noopener noreferrer",
    ]);
  });
});
