import { describe, expect, it } from "bun:test";

import { CARD, FONTS } from "../../../src/client/postcard/draw.ts";
import type { CardLine } from "../../../src/client/postcard/line.ts";
import { CARD_TYPE, printCard } from "../../../src/client/postcard/print.ts";
import reef from "../../../src/client/postcard/reef.webp?url";
import { asked, withPage } from "../page.ts";
import { addressOf } from "../panels/almanac.ts";
import { PRINTED, pressWith, withPress } from "./press.ts";

withPage();

withPress();

const LINE: CardLine = { day: 12, text: "who moved my shell", written: true };

describe("printing a card", () => {
  it("has the letters ready and the print fetched, then draws and saves a picture", async () => {
    const press = pressWith();
    const card = await printCard(LINE);

    expect(press.fonts).toStrictEqual([...FONTS]);
    expect(asked.map(addressOf)).toStrictEqual([
      new URL(reef, location.href).pathname,
    ]);
    expect(press.sheets).toStrictEqual([[CARD.width, CARD.height]]);
    expect(press.words).toContain("“who moved my shell”");
    expect(press.saved).toStrictEqual([CARD_TYPE]);
    expect(card?.type).toBe(CARD_TYPE);
    await expect(card?.text()).resolves.toBe(PRINTED);
  });

  it("lets go of the print once it is on the card", async () => {
    const press = pressWith();
    await printCard(LINE);

    expect([press.read, press.closed]).toStrictEqual([1, 1]);
  });

  it("prints nothing if the print cannot be had", async () => {
    const press = pressWith({
      print: () => new Response(null, { status: 404 }),
    });

    await expect(printCard(LINE)).resolves.toBeNull();
    expect(press.sheets).toStrictEqual([]);
  });

  it("prints nothing in a browser with nothing to draw with", async () => {
    const press = pressWith({ draws: false });

    await expect(printCard(LINE)).resolves.toBeNull();
    expect(press.saved).toStrictEqual([]);
  });

  it("prints nothing, and says nothing of it, if the browser fails at any of it", async () => {
    pressWith({ letters: false });

    await expect(printCard(LINE)).resolves.toBeNull();
  });
});
