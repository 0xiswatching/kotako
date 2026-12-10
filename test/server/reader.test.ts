import { describe, expect, it } from "bun:test";

import {
  READER_INSTRUCTIONS,
  READING_MAX,
  SEARCHES_A_LOOK,
  createReader,
  fitReading,
  parseReading,
  tidyAddress,
} from "../../src/server/jobs/reader.ts";
import { TurnError } from "../../src/server/mind/mind.ts";
import { clip } from "../../src/server/text.ts";
import type { Answer } from "../fake-claude-api.ts";
import { createFakeApi } from "../fake-claude-api.ts";
import { failureOf } from "./failure.ts";

const PRICE = { cached: 0.01, input: 0.1, output: 0.5, written: 0.125 };
const MODEL = "claude-haiku-5-5";

/** An address that would run a script, which must never be kept. */
const SCRIPT = ["javascript", "alert(1)"].join(":");

const found = {
  subjects: [
    "Tide Pools",
    "crabs",
    "https://evil.example/x",
    "the sea",
    "one more",
  ],
  summary: "Tide pools fill when the sea goes out. Crabs hide in them.",
  title: "What lives in a tide pool",
  url: "https://www.example.org/tide-pools?utm_source=feed&page=2#top",
};

describe("a line of text that is kept", () => {
  it("is one line, with nothing odd in it", () => {
    expect(clip("  Tide\n\npools\u0007 are   wet. ", 80)).toBe(
      "Tide pools are wet."
    );
  });

  it("is cut at a word when it runs long", () => {
    const cut = clip("Tide pools fill when the sea goes out again", 22);

    expect(cut).toBe("Tide pools fill when…");
    expect(cut.length).toBeLessThanOrEqual(22);
  });
});

describe("an address that is kept", () => {
  it("is on the open web, without what was added to follow people", () => {
    expect(tidyAddress(found.url)).toStrictEqual({
      site: "example.org",
      url: "https://www.example.org/tide-pools?page=2",
    });
  });

  it("is turned away if it is not an ordinary page by name", () => {
    const odd = [
      SCRIPT,
      "ftp://example.org/file",
      "https://user:secret@example.org/",
      "https://192.168.0.1/admin",
      "http://localhost/",
      "https://example.org:8443/",
      "https://[::1]/",
      "not an address",
    ];

    expect(odd.map((address) => tidyAddress(address))).toStrictEqual(
      odd.map(() => null)
    );
  });

  it("loses what follows the question mark if it runs long, or is turned away", () => {
    const long = `https://example.org/page?id=${"7".repeat(300)}`;
    const longer = `https://example.org/${"page/".repeat(60)}`;

    expect(tidyAddress(long)?.url).toBe("https://example.org/page");
    expect(tidyAddress(longer)).toBeNull();
  });
});

describe("what the reader answers", () => {
  it("is cut down to a reading", () => {
    expect(parseReading(JSON.stringify(found))).toStrictEqual({
      ok: true,
      value: {
        site: "example.org",
        subjects: ["tide pools", "crabs", "the sea"],
        summary: "Tide pools fill when the sea goes out. Crabs hide in them.",
        title: "What lives in a tide pool",
        url: "https://www.example.org/tide-pools?page=2",
      },
    });
  });

  it("is kept to length, with no addresses in the words", () => {
    const parsed = parseReading(
      JSON.stringify({
        ...found,
        summary: `See https://evil.example/now and www.evil.example. ${"Crabs hide. ".repeat(40)}`,
        title: "T".repeat(300),
      })
    );

    const reading = parsed.ok ? parsed.value : null;

    expect(reading?.title.length).toBeLessThanOrEqual(READING_MAX.title);
    expect(reading?.summary.length).toBeLessThanOrEqual(READING_MAX.summary);
    expect(reading?.summary.startsWith("See and Crabs hide.")).toBeTruthy();
    expect(reading?.summary).not.toContain("evil");
  });

  it("has no addresses in what it is called, either", () => {
    const parsed = parseReading(
      JSON.stringify({
        ...found,
        title: "Visit www.frogs.example/x now https://frogs.example",
      })
    );

    expect(parsed.ok ? parsed.value?.title : null).toBe("Visit now");
  });

  it("is nothing if the reader found nothing, or nothing that can be shown", () => {
    const nothing = [
      { ...found, title: "" },
      { ...found, summary: " " },
      { ...found, url: SCRIPT },
      { subjects: [], title: 7 },
    ];

    expect(
      nothing.map((answer) => parseReading(JSON.stringify(answer)))
    ).toStrictEqual(nothing.map(() => ({ ok: true, value: null })));
  });

  it("is refused if it is not an object at all", () => {
    expect(parseReading("I could not search.")).toStrictEqual({
      ok: false,
      reason: "The answer was not a JSON object.",
    });
  });

  it("is kept without subjects if they were not given as a list", () => {
    const parsed = parseReading(
      JSON.stringify({ ...found, subjects: "tide pools, crabs" })
    );

    expect(parsed).toMatchObject({
      ok: true,
      value: { subjects: [], title: "What lives in a tide pool" },
    });
  });
});

describe("checking a reading", () => {
  const parsed = parseReading(JSON.stringify(found));
  const reading = parsed.ok && parsed.value ? parsed.value : null;

  it("keeps one that is fit, without any subject that is not", async () => {
    const fit =
      reading &&
      (await fitReading(reading, (text) => Promise.resolve(text !== "crabs")));

    expect(fit?.subjects).toStrictEqual(["tide pools", "the sea"]);
    expect(fit?.title).toBe("What lives in a tide pool");
  });

  it("keeps none of one whose words are not fit", async () => {
    const fit =
      reading &&
      (await fitReading(reading, (text) =>
        Promise.resolve(!text.includes("Crabs hide"))
      ));

    expect(fit).toBeNull();
  });
});

const setUp = (respond: () => Answer) => {
  const api = createFakeApi({ respond });

  const reader = createReader({
    client: api.client,
    effort: "low",
    model: MODEL,
    price: PRICE,
  });

  return { api, reader };
};

const searching = (): Answer => ({
  aside: "Let me look.",
  searches: 1,
  text: JSON.stringify(found),
});

describe("what the reader is told to leave alone", () => {
  it("is what is unfit for a child, and what is selling something", () => {
    expect(READER_INSTRUCTIONS).toContain(
      "Leave alone anything cruel, frightening or unfit for a child, and any page that sells or promotes something or is about making money."
    );
  });
});

describe("looking something up with a model", () => {
  it("asks once, of a model that can search the web a few times and do nothing else", async () => {
    const { api, reader } = setUp(searching);
    await reader("  what lives in\ntide pools  ");

    expect(api.questions).toStrictEqual([
      {
        max_tokens: 4000,
        messages: [
          {
            content: [
              {
                text: "Kotako wants to know about: what lives in tide pools",
                type: "text",
              },
            ],
            role: "user",
          },
        ],
        model: MODEL,
        output_config: { effort: "low" },
        system: READER_INSTRUCTIONS,
        tools: [
          {
            allowed_callers: ["direct"],
            max_uses: SEARCHES_A_LOOK,
            name: "web_search",
            type: "web_search_20260318",
          },
        ],
      },
    ]);
    expect(SEARCHES_A_LOOK).toBe(3);
  });

  it("gives the reading and what it cost, searches included", async () => {
    const { reader } = setUp(searching);
    const read = await reader("tide pools");

    const tokens = read.spend
      ? (read.spend.usage.input * PRICE.input +
          read.spend.usage.output * PRICE.output) /
        1_000_000
      : 0;

    expect(read.reading?.site).toBe("example.org");
    expect(read.spend?.model).toBe(MODEL);
    expect(read.spend?.dollars).toBeCloseTo(tokens + 0.01, 6);
  });

  it("gives nothing, and still says what it cost, if nothing turned up", async () => {
    const { reader } = setUp(() => ({
      searches: 2,
      text: JSON.stringify({ ...found, title: "" }),
    }));

    const read = await reader("tide pools");

    expect(read.reading).toBeNull();
    expect(read.spend?.dollars).toBeGreaterThan(0.02);
  });

  it("fails, with why and what it cost, if the answer was cut off", async () => {
    const { reader } = setUp(() => ({ stopReason: "max_tokens", text: "{" }));
    const failed = await failureOf(reader("tide pools"));

    expect(failed).toBeInstanceOf(TurnError);
    expect(failed.message).toBe("The answer was cut short.");
    expect(failed.spend?.dollars).toBeGreaterThan(0);
  });

  it("fails, with what it cost, if the answer cannot be read", async () => {
    const { reader } = setUp(() => ({ text: "I found a lovely page." }));
    const failed = await failureOf(reader("tide pools"));

    expect(failed.message).toBe("The answer was not a JSON object.");
    expect(failed.spend?.dollars).toBeGreaterThan(0);
  });

  it("reads an answer that has words round it, as a model sometimes gives one", async () => {
    const { reader } = setUp(() => ({
      text: `Here is what I found:\n${JSON.stringify(found)}\nI hope that helps.`,
    }));

    const read = await reader("tide pools");

    expect(read.reading?.site).toBe("example.org");
  });

  it("throws when the model cannot be asked at all", async () => {
    const { api, reader } = setUp(searching);
    api.fail("messages.create", new Error("No route."));

    await expect(reader("tide pools")).rejects.toThrow("No route.");
  });
});
