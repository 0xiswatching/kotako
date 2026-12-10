import { describe, expect, it } from "bun:test";

import {
  CARD,
  FONTS,
  INK,
  PAPER,
  PLUM,
  REEF_HEIGHT,
  SITE_NAME,
  SIZES,
  TERRACOTTA,
  cutTo,
  drawCard,
  evenOut,
  setLine,
  wrap,
} from "../../../src/client/postcard/draw.ts";
import type { Measure, Pen } from "../../../src/client/postcard/draw.ts";

/** Letters that are each as wide as one unit, whatever they are. */
const byLetter: Measure = (words) => words.length;

/** Letters half as wide as the size they are set at. */
const halfWide =
  (size: number): Measure =>
  (words) =>
    (words.length * size) / 2;

/** The size some letters are set at, as a pen is told it. */
const sizeOf = (font: string): number =>
  Number(/(?<size>\d+)px/u.exec(font)?.groups?.size);

/** What a stand-in pen was asked to do, in order. */
type Did =
  | { did: "rect"; colour: string; at: number[] }
  | { did: "print"; at: number[] }
  | { did: "words"; text: string; font: string; colour: string; at: number[] }
  | { did: "pill"; colour: string; at: number[] };

/** A pen that draws nothing and writes down what it was asked for. */
const penFor = (done: Did[]): Pen<"the print"> => {
  let outline: number[] = [];

  const pen: Pen<"the print"> = {
    beginPath: () => {
      outline = [];
    },
    drawImage: (_, ...at) => {
      done.push({ at, did: "print" });
    },
    fill: () => {
      done.push({ at: outline, colour: String(pen.fillStyle), did: "pill" });
    },
    fillRect: (...at) => {
      done.push({ at, colour: String(pen.fillStyle), did: "rect" });
    },
    fillStyle: "",
    fillText: (text, ...at) => {
      done.push({
        at,
        colour: String(pen.fillStyle),
        did: "words",
        font: pen.font,
        text,
      });
    },
    font: "",
    measureText: (text) => ({ width: halfWide(sizeOf(pen.font))(text) }),
    roundRect: (...at) => {
      outline = at;
    },
    textAlign: "left",
    textBaseline: "alphabetic",
  };

  return pen;
};

/** Draws a card of a line, and gives back what the pen was asked for. */
const drawn = (text: string, written: boolean): Did[] => {
  const done: Did[] = [];
  drawCard(penFor(done), { day: 12, text, written }, "the print");

  return done;
};

const wordsIn = (done: readonly Did[]) =>
  done.filter((each) => each.did === "words");

describe("words broken into lines", () => {
  it("are broken between words, each line as full as it goes", () => {
    expect(wrap("one two three four", 9, byLetter)).toStrictEqual([
      "one two",
      "three",
      "four",
    ]);
  });

  it("take no notice of how the words were spaced, or of lines in them", () => {
    expect(wrap("  one \n two  ", 20, byLetter)).toStrictEqual(["one two"]);
  });

  it("break a word that is wider than a line wherever it has to be", () => {
    expect(wrap("a abcdefghij b", 4, byLetter)).toStrictEqual([
      "a",
      "abcd",
      "efgh",
      "ij b",
    ]);
  });

  it("are no lines at all for no words", () => {
    expect(wrap("   ", 10, byLetter)).toStrictEqual([]);
  });
});

describe("lines cut to so many", () => {
  it("are left alone when there are no more than that", () => {
    expect(cutTo(["one", "two"], 2, 5, byLetter)).toStrictEqual(["one", "two"]);
  });

  it("are marked at the end of the last one kept, which makes room for the mark", () => {
    expect(cutTo(["one", "two a", "three"], 2, 5, byLetter)).toStrictEqual([
      "one",
      "two…",
    ]);
  });
});

describe("lines evened out", () => {
  it("leave no word over by itself where a narrower setting takes as many lines", () => {
    expect(wrap("aaa bbb ccc ddd e", 16, byLetter)).toStrictEqual([
      "aaa bbb ccc ddd",
      "e",
    ]);
    expect(evenOut("aaa bbb ccc ddd e", 16, byLetter)).toStrictEqual([
      "aaa bbb",
      "ccc ddd e",
    ]);
  });

  it("leave a line that fits on one as it is", () => {
    expect(evenOut("one two", 16, byLetter)).toStrictEqual(["one two"]);
  });
});

describe("a line set on a card", () => {
  it("is as large as it will go", () => {
    expect(setLine("ok then", halfWide)).toStrictEqual({
      lines: ["ok then"],
      size: SIZES[0],
    });
  });

  it("is set smaller the longer it is", () => {
    const { size, lines } = setLine("word ".repeat(30).trim(), halfWide);

    expect(size).toBeLessThan(SIZES[0]);
    expect(size).toBeGreaterThan(SIZES.at(-1) ?? 0);
    expect(lines.join(" ")).toBe("word ".repeat(30).trim());
  });

  it("is cut short at the smallest size when it is too long for the card", () => {
    const { size, lines } = setLine("word ".repeat(200).trim(), halfWide);

    expect(size).toBe(SIZES.at(-1) ?? 0);
    expect(lines).toHaveLength(5);
    expect(lines.at(-1)?.endsWith("…")).toBeTruthy();
  });
});

describe("a card", () => {
  it("is paper all over, with the print of the reef across its foot", () => {
    const [paper, print] = drawn("ok then", true);

    expect(paper).toStrictEqual({
      at: [0, 0, CARD.width, CARD.height],
      colour: PAPER,
      did: "rect",
    });
    expect(print).toStrictEqual({
      at: [0, CARD.height - REEF_HEIGHT, CARD.width, REEF_HEIGHT],
      did: "print",
    });
  });

  it("has what Kotako wrote in a hand, in green, with quotation marks round it", () => {
    const [line] = wordsIn(drawn("ok then", true));

    expect(line).toMatchObject({ colour: INK, text: "“ok then”" });
    expect(line?.font).toContain("Yusei Magic");
  });

  it("has what Kotako thought in the letters of its name, with none", () => {
    const [line] = wordsIn(drawn("ok then", false));

    expect(line).toMatchObject({ colour: INK, text: "ok then" });
    expect(line?.font).toContain("Kaisei Decol");
  });

  it("sets every line of a long one, each under the last, all above the reef", () => {
    const lines = wordsIn(drawn("word ".repeat(40).trim(), false)).slice(0, -3);
    const downs = lines.map((each) => each.at[1] ?? 0);

    expect(lines.length).toBeGreaterThan(1);
    expect(downs).toStrictEqual(downs.toSorted((one, other) => one - other));
    expect(Math.max(...downs)).toBeLessThan(CARD.height - REEF_HEIGHT);
  });

  it("says whose it is under the line: the name in plum, and when beside it", () => {
    const [name, credit] = wordsIn(drawn("ok then", true)).slice(-3);

    expect(name).toMatchObject({ colour: PLUM, text: "Kotako" });
    expect(credit).toMatchObject({
      colour: INK,
      text: "written in ink on day 12",
    });
    // Beside the name, on its line.
    expect(credit?.at[1]).toBe(name?.at[1]);
    expect(credit?.at[0]).toBeGreaterThan(name?.at[0] ?? 0);
  });

  it("names the site on a pill of terracotta at the far end of that line", () => {
    const done = drawn("ok then", true);
    const pill = done.find((each) => each.did === "pill");
    const site = wordsIn(done).at(-1);
    const [left = 0, top = 0, wide = 0, tall = 0] = pill?.at ?? [];

    expect(pill?.colour).toBe(TERRACOTTA);
    expect(site).toMatchObject({ colour: PAPER, text: SITE_NAME });
    // The name is in the middle of the pill, which ends where the line did.
    expect(site?.at[0]).toBe(left + wide / 2);
    expect(site?.at[1]).toBeGreaterThan(top);
    expect(site?.at[1]).toBeLessThan(top + tall);
    expect(left + wide).toBe(CARD.width - 110);
  });
});

describe("the letters a card is printed in", () => {
  it("are the hand, the name's, and the page's own in two weights", () => {
    expect(FONTS.map((font) => font.split('"')[1])).toStrictEqual([
      "Yusei Magic",
      "Kaisei Decol",
      "Zen Maru Gothic",
      "Zen Maru Gothic",
    ]);
  });
});
