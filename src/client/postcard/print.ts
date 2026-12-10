import { CARD, FONTS, drawCard } from "./draw.ts";
import type { CardLine } from "./line.ts";
import reef from "./reef.webp?url";

/** What kind of picture a card is. */
export const CARD_TYPE = "image/png";

/**
 * Prints a card of a line of Kotako's, in the browser, as a picture. The
 * letters it is set in and the print across its foot are fetched first, as
 * a card drawn before they are there would be set in whatever was to hand.
 * Null if the browser cannot do it.
 */
export const printCard = async (line: CardLine): Promise<Blob | null> => {
  try {
    const [answer] = await Promise.all([
      fetch(reef),
      ...FONTS.map(async (font) => await document.fonts.load(font)),
    ]);

    if (!answer.ok) {
      return null;
    }

    const print = await createImageBitmap(await answer.blob());
    const canvas = new OffscreenCanvas(CARD.width, CARD.height);
    const pen = canvas.getContext("2d");

    if (pen === null) {
      return null;
    }

    drawCard(pen, line, print);
    print.close();

    return await canvas.convertToBlob({ type: CARD_TYPE });
  } catch {
    return null;
  }
};
