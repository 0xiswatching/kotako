import type { CardLine } from "./line.ts";
import { creditOf } from "./line.ts";

/**
 * A postcard of one line of Kotako's, as a picture: the line set large on
 * the paper of Kotako's prints, whose it is under it, and the reef as the
 * banner prints it along the foot. It is laid out and drawn here, on
 * whatever is handed in to draw with, so that none of it needs a browser.
 */

/** How big a card is, in pixels: sixteen by nine, as a post shows one whole. */
export const CARD = { height: 900, width: 1600 } as const;

/** The paper, and the three inks. */
export const PAPER = "#feefd5";
export const INK = "#1f3f28";
export const PLUM = "#71384b";
export const TERRACOTTA = "#cc5a28";

/** How tall the print of the reef is, across the foot of the card. */
export const REEF_HEIGHT = 416;

/** How far in from each side the words keep. */
const MARGIN = 110;
const ACROSS = CARD.width - MARGIN * 2;

/** The part of the card the words are set in the middle of, top to bottom. */
const ROOM_TOP = 64;
const ROOM_BOTTOM = 520;

/** The sizes a line is tried at, biggest first, and how its lines are spaced. */
export const SIZES = [84, 76, 68, 60, 54, 48, 44, 40] as const;
const LEADING = 1.3;

/** How tall the line may be in all, whatever size it is set at. */
const LINE_ROOM = 292;

/** What is under the line: Kotako's name, and beside it when it was. */
const NAME = "Kotako";
const NAME_SIZE = 50;
const CREDIT_SIZE = 30;
const NAME_GAP = 18;

/** How far under the last of the line the name's own line is. */
const NAME_UNDER = 84;

/** The site's name, on a pill of terracotta at the other end of that line. */
export const SITE_NAME = "kotako.world";
const PILL = { height: 58, pad: 28, round: 29, size: 28 } as const;

/**
 * The letters. What Kotako wrote is in the hand its ink is shown in over
 * its head, and what it thought is in the letters of its name.
 */
const HAND = '"Yusei Magic", "Chalkboard SE", sans-serif';
const DISPLAY = '"Kaisei Decol", Georgia, serif';
const PLAIN = '"Zen Maru Gothic", ui-rounded, sans-serif';

/** The letters a card is printed in, for a browser to have ready first. */
export const FONTS = [
  `400 ${SIZES[0]}px ${HAND}`,
  `700 ${SIZES[0]}px ${DISPLAY}`,
  `500 ${CREDIT_SIZE}px ${PLAIN}`,
  `700 ${PILL.size}px ${PLAIN}`,
] as const;

/** What a card is drawn with: as much of a canvas's pen as it uses. */
export interface Pen<Picture> {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  fillRect: (x: number, y: number, width: number, height: number) => void;
  fillText: (text: string, x: number, y: number) => void;
  measureText: (text: string) => { width: number };
  drawImage: (
    picture: Picture,
    x: number,
    y: number,
    width: number,
    height: number
  ) => void;
  beginPath: () => void;
  roundRect: (
    x: number,
    y: number,
    width: number,
    height: number,
    round: number
  ) => void;
  fill: () => void;
}

/** How wide some words come out, in the letters they are to be set in. */
export type Measure = (words: string) => number;

/** A word too long for a line, cut into as many pieces as fit one each. */
const pieces = (word: string, across: number, measure: Measure): string[] => {
  const cut: string[] = [];
  let piece = "";

  for (const letter of word) {
    if (piece !== "" && measure(piece + letter) > across) {
      cut.push(piece);
      piece = letter;
    } else {
      piece += letter;
    }
  }

  cut.push(piece);

  return cut;
};

/**
 * Some words as lines no wider than a width, broken between words. A word
 * that is wider than a line by itself is broken wherever it has to be.
 */
export const wrap = (
  text: string,
  across: number,
  measure: Measure
): string[] => {
  const words = text
    .split(/\s+/u)
    .filter((word) => word !== "")
    .flatMap((word) =>
      measure(word) > across ? pieces(word, across, measure) : [word]
    );

  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const longer = line === "" ? word : `${line} ${word}`;

    if (line !== "" && measure(longer) > across) {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }

  if (line !== "") {
    lines.push(line);
  }

  return lines;
};

/**
 * So many lines and no more. What is left out is marked at the end of the
 * last line kept, which gives up as many letters as the mark needs.
 */
export const cutTo = (
  lines: readonly string[],
  most: number,
  across: number,
  measure: Measure
): string[] => {
  if (lines.length <= most) {
    return [...lines];
  }

  const kept = lines.slice(0, most);
  let last = kept.at(-1) ?? "";

  while (last !== "" && measure(`${last}…`) > across) {
    last = last.slice(0, -1).trimEnd();
  }

  kept[kept.length - 1] = `${last}…`;

  return kept;
};

/** How much narrower lines are tried to even them out, a step at a time. */
const EVEN_STEP = 0.04;
const EVEN_LEAST = 0.5;

/**
 * The same lines evened out: set as narrow as they go without running to
 * one more line, so that the last is not a word left over by itself.
 */
export const evenOut = (
  text: string,
  across: number,
  measure: Measure
): string[] => {
  let lines = wrap(text, across, measure);

  for (let share = 1 - EVEN_STEP; share >= EVEN_LEAST; share -= EVEN_STEP) {
    const narrower = wrap(text, across * share, measure);

    if (narrower.length > lines.length) {
      break;
    }

    lines = narrower;
  }

  return lines;
};

/** A line of Kotako's as it is set on a card: its size, and its lines. */
export interface Setting {
  size: number;
  lines: string[];
}

/**
 * Sets a line as large as it will go in the room it has. One too long for
 * the smallest size is set at that size and cut short.
 */
export const setLine = (
  text: string,
  measureAt: (size: number) => Measure
): Setting => {
  for (const size of SIZES) {
    const measure = measureAt(size);
    const lines = wrap(text, ACROSS, measure);

    if (lines.length * size * LEADING <= LINE_ROOM) {
      return { lines: evenOut(text, ACROSS, measure), size };
    }
  }

  const size = SIZES.at(-1) ?? SIZES[0];
  const measure = measureAt(size);
  const most = Math.floor(LINE_ROOM / (size * LEADING));

  return {
    lines: cutTo(wrap(text, ACROSS, measure), most, ACROSS, measure),
    size,
  };
};

/** The letters a line is set in, at a size. */
const lettersFor = (written: boolean, size: number): string =>
  written ? `400 ${size}px ${HAND}` : `700 ${size}px ${DISPLAY}`;

/**
 * Draws a card. `reef` is the print that goes across its foot, which is as
 * wide as the card.
 */
export const drawCard = <Picture>(
  pen: Pen<Picture>,
  line: CardLine,
  reef: Picture
): void => {
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, CARD.width, CARD.height);
  pen.drawImage(reef, 0, CARD.height - REEF_HEIGHT, CARD.width, REEF_HEIGHT);

  // What Kotako wrote has quotation marks round it, as it has over its head.
  const words = line.written ? `“${line.text}”` : line.text;

  const { size, lines } = setLine(words, (at) => {
    pen.font = lettersFor(line.written, at);

    return (text) => pen.measureText(text).width;
  });

  const step = size * LEADING;
  const tall = lines.length * step + NAME_UNDER;
  const top = ROOM_TOP + (ROOM_BOTTOM - ROOM_TOP - tall) / 2;

  pen.font = lettersFor(line.written, size);
  pen.fillStyle = INK;
  pen.textAlign = "left";
  pen.textBaseline = "alphabetic";

  for (const [index, each] of lines.entries()) {
    pen.fillText(each, MARGIN, top + index * step + size);
  }

  // Whose it is: the name in plum, and when it was beside it in green.
  const under = top + lines.length * step + NAME_UNDER;
  pen.font = `700 ${NAME_SIZE}px ${DISPLAY}`;
  pen.fillStyle = PLUM;
  pen.fillText(NAME, MARGIN, under);
  const named = pen.measureText(NAME).width;
  pen.font = `500 ${CREDIT_SIZE}px ${PLAIN}`;
  pen.fillStyle = INK;
  pen.fillText(creditOf(line), MARGIN + named + NAME_GAP, under);

  // Where it is from, on a pill at the far end of the same line.
  pen.font = `700 ${PILL.size}px ${PLAIN}`;
  const wide = pen.measureText(SITE_NAME).width + PILL.pad * 2;
  const left = CARD.width - MARGIN - wide;
  const middle = under - NAME_SIZE * 0.32;
  pen.fillStyle = TERRACOTTA;
  pen.beginPath();
  pen.roundRect(left, middle - PILL.height / 2, wide, PILL.height, PILL.round);
  pen.fill();
  pen.fillStyle = PAPER;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillText(SITE_NAME, left + wide / 2, middle + 2);
};
