import { afterEach } from "bun:test";

import type { Pen } from "../../../src/client/postcard/draw.ts";
import { serve } from "../page.ts";

/**
 * A stand-in for the parts of a browser a postcard is printed with: the
 * letters it has ready, the print it fetches, and what it draws on and
 * saves as a picture. Nothing is drawn. What was asked for is written down.
 */

/** The print across a card's foot, as the browser reads it out of a file. */
interface Print {
  close: () => void;
}

export interface Press {
  /** The letters the browser was asked to have ready. */
  fonts: string[];
  /** The words set on the card, in the order they were set. */
  words: string[];
  /** How big each sheet drawn on was. */
  sheets: [width: number, height: number][];
  /** How many prints were read, and how many let go again. */
  read: number;
  closed: number;
  /** The kind of picture each card was saved as. */
  saved: string[];
}

export interface PressOptions {
  /** What the server answers a request for the print with. */
  print?: () => Response | Promise<Response>;
  /** Whether the browser has anything to draw with. */
  draws?: boolean;
  /** Whether the browser has the letters to load. */
  letters?: boolean;
}

const GLOBALS = ["createImageBitmap", "OffscreenCanvas"] as const;

/** What the runtime has under those names, to put back after each test. */
const OWN = GLOBALS.map((name) => ({
  name,
  own: Object.getOwnPropertyDescriptor(globalThis, name),
}));

/** The picture a stand-in press saves a card as. */
export const PRINTED = "a card, printed";

/**
 * Gives the page a browser that can print a card until the test ends, and
 * returns what it was asked to do. Call it after the page is in place.
 */
export const pressWith = ({
  print = () => new Response("the print"),
  draws = true,
  letters = true,
}: PressOptions = {}): Press => {
  const press: Press = {
    closed: 0,
    fonts: [],
    read: 0,
    saved: [],
    sheets: [],
    words: [],
  };

  serve(print);

  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: {
      load: (font: string): Promise<void> => {
        press.fonts.push(font);

        return letters
          ? Promise.resolve()
          : Promise.reject(new Error("No letters."));
      },
    },
  });

  const pen: Pen<Print> = {
    beginPath: () => {
      // Nothing is drawn.
    },
    drawImage: () => {
      // Nothing is drawn.
    },
    fill: () => {
      // Nothing is drawn.
    },
    fillRect: () => {
      // Nothing is drawn.
    },
    fillStyle: "",
    fillText: (text) => {
      press.words.push(text);
    },
    font: "",
    measureText: (text) => ({ width: text.length * 10 }),
    roundRect: () => {
      // Nothing is drawn.
    },
    textAlign: "left",
    textBaseline: "alphabetic",
  };

  Object.defineProperty(globalThis, "createImageBitmap", {
    configurable: true,
    value: (): Promise<Print> => {
      press.read += 1;

      return Promise.resolve({
        close: () => {
          press.closed += 1;
        },
      });
    },
  });

  // A sheet is made with `new`, as a browser's is, and is this object.
  const sheetOf = function sheetOf(width: number, height: number) {
    press.sheets.push([width, height]);

    return {
      convertToBlob: ({ type }: { type: string }): Promise<Blob> => {
        press.saved.push(type);

        return Promise.resolve(new Blob([PRINTED], { type }));
      },
      getContext: (): Pen<Print> | null => (draws ? pen : null),
    };
  };

  Object.defineProperty(globalThis, "OffscreenCanvas", {
    configurable: true,
    value: sheetOf,
  });

  return press;
};

/**
 * Takes the stand-in press away after each test of a file. Call it once, at
 * the top of the file, after `withPage`.
 */
export const withPress = (): void => {
  afterEach(() => {
    Reflect.deleteProperty(document, "fonts");

    for (const { name, own } of OWN) {
      if (own === undefined) {
        Reflect.deleteProperty(globalThis, name);
      } else {
        Object.defineProperty(globalThis, name, own);
      }
    }
  });
};
